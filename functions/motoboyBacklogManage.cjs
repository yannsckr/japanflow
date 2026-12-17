'use strict';
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');
const { canManage, schedule, matches } = require('./motoboyBacklogManageCore.cjs');
const { linkedTaskId } = require('./motoboyBacklogCore.cjs');
const { isExclusiveTask } = require('./motoboyBacklogSafety.cjs');
const { assertTestRiderAccess } = require('./motoboyTestRiderAccess.cjs');
const db = getFirestore();
const validId = (id) => typeof id === 'string' && /^[\w-]{1,180}$/.test(id);
const fail = (message) => {
  throw new HttpsError('failed-precondition', message);
};
exports.motoboyBacklogManage = onCall(
  { region: 'southamerica-east1', enforceAppCheck: true, maxInstances: 4, timeoutSeconds: 60 },
  async (request) => {
    if (!request.auth?.uid) throw new HttpsError('unauthenticated', 'Login obrigatorio.');
    const { entryIds, targetId, day, time } = request.data || {};
    if (
      !Array.isArray(entryIds) ||
      !entryIds.length ||
      entryIds.length > 20 ||
      !entryIds.every(validId) ||
      new Set(entryIds).size !== entryIds.length ||
      !validId(targetId) ||
      !schedule(day, time, new Date())
    )
      throw new HttpsError(
        'invalid-argument',
        'Selecione ate 20 pendencias e a data de hoje ou uma data futura valida.'
      );
    await db.runTransaction(async (tx) => {
      const link = (await tx.get(db.doc('auth_links/' + request.auth.uid))).data();
      if (!validId(link?.user_id)) throw new HttpsError('permission-denied', 'Conta invalida.');
      const actor = (await tx.get(db.doc('users/' + link.user_id))).data();
      if (!canManage(link, actor))
        throw new HttpsError('permission-denied', 'Somente Administracao e Expedicao autorizada.');
      assertTestRiderAccess(link.user_id, targetId);
      const target = (await tx.get(db.doc('users/' + targetId))).data();
      if (
        !target ||
        target.active === false ||
        !Array.isArray(target.sectors) ||
        !target.sectors.includes('motoboys')
      )
        fail('Motoboy inativo ou invalido.');
      const scheduled = schedule(day, time, new Date());
      if (!scheduled) fail('Data de realocacao invalida.');
      const entries = await Promise.all(
        entryIds.map((id) => tx.get(db.doc('motoboy_ride_backlog/' + id)))
      );
      const rideIds = entries.map((s) => s.data()?.ride_id);
      if (!rideIds.every(validId) || new Set(rideIds).size !== rideIds.length)
        fail('Pendencias invalidas ou duplicadas.');
      const rides = await Promise.all(
        rideIds.map((id) => tx.get(db.doc('motoboy_assignments/' + id)))
      );
      const taskIds = rides.map((s) => linkedTaskId(s.data() || {}));
      const uniqueTasks = taskIds.filter(Boolean);
      if (new Set(uniqueTasks).size !== uniqueTasks.length)
        fail('Tarefa compartilhada: revise os vinculos antes de realocar.');
      const tasks = await Promise.all(
        taskIds.map((id) => (id ? tx.get(db.doc('tasks/' + id)) : Promise.resolve(null)))
      );
      const links = await Promise.all(
        taskIds.map((id) =>
          id
            ? tx.get(db.collection('motoboy_assignments').where('task_id', '==', id).limit(2))
            : Promise.resolve(null)
        )
      );
      const stamp = FieldValue.serverTimestamp();
      for (let i = 0; i < entries.length; i++) {
        const e = entries[i].data();
        const r = rides[i].data();
        const t = tasks[i];
        assertTestRiderAccess(link.user_id, e?.original_user_id);
        if (!matches(e, r, entries[i].id)) fail('Pendencia alterada. Atualize a lista.');
        if (r.proof_url || r.completed_at)
          fail('Corrida com comprovante ou conclusao: revise administrativamente.');
        if ((r.task_id ?? null) !== (e.original_task_id ?? null))
          fail('Vinculo de tarefa alterado. Revise administrativamente.');
        if (taskIds[i] && !isExclusiveTask(links[i], rides[i].id))
          fail('Tarefa compartilhada. Revise os vinculos antes de realocar.');
        if (
          taskIds[i] &&
          t?.exists &&
          (t.data().sector !== 'motoboys' ||
            t.data().assignee_id !== e.original_user_id ||
            t.data().warranty_id ||
            t.data().status === 'done')
        )
          fail('Tarefa vinculada inconsistente. Revise antes de realocar.');
        if (e.task_hidden && !t?.exists) fail('Tarefa original ausente. Revise antes de realocar.');
      }
      for (let i = 0; i < entries.length; i++) {
        const e = entries[i].data();
        const r = rides[i].data();
        const t = tasks[i];
        const patch = {
          status: 'pending',
          assigned_to: targetId,
          assigned_by: link.user_id,
          assigned_at: stamp,
          scheduled_for: scheduled,
          accepted_at: null,
          completed_at: null,
          backlog_entry_id: FieldValue.delete(),
          backlog_rescheduled_day: day,
          updated_at: stamp,
        };
        if ('assignee_id' in r) patch.assignee_id = targetId;
        if (r.route_id)
          for (const key of [
            'route_id',
            'route_order',
            'route_priority',
            'route_assigned_by',
            'route_origin_address',
            'route_assigned_at',
            'expected_leg_meters',
            'expected_return_meters',
            'expected_route_total_meters',
            'expected_distance_meters',
            'expected_distance_calculated_at',
          ])
            patch[key] = FieldValue.delete();
        if (t?.exists) {
          tx.update(t.ref, {
            assignee_id: targetId,
            board_visible: e.original_task_board_visible ?? true,
            deadline: day,
            status: 'todo',
            status_history: FieldValue.arrayUnion({
              status: 'todo',
              enteredAt: new Date().toISOString(),
            }),
            updated_at: stamp,
          });
        } else if (!r.task_id || taskIds[i]) {
          const task = db.collection('tasks').doc();
          tx.create(task, {
            title: 'Corrida: ' + (r.client_name || r.description || rides[i].id),
            description: [r.description, r.location].filter(Boolean).join(' - '),
            sector: 'motoboys',
            assignee_id: targetId,
            created_by: link.user_id,
            status: 'todo',
            priority: 'high',
            deadline: day,
            board_visible: true,
            status_history: [{ status: 'todo', enteredAt: new Date().toISOString() }],
            created_at: stamp,
            updated_at: stamp,
          });
          patch.task_id = task.id;
        }
        tx.update(rides[i].ref, patch);
        tx.update(entries[i].ref, {
          backlog_status: 'rescheduled',
          rescheduled_day: day,
          rescheduled_user_id: targetId,
          rescheduled_by: link.user_id,
          rescheduled_at: stamp,
        });
      }
    });
    return { ok: true, count: entryIds.length };
  }
);

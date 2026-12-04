'use strict';
const { FieldValue } = require('firebase-admin/firestore');
const { isExclusiveTask } = require('./motoboyBacklogSafety.cjs');
const { shouldCarryRide, originDay, entryId, linkedTaskId } = require('./motoboyBacklogCore.cjs');

// All reads precede writes. The caller owns the journey transaction.
async function carryOpenRides(db, tx, journeyRef, userId, day) {
  const snapshot = await tx.get(
    db
      .collection('motoboy_assignments')
      .where('assigned_to', '==', userId)
      .where('status', 'in', ['pending', 'accepted', 'pending_approval'])
  );
  const rides = snapshot.docs.filter((doc) => shouldCarryRide(doc.data(), userId, day));
  const taskIds = [...new Set(rides.map((doc) => linkedTaskId(doc.data())).filter(Boolean))];
  const tasks = new Map(
    await Promise.all(taskIds.map(async (id) => [id, await tx.get(db.doc('tasks/' + id))]))
  );
  // A legacy task can be shared with another delivery, including a future one.
  const links = new Map(
    await Promise.all(
      taskIds.map(async (id) => [
        id,
        await tx.get(db.collection('motoboy_assignments').where('task_id', '==', id).limit(2)),
      ])
    )
  );
  const stamp = FieldValue.serverTimestamp();
  for (const doc of rides) {
    const ride = doc.data();
    const id = entryId(journeyRef.id, doc.id);
    const task = tasks.get(linkedTaskId(ride));
    const safeTask =
      isExclusiveTask(links.get(linkedTaskId(ride)), doc.id) &&
      task?.exists &&
      task.data().status !== 'done' &&
      task.data().sector === 'motoboys' &&
      task.data().assignee_id === userId &&
      !task.data().warranty_id;
    tx.create(db.doc('motoboy_ride_backlog/' + id), {
      ride_id: doc.id,
      journey_id: journeyRef.id,
      original_user_id: userId,
      original_day: originDay(ride),
      closed_day: day,
      original_status: ride.status,
      original_assigned_at: ride.assigned_at ?? null,
      original_accepted_at: ride.accepted_at ?? null,
      original_scheduled_for: ride.scheduled_for ?? null,
      original_route_id: ride.route_id ?? null,
      original_route_order: ride.route_order ?? null,
      original_expected_leg_meters: ride.expected_leg_meters ?? null,
      original_expected_distance_meters: ride.expected_distance_meters ?? null,
      original_expected_route_total_meters: ride.expected_route_total_meters ?? null,
      original_expected_return_meters: ride.expected_return_meters ?? null,
      client_name: ride.client_name || '',
      description: ride.description || '',
      location: ride.location || '',
      original_task_id: ride.task_id ?? null,
      task_hidden: Boolean(safeTask),
      original_task_board_visible: safeTask ? (task.data().board_visible ?? true) : null,
      backlog_status: 'waiting',
      created_at: stamp,
    });
    tx.update(doc.ref, { status: 'backlog', backlog_entry_id: id, updated_at: stamp });
    if (safeTask) tx.update(task.ref, { board_visible: false, updated_at: stamp });
  }
  return rides.length;
}
module.exports = { carryOpenRides };

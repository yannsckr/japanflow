'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { carryOpenRides } = require('../motoboyBacklogClose.cjs');
const { projection, buildReportEvent } = require('../motoboyRideReportHistoryCore.cjs');
const { entryId } = require('../motoboyBacklogCore.cjs');
const day = '2026-12-03';
const user = 'emp-13';
const ref = (path) => ({ path, id: path.split('/').at(-1) });
const snap = (path, data) => ({
  id: ref(path).id,
  ref: ref(path),
  exists: !!data,
  data: () => data,
});
function fixture() {
  const rides = [
    snap('motoboy_assignments/a', {
      assigned_to: user,
      status: 'accepted',
      created_at: '2026-11-20',
      task_id: 't',
      route_id: 'r',
    }),
    snap('motoboy_assignments/b', {
      assigned_to: user,
      status: 'pending',
      scheduled_for: '2026-12-04',
    }),
    snap('motoboy_assignments/c', { assigned_to: user, status: 'completed' }),
    snap('motoboy_assignments/d', {
      assigned_to: user,
      status: 'pending',
      source_order_task_id: 'order',
      task_id: 'order',
    }),
  ];
  const writes = [];
  const db = {
    doc: ref,
    collection: () => {
      const q = {
        where: (field, valueOp, value) => {
          if (field === 'task_id') q.taskId = value;
          return q;
        },
        limit: () => q,
      };
      return q;
    },
  };
  const tx = {
    get: async (r) => {
      assert.equal(writes.length, 0, 'reads before writes');
      return r.path
        ? snap(r.path, { sector: 'motoboys', assignee_id: user, board_visible: true })
        : { docs: r.taskId ? rides.filter((x) => x.data().task_id === r.taskId) : rides };
    },
    create: (r, v) => writes.push(['create', r.path, v]),
    update: (r, v) => writes.push(['update', r.path, v]),
  };
  return { db, tx, writes };
}
test('close carries unfinished rides and leaves future, completed and sales task untouched', async () => {
  const { db, tx, writes } = fixture();
  const j = ref('motoboy_journeys/' + user + '_' + day);
  assert.equal(await carryOpenRides(db, tx, j, user, day), 2);
  const record = writes.find((w) => w[1] === 'motoboy_ride_backlog/' + entryId(j.id, 'a'))[2];
  assert.equal(record.original_status, 'accepted');
  assert.equal(record.original_day, '2026-11-20');
  assert.equal(record.original_route_id, 'r');
  assert.equal(writes.find((w) => w[1] === 'motoboy_assignments/a')[2].status, 'backlog');
  assert.equal(writes.find((w) => w[1] === 'tasks/t')[2].board_visible, false);
  assert.ok(
    !writes.some((w) =>
      ['motoboy_assignments/b', 'motoboy_assignments/c', 'tasks/order'].includes(w[1])
    )
  );
});
test('report projection retains reschedule day and backlog identity', () => {
  const old = { assigned_to: user, status: 'backlog', backlog_entry_id: 'x' };
  const next = { assigned_to: user, status: 'pending', backlog_rescheduled_day: '2026-12-04' };
  assert.equal(projection(old).backlog_entry_id, 'x');
  assert.equal(projection(next).backlog_rescheduled_day, '2026-12-04');
  assert.ok(buildReportEvent('ride', 'event', old, next));
});

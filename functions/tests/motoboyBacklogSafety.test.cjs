'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { isExclusiveTask, isSameClose } = require('../motoboyBacklogSafety.cjs');
const { carryOpenRides } = require('../motoboyBacklogClose.cjs');
const { entryId } = require('../motoboyBacklogCore.cjs');
const user = 'emp-13';
const day = '2026-12-03';
const ref = (path) => ({ path, id: path.split('/').at(-1) });
const snap = (path, value) => ({
  ref: ref(path),
  id: ref(path).id,
  exists: value != null,
  data: () => value,
});
function fixture(records, taskData = {}) {
  const rides = records.map(([id, data]) => snap('motoboy_assignments/' + id, data));
  const writes = [];
  const db = {
    doc: ref,
    collection: () => {
      const filters = [];
      const q = {
        filters,
        where: (...args) => {
          filters.push(args);
          return q;
        },
        limit: (n) => {
          q.max = n;
          return q;
        },
      };
      return q;
    },
  };
  const tx = {
    get: async (q) => {
      assert.equal(writes.length, 0, 'reads must precede all writes');
      if (q.path) return snap(q.path, taskData[q.id]);
      const matching = rides.filter((r) =>
        q.filters.every(([key, op, v]) =>
          op === 'in' ? v.includes(r.data()[key]) : r.data()[key] === v
        )
      );
      return { docs: matching.slice(0, q.max ?? matching.length) };
    },
    create: (r, v) => writes.push({ op: 'create', path: r.path, value: v }),
    update: (r, v) => writes.push({ op: 'update', path: r.path, value: v }),
  };
  return { db, tx, writes };
}
test('only exact closure retry with recorded photo is idempotent', () => {
  const j = {
    ended_at: 'stamp',
    end_photo_recorded: true,
    end_photo_path: 'proof',
    end_odometer: 100,
    odometer_km: 0,
  };
  assert.equal(isSameClose(j, 'proof', 100), true);
  assert.equal(isSameClose(j, 'other', 100), false);
  assert.equal(isSameClose(j, 'proof', 101), false);
  assert.equal(isSameClose({ ...j, ended_at: null }, 'proof', 100), false);
  assert.equal(isSameClose({ ...j, end_photo_recorded: false }, 'proof', 100), false);
  assert.equal(isSameClose({ ...j, odometer_km: -1 }, 'proof', 100), false);
});
test('only a unique linked ride owns a task', () => {
  assert.equal(isExclusiveTask({ docs: [{ id: 'a' }] }, 'a'), true);
  assert.equal(isExclusiveTask({ docs: [{ id: 'a' }, { id: 'b' }] }, 'a'), false);
  assert.equal(isExclusiveTask({ docs: [{ id: 'b' }] }, 'a'), false);
  assert.equal(isExclusiveTask(undefined, 'a'), false);
});
test('a future ride sharing a task is not touched or hidden at closure', async () => {
  const { db, tx, writes } = fixture(
    [
      ['a', { assigned_to: user, status: 'accepted', task_id: 't', created_at: day }],
      ['b', { assigned_to: user, status: 'pending', task_id: 't', scheduled_for: '2026-12-04' }],
    ],
    { t: { sector: 'motoboys', assignee_id: user, status: 'todo', board_visible: true } }
  );
  const j = ref('motoboy_journeys/' + user + '_' + day);
  assert.equal(await carryOpenRides(db, tx, j, user, day), 1);
  assert.equal(
    writes.find((w) => w.path === 'motoboy_ride_backlog/' + entryId(j.id, 'a')).value.task_hidden,
    false
  );
  assert.ok(!writes.some((w) => w.path === 'tasks/t' || w.path === 'motoboy_assignments/b'));
});
test('a done task and a sales task are preserved while their rides enter backlog', async () => {
  const { db, tx, writes } = fixture(
    [
      ['a', { assigned_to: user, status: 'pending', task_id: 'done', created_at: day }],
      [
        'b',
        {
          assigned_to: user,
          status: 'pending',
          task_id: 'order',
          source_order_task_id: 'order',
          created_at: day,
        },
      ],
    ],
    { done: { sector: 'motoboys', assignee_id: user, status: 'done', board_visible: true } }
  );
  assert.equal(await carryOpenRides(db, tx, ref('motoboy_journeys/j'), user, day), 2);
  assert.ok(!writes.some((w) => w.path.startsWith('tasks/')));
});
test('53 outstanding rides retain independent entries and do not rewrite completed rides', async () => {
  const records = Array.from({ length: 53 }, (_, i) => [
    'r' + i,
    { assigned_to: user, status: i < 7 ? 'accepted' : 'pending', created_at: '2026-11-20' },
  ]);
  records.push(['done', { assigned_to: user, status: 'completed', completed_at: day }]);
  const { db, tx, writes } = fixture(records);
  assert.equal(await carryOpenRides(db, tx, ref('motoboy_journeys/j'), user, day), 53);
  assert.equal(writes.filter((w) => w.op === 'create').length, 53);
  assert.equal(new Set(writes.filter((w) => w.op === 'create').map((w) => w.path)).size, 53);
  assert.ok(!writes.some((w) => w.path === 'motoboy_assignments/done'));
});

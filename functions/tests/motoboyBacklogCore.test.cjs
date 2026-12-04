'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { shouldCarryRide, originDay, entryId, linkedTaskId } = require('../motoboyBacklogCore.cjs');
const user = 'emp-13';
const day = '2026-12-03';
const ride = { assigned_to: user, status: 'pending', created_at: '2026-11-19' };
test('carries old and current pending rides', () => {
  assert.equal(shouldCarryRide(ride, user, day), true);
  assert.equal(shouldCarryRide({ ...ride, created_at: day }, user, day), true);
});
test('carries accepted and legacy assigned pending approval', () => {
  for (const status of ['accepted', 'pending_approval'])
    assert.equal(shouldCarryRide({ ...ride, status }, user, day), true);
});
test('preserves future pending schedules', () => {
  assert.equal(shouldCarryRide({ ...ride, scheduled_for: '2026-12-04' }, user, day), false);
});
test('unknown dates are carried without inventing an origin', () => {
  assert.equal(shouldCarryRide({ ...ride, created_at: null }, user, day), true);
  assert.equal(originDay({ created_at: 'invalid' }), null);
});
test('does not carry completed, cancelled, backlog or another owner', () => {
  for (const status of ['completed', 'cancelled', 'backlog'])
    assert.equal(shouldCarryRide({ ...ride, status }, user, day), false);
  assert.equal(shouldCarryRide(ride, 'other', day), false);
  assert.equal(shouldCarryRide({ ...ride, report_summary_only: true }, user, day), false);
});
test('keeps origin day and stable unique entry identity', () => {
  assert.equal(originDay({ ...ride, assigned_at: day }), day);
  assert.equal(originDay({ ...ride, scheduled_for: '2026-12-02' }), '2026-12-02');
  assert.equal(entryId('j', 'r'), entryId('j', 'r'));
  assert.notEqual(entryId('j', 'r'), entryId('j2', 'r'));
});
test('never hides sales order task', () => {
  assert.equal(linkedTaskId({ task_id: 'order1', source_order_task_id: 'order1' }), null);
  assert.equal(linkedTaskId({ task_id: 'a/b' }), null);
  assert.equal(linkedTaskId({ task_id: 'delivery1' }), 'delivery1');
});

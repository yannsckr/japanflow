'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { canManage, schedule, matches } = require('../motoboyBacklogManageCore.cjs');
test('authorizes active admin and expedition only', () => {
  const link = { user_id: 'emp-1' };
  assert.equal(canManage({ ...link, role: 'admin' }, {}), true);
  assert.equal(canManage(link, { sectors: ['expedicao'] }), true);
  assert.equal(canManage(link, { sectors: ['motoboys'] }), false);
  assert.equal(canManage({ ...link, active: false }, { sectors: ['expedicao'] }), false);
  assert.equal(canManage(link, { active: false, sectors: ['expedicao'] }), false);
  assert.equal(canManage({ user_id: 'emp-12' }, { sectors: ['expedicao'] }), false);
});
test('validates today and future Sao Paulo date and time', () => {
  const now = new Date('2026-12-03T22:00:00Z');
  assert.equal(schedule('2026-12-04', '08:00', now), '2026-12-04T11:00:00.000Z');
  assert.equal(schedule('2026-12-03', '23:00', now), '2026-12-04T02:00:00.000Z');
  assert.equal(schedule('2026-12-02', '23:00', now), null);
  assert.equal(schedule('2027-02-30', '08:00', now), null);
  assert.equal(schedule('2026-12-04', '24:00', now), null);
});
test('only current waiting entry and matching owner can move', () => {
  const e = { backlog_status: 'waiting', original_user_id: 'a' };
  const r = { status: 'backlog', backlog_entry_id: 'x', assigned_to: 'a' };
  assert.equal(matches(e, r, 'x'), true);
  assert.equal(matches(e, r, 'y'), false);
  assert.equal(matches(e, { ...r, status: 'completed' }, 'x'), false);
  assert.equal(matches(e, { ...r, assigned_to: 'b' }, 'x'), false);
  assert.equal(matches({ ...e, backlog_status: 'rescheduled' }, r, 'x'), false);
});

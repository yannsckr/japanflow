'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(
  path.join(__dirname, path.basename(__dirname) === 'tests' ? '../motoboyAdmin.cjs' : 'motoboyAdmin.cjs'), 'utf8'
);
class HttpsError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}
function fixture(overrides = {}, options = {}) {
  const ride = { assigned_to: 'rider', status: 'completed', location: '',
    completed_at: '2026-12-09T18:31:40.000Z', accepted_at: '2026-12-09T18:31:15.000Z',
    proof_url: 'original-proof', completion_source: 'mobile', ride_value: 42,
    expected_distance_meters: 5000, expected_return_meters: 6000,
    expected_leg_meters: 7000, expected_route_total_meters: 8000,
    destination_place_id: 'old-place', ...overrides };
  const audit = [];
  const docs = new Map([['motoboy_assignments/ride', ride],
    ['auth_links/auth', { user_id: 'manager', role: 'employee' }],
    ['users/manager', { active: true }],
    ['user_feature_permissions/motoboy_management__manager',
      { enabled: !options.denied, user_id: 'manager', feature_key: 'motoboy_management' }]]);
  const snapshot = (p) => ({ exists: docs.has(p), data: () => docs.get(p) });
  const db = { doc: (p) => ({ path: p, get: async () => snapshot(p) }),
    collection: (p) => ({ doc: () => ({ path: p + '/audit' }) }),
    runTransaction: async (callback) => {
      const writes = [];
      const result = await callback({ get: async (ref) => snapshot(ref.path),
        update: (ref, values) => writes.push(() => Object.assign(docs.get(ref.path), values)),
        create: (ref, values) => writes.push(() => audit.push(values)) });
      writes.forEach((write) => write()); return result;
    } };
  const module = { exports: {} };
  const mocks = {
    'firebase-functions/v2/https': { onCall: (_, handler) => handler, HttpsError },
    'firebase-admin/firestore': { getFirestore: () => db, FieldValue: { serverTimestamp: () => 'server-time' }, Timestamp: {} },
    './motoboyTestRiderAccess.cjs': { assertTestRiderAccess: () => { if (options.restricted) throw new HttpsError('permission-denied', 'restricted'); } },
    './motoboyBacklogClose.cjs': {}, './motoboyJourneyCore.cjs': {},
  };
  vm.runInNewContext(source, { exports: module.exports, require: (name) => {
    if (!(name in mocks)) throw new Error('Unexpected dependency: ' + name); return mocks[name];
  } });
  const call = (data = {}) => module.exports.motoboyAdmin({ auth: { uid: 'auth' }, data: {
    action: 'editCompletedRideAddress', rideId: 'ride', userId: 'rider',
    location: 'Rua Exemplo, 123, São José dos Campos', previousLocation: '',
    reason: 'Complementação do endereço', ...data } });
  return { ride, audit, call };
}
test('completed address correction clears old estimates and preserves original evidence', async () => {
  const { ride, audit, call } = fixture(); const original = { ...ride };
  assert.equal((await call()).ok, true);
  for (const field of ['expected_distance_meters', 'expected_return_meters', 'expected_leg_meters', 'expected_route_total_meters', 'destination_place_id', 'expected_distance_calculated_at']) assert.equal(ride[field], null);
  for (const field of ['assigned_to', 'status', 'completed_at', 'accepted_at', 'proof_url', 'completion_source', 'ride_value']) assert.equal(ride[field], original[field]);
  assert.equal(audit.length, 1); assert.equal(audit[0].before.expected_distance_meters, 5000);
  assert.equal(audit[0].after.location, ride.location); assert.equal(audit[0].actor, 'manager');
});
test('retry is idempotent and does not erase a newly computed distance', async () => {
  const { ride, audit, call } = fixture(); await call(); ride.expected_distance_meters = 1234;
  assert.equal((await call()).unchanged, true); assert.equal(audit.length, 1); assert.equal(ride.expected_distance_meters, 1234);
});
test('rejects a conflicting previous address without writing', async () => {
  const { ride, audit, call } = fixture({ location: 'Outro endereço' });
  await assert.rejects(call(), { code: 'aborted' }); assert.equal(ride.location, 'Outro endereço'); assert.equal(audit.length, 0);
});
test('rejects invalid previous address, short address and short reason', async () => {
  const { audit, call } = fixture();
  for (const data of [{ previousLocation: null }, { location: 'abc' }, { reason: 'abc' }]) await assert.rejects(call(data), { code: 'invalid-argument' });
  assert.equal(audit.length, 0);
});
test('rejects unfinished and grouped rides', async () => {
  for (const data of [{ status: 'accepted' }, { route_id: 'group' }]) {
    const { audit, call } = fixture(data); await assert.rejects(call(), { code: 'failed-precondition' }); assert.equal(audit.length, 0);
  }
});
test('rejects mismatched owner and summary-only rides', async () => {
  for (const data of [{ assigned_to: 'other' }, { report_summary_only: true }]) {
    const { audit, call } = fixture(data); await assert.rejects(call(), { code: 'invalid-argument' }); assert.equal(audit.length, 0);
  }
});
test('rejects unauthorized and restricted managers', async () => {
  for (const options of [{ denied: true }, { restricted: true }]) {
    const { audit, call } = fixture({}, options); await assert.rejects(call(), { code: 'permission-denied' }); assert.equal(audit.length, 0);
  }
});

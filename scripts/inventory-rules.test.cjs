'use strict';
const fs = require('node:fs');
const assert = require('node:assert/strict');
const { test, before, after } = require('node:test');
const {
  initializeTestEnvironment,
  assertSucceeds,
  assertFails,
} = require('@firebase/rules-unit-testing');
const {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  where,
  setDoc,
  updateDoc,
  deleteDoc,
} = require('firebase/firestore');

assert.ok(
  /^(?:127[.]0[.]0[.]1|localhost|\[::1\]):[0-9]+$/.test(process.env.FIRESTORE_EMULATOR_HOST || ''),
  'Local Firestore emulator required'
);

let env;
const actors = {
  stock: { role: 'employee', sectors: ['estoque'] },
  otherStock: { role: 'employee', sectors: ['estoque'] },
  worker: { role: 'employee', sectors: ['vendas'] },
  admin: { role: 'admin', sectors: [] },
  ti: { role: 'employee', sectors: ['ti'] },
  'emp-10': { role: 'employee', sectors: [] },
  inactive: { role: 'employee', sectors: ['estoque'], active: false },
};
const inv = (owner, status = 'in_progress') => ({
  started_by_id: owner,
  shelf_code: 'QA',
  status,
  locations: [],
});
before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-japanflow-inventory',
    firestore: { rules: fs.readFileSync('firestore.rules', 'utf8') },
  });
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    for (const [id, profile] of Object.entries(actors)) {
      await setDoc(doc(db, 'users', id), { active: true, ...profile });
      await setDoc(doc(db, 'auth_links', id), { user_id: id, role: profile.role, active: true });
    }
    await setDoc(doc(db, 'inventories', 'active'), inv('stock'));
    await setDoc(doc(db, 'inventories', 'done'), inv('stock', 'completed'));
  });
});
after(async () => {
  if (env) await env.cleanup();
});
const dbFor = (id) => env.authenticatedContext(id).firestore();
const ref = (id, name) => doc(dbFor(id), 'inventories', name);

test('ERP banner keeps its filtered in-progress query; ordinary staff cannot read history', async () => {
  await assertSucceeds(
    getDocs(query(collection(dbFor('worker'), 'inventories'), where('status', '==', 'in_progress')))
  );
  await assertFails(getDocs(collection(dbFor('worker'), 'inventories')));
  await assertFails(getDoc(ref('worker', 'done')));
  for (const id of ['stock', 'admin', 'ti', 'emp-10']) {
    await assertSucceeds(getDocs(collection(dbFor(id), 'inventories')));
  }
  await assertFails(getDoc(ref('inactive', 'active')));
  await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'inventories', 'active')));
});
test('only eligible profiles can create own inventory', async () => {
  await assertSucceeds(setDoc(ref('stock', 'new'), inv('stock')));
  await assertFails(setDoc(ref('stock', 'forged'), inv('otherStock')));
  await assertFails(setDoc(ref('worker', 'denied'), inv('worker')));
  await assertFails(setDoc(ref('inactive', 'denied2'), inv('inactive')));
  await assertFails(setDoc(ref('stock', 'already-completed'), inv('stock', 'completed')));
});
test('ownership, completion and deletion are restricted', async () => {
  await assertSucceeds(
    updateDoc(ref('stock', 'active'), { locations: [{ location_code: 'QA', items: [] }] })
  );
  await assertFails(updateDoc(ref('otherStock', 'active'), { locations: [] }));
  await assertFails(updateDoc(ref('worker', 'active'), { locations: [] }));
  await assertFails(updateDoc(ref('stock', 'active'), { started_by_id: 'otherStock' }));
  await assertSucceeds(updateDoc(ref('admin', 'active'), { status: 'completed' }));
  await assertFails(updateDoc(ref('stock', 'active'), { status: 'in_progress' }));
  await assertFails(deleteDoc(ref('admin', 'done')));
  await assertFails(deleteDoc(ref('otherStock', 'new')));
  await assertSucceeds(deleteDoc(ref('stock', 'new')));
});

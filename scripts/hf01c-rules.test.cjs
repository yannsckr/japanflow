'use strict';
// Run ONLY through Firebase Emulator Suite, with a separate demo project.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const { test, before, after } = require('node:test');
assert.ok(
  /^(?:127[.]0[.]0[.]1|localhost|\[::1\]):[0-9]+$/.test(process.env.FIRESTORE_EMULATOR_HOST || ''),
  'Local Firestore emulator required; refusing to run'
);
const {
  initializeTestEnvironment,
  assertSucceeds,
  assertFails,
} = require('@firebase/rules-unit-testing');
const { doc, getDoc, setDoc, updateDoc, deleteDoc } = require('firebase/firestore');
let env;
const projectId = 'demo-japanflow-hf01c';
const actors = {
  admin: { role: 'admin', sectors: [] },
  dispatch: { role: 'employee', sectors: ['expedicao'] },
  rider: { role: 'employee', sectors: ['motoboys'] },
  sales: { role: 'employee', sectors: ['vendas'] },
  inactive: { role: 'employee', sectors: ['expedicao'], active: false },
  william: { role: 'employee', sectors: ['expedicao'], username: 'william' },
};
before(async () => {
  env = await initializeTestEnvironment({
    projectId,
    firestore: { rules: fs.readFileSync('firestore.rules', 'utf8') },
  });
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    for (const [uid, info] of Object.entries(actors)) {
      await setDoc(doc(db, 'auth_links', uid), { user_id: uid, role: info.role, active: true });
      await setDoc(doc(db, 'users', uid), { active: true, username: uid, ...info });
    }
    await setDoc(doc(db, 'motoboy_ride_backlog', 'entry'), {
      ride_id: 'ride',
      original_user_id: 'rider',
      backlog_status: 'waiting',
    });
    await setDoc(doc(db, 'motoboy_assignments', 'ride'), {
      assigned_to: 'rider',
      status: 'backlog',
      backlog_entry_id: 'entry',
    });
    await setDoc(doc(db, 'motoboy_assignments', 'ordinary'), {
      assigned_to: 'rider',
      status: 'pending',
    });
  });
});
after(async () => {
  if (env) await env.cleanup();
});
const dbFor = (uid) => env.authenticatedContext(uid).firestore();
test('admin and expedition can read backlog; unauthorized users cannot', async () => {
  for (const uid of ['admin', 'dispatch'])
    await assertSucceeds(getDoc(doc(dbFor(uid), 'motoboy_ride_backlog', 'entry')));
  for (const uid of ['rider', 'sales', 'inactive', 'william'])
    await assertFails(getDoc(doc(dbFor(uid), 'motoboy_ride_backlog', 'entry')));
  await assertFails(
    getDoc(doc(env.unauthenticatedContext().firestore(), 'motoboy_ride_backlog', 'entry'))
  );
});
test('no browser user can write backlog, even admin', async () => {
  for (const uid of ['admin', 'dispatch', 'rider', 'sales']) {
    const db = dbFor(uid);
    await assertFails(
      updateDoc(doc(db, 'motoboy_ride_backlog', 'entry'), { backlog_status: 'rescheduled' })
    );
    await assertFails(deleteDoc(doc(db, 'motoboy_ride_backlog', 'entry')));
    await assertFails(
      setDoc(doc(db, 'motoboy_ride_backlog', 'forged'), { backlog_status: 'waiting' })
    );
  }
});
test('browser cannot reactivate, delete or forge backlog marker', async () => {
  for (const uid of ['admin', 'dispatch']) {
    const db = dbFor(uid);
    await assertFails(updateDoc(doc(db, 'motoboy_assignments', 'ride'), { status: 'pending' }));
    await assertFails(deleteDoc(doc(db, 'motoboy_assignments', 'ride')));
    await assertFails(updateDoc(doc(db, 'motoboy_assignments', 'ordinary'), { status: 'backlog' }));
    await assertFails(
      updateDoc(doc(db, 'motoboy_assignments', 'ordinary'), { backlog_entry_id: 'entry' })
    );
    await assertFails(
      updateDoc(doc(db, 'motoboy_assignments', 'ordinary'), {
        backlog_rescheduled_day: '2026-12-04',
      })
    );
  }
});

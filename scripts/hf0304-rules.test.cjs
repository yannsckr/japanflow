'use strict';
const fs = require('node:fs');
const assert = require('node:assert/strict');
const { test, before, after } = require('node:test');
assert.ok(
  /^(?:127[.]0[.]0[.]1|localhost|\[::1\]):[0-9]+$/.test(process.env.FIRESTORE_EMULATOR_HOST || ''),
  'Local Firestore emulator required'
);
const {
  initializeTestEnvironment,
  assertSucceeds,
  assertFails,
} = require('@firebase/rules-unit-testing');
const { doc, getDoc, setDoc, updateDoc, collection, getDocs } = require('firebase/firestore');
const ryan = 'emp-1786105180740';
const moto = 'emp-1794837590732';
const jose = 'emp-1796132115147';
const inactive = 'emp-10';
let env;
const actors = {
  [ryan]: { role: 'admin', sectors: [] },
  [moto]: { role: 'employee', sectors: ['motoboys'] },
  [jose]: { role: 'employee', sectors: ['motoboys'] },
  [inactive]: { role: 'employee', sectors: [], active: false },
  admin: { role: 'admin', sectors: [] },
  worker: { role: 'employee', sectors: [] },
  dispatch: { role: 'employee', sectors: ['expedicao'] },
};
before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-japanflow-hf0304',
    firestore: { rules: fs.readFileSync('firestore.rules', 'utf8') },
  });
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    for (const [id, profile] of Object.entries(actors)) {
      await setDoc(doc(db, 'users', id), { username: id, active: true, ...profile });
      await setDoc(doc(db, 'auth_links', id), {
        user_id: id,
        role: profile.role,
        active: profile.active !== false,
      });
    }
    await setDoc(doc(db, 'messages', 'historic'), {
      senderId: 'worker',
      receiverId: inactive,
      content: 'historic',
    });
    await setDoc(doc(db, 'motoboy_assignments', 'existing'), {
      assigned_to: moto,
      status: 'pending',
    });
  });
});
after(async () => {
  if (env) await env.cleanup();
});
const dbFor = (id) => env.authenticatedContext(id).firestore();
const message = (sender, receiver) =>
  setDoc(doc(dbFor(sender), 'messages', `${sender}_${receiver}`), {
    senderId: sender,
    receiverId: receiver,
    content: 'QA',
  });
test('HF03 inactive recipient and historical preservation', async () => {
  await assertFails(message('worker', inactive));
  await assertFails(message(inactive, 'worker'));
  await assertSucceeds(message('worker', jose));
  await assertSucceeds(getDoc(doc(dbFor('worker'), 'messages', 'historic')));
});
test('HF035 private communication only with Ryan', async () => {
  await assertSucceeds(message(ryan, moto));
  await assertSucceeds(message(moto, ryan));
  await assertFails(message('admin', moto));
  await assertFails(message(moto, 'worker'));
});
test('HF035 direct ride writes honor restriction', async () => {
  await assertFails(
    setDoc(doc(dbFor('dispatch'), 'motoboy_assignments', 'forged'), {
      assigned_to: moto,
      status: 'pending',
    })
  );
  await assertFails(
    updateDoc(doc(dbFor('admin'), 'motoboy_assignments', 'existing'), { assigned_to: jose })
  );
  await assertSucceeds(
    setDoc(doc(dbFor(ryan), 'motoboy_assignments', 'test'), {
      assigned_to: moto,
      status: 'pending',
    })
  );
});
test('HF04 authorization probe requires own identity', async () => {
  await assertSucceeds(getDoc(doc(dbFor(jose), 'mobile_web_access', jose)));
  for (const id of [ryan, moto, 'admin', 'worker', inactive])
    await assertFails(getDoc(doc(dbFor(id), 'mobile_web_access', jose)));
  await assertFails(
    getDoc(doc(env.unauthenticatedContext().firestore(), 'mobile_web_access', jose))
  );
  await assertFails(setDoc(doc(dbFor(jose), 'mobile_web_access', jose), { enabled: true }));
  await assertFails(getDocs(collection(dbFor(jose), 'mobile_web_access')));
});

test('HF04A Mototeste own access and cross-account denial', async () => {
  await assertSucceeds(getDoc(doc(dbFor(moto), 'mobile_web_access', moto)));
  for (const id of [jose, ryan, 'admin', 'worker', inactive]) {
    await assertFails(getDoc(doc(dbFor(id), 'mobile_web_access', moto)));
  }
  await assertFails(getDoc(doc(dbFor('worker'), 'mobile_web_access', 'worker')));
  await assertFails(
    getDoc(doc(env.unauthenticatedContext().firestore(), 'mobile_web_access', moto))
  );
  await assertFails(setDoc(doc(dbFor(moto), 'mobile_web_access', moto), { enabled: true }));
  await assertFails(getDocs(collection(dbFor(moto), 'mobile_web_access')));
});

test('HF04C new active motoboy can read own probe only', async () => {
  const id = 'qa-new-rider';
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'users', id), { active: true, role: 'employee', sectors: ['motoboys'] });
    await setDoc(doc(db, 'auth_links', id), { user_id: id, role: 'employee', active: true });
  });
  await assertSucceeds(getDoc(doc(dbFor(id), 'mobile_web_access', id)));
  await assertFails(getDoc(doc(dbFor(id), 'mobile_web_access', jose)));
  await assertFails(getDoc(doc(dbFor('worker'), 'mobile_web_access', 'worker')));
  await assertFails(getDoc(doc(dbFor('admin'), 'mobile_web_access', 'admin')));
  await env.withSecurityRulesDisabled(async (ctx) => {
    await updateDoc(doc(ctx.firestore(), 'users', id), { active: false });
  });
  await assertFails(getDoc(doc(dbFor(id), 'mobile_web_access', id)));
});

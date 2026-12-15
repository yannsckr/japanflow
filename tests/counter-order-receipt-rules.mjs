import { readFileSync } from 'node:fs';
import {
  initializeTestEnvironment,
  assertSucceeds,
  assertFails,
} from '@firebase/rules-unit-testing';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';

// Never run this suite against a production project or remote emulator.
const host = process.env.FIRESTORE_EMULATOR_HOST;
if (!host || !/^(127\.0\.0\.1|localhost):\d+$/.test(host)) {
  throw new Error('Execute somente pelo emulador Firestore local.');
}
const [emulatorHost, port] = host.split(':');
const env = await initializeTestEnvironment({
  projectId: 'demo-japanflow-receipts',
  firestore: {
    host: emulatorHost,
    port: Number(port),
    rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'),
  },
});
const dbFor = (uid) => env.authenticatedContext(uid).firestore();
try {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    for (const [uid, username, sectors, active] of [
      ['julio-test', 'julio_', ['expedicao'], true],
      ['seller-test', 'vendedor', ['vendas'], true],
      ['rider-test', 'motoboy', ['motoboys'], true],
      ['inactive-test', 'julio', ['expedicao'], false],
    ]) {
      await setDoc(doc(db, 'auth_links', uid), { user_id: uid, role: 'employee', active });
      await setDoc(doc(db, 'users', uid), { username, sectors, active });
    }
    await setDoc(doc(db, 'counter_orders', 'order-test'), {
      created_by_id: 'seller-test',
      status: 'pending',
    });
    await setDoc(doc(db, 'counter_orders', 'received-test'), {
      created_by_id: 'seller-test',
      status: 'received',
      received_at: new Date(),
      received_by_id: 'julio-test',
    });
    await setDoc(doc(db, 'system_notifications', 'notice-test'), {
      recipient_user_id: 'seller-test',
      type: 'counter_order_received',
      read: false,
      popup_acknowledged: false,
    });
  });
  const julio = dbFor('julio-test'),
    seller = dbFor('seller-test'),
    rider = dbFor('rider-test');
  const order = (db) => doc(db, 'counter_orders', 'order-test');
  const notice = (db) => doc(db, 'system_notifications', 'notice-test');
  await assertSucceeds(
    getDocs(
      query(collection(julio, 'counter_orders'), where('status', 'in', ['pending', 'ordered']))
    )
  );
  await assertSucceeds(getDoc(order(seller)));
  await assertFails(getDoc(order(rider)));
  await assertFails(getDoc(order(dbFor('inactive-test'))));
  await assertFails(getDoc(order(env.unauthenticatedContext().firestore())));
  await assertFails(updateDoc(order(julio), { status: 'received' }));
  await assertFails(updateDoc(order(seller), { received_by_id: 'julio-test' }));
  await assertFails(updateDoc(order(seller), { created_by_id: 'julio-test' }));
  await assertSucceeds(updateDoc(order(seller), { status: 'ordered' }));
  await assertSucceeds(
    setDoc(doc(seller, 'counter_orders', 'new-test'), {
      created_by_id: 'seller-test',
      status: 'pending',
    })
  );
  await assertFails(
    setDoc(doc(seller, 'counter_orders', 'spoof-test'), {
      created_by_id: 'julio-test',
      status: 'pending',
    })
  );
  await assertFails(
    updateDoc(doc(seller, 'counter_orders', 'received-test'), { status: 'pending' })
  );
  await assertSucceeds(
    updateDoc(doc(seller, 'counter_orders', 'received-test'), { status: 'completed' })
  );
  await assertFails(
    setDoc(doc(julio, 'system_notifications', 'forged-test'), {
      recipient_user_id: 'seller-test',
      type: 'counter_order_received',
    })
  );
  await assertFails(getDoc(notice(julio)));
  await assertFails(updateDoc(notice(julio), { popup_acknowledged: true }));
  await assertSucceeds(
    getDocs(
      query(
        collection(seller, 'system_notifications'),
        where('recipient_user_id', '==', 'seller-test'),
        where('type', '==', 'counter_order_received'),
        where('popup_acknowledged', '==', false)
      )
    )
  );
  await assertSucceeds(updateDoc(notice(seller), { popup_acknowledged: true }));
  await assertFails(updateDoc(notice(seller), { popup_acknowledged: false }));
  await assertFails(updateDoc(notice(seller), { message: 'alterado' }));
  await assertSucceeds(updateDoc(notice(seller), { read: true }));
  console.log('PASSOU: 21 verificacoes de seguranca de encomendas e notificacoes.');
} finally {
  await env.cleanup();
}

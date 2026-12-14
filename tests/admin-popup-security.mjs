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
  where,
  setDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
} from 'firebase/firestore';

const projectId = 'demo-japanflow-announcements';
const host = process.env.FIRESTORE_EMULATOR_HOST;
if (!host || !/^(127\.0\.0\.1|localhost):\d+$/.test(host))
  throw new Error('Execute somente pelo emulador local.');
const [hostname, port] = host.split(':');
const env = await initializeTestEnvironment({
  projectId,
  firestore: {
    host: hostname,
    port: Number(port),
    rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'),
  },
});
const db = (uid) => env.authenticatedContext(uid).firestore();
const popup = (store, id) => doc(store, 'admin_popups', id);
const ack = (store, id) => doc(store, 'admin_popup_acks', id);
const payload = (mode, users = [], sectors = [], author = 'admin') => ({
  title: 'Comunicado de teste',
  content: 'Somente emulador',
  created_by: author,
  target_mode: mode,
  target_users: users,
  target_sectors: sectors,
  created_at: serverTimestamp(),
});
const receipt = (user, id) => ({
  user_id: user,
  popup_id: id,
  created_at: serverTimestamp(),
  acknowledged_at: serverTimestamp(),
});
let count = 0;
async function ok(label, promise, allowed = true) {
  await (allowed ? assertSucceeds(promise) : assertFails(promise));
  count++;
  console.log(`PASSOU: ${label}`);
}
try {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const store = ctx.firestore();
    for (const [id, role, sectors, active, linkActive] of [
      ['admin', 'admin', [], true, true],
      ['ti', 'employee', ['ti'], true, true],
      ['rider', 'employee', ['motoboys'], true, true],
      ['seller', 'employee', ['vendas'], true, true],
      ['inactive', 'employee', ['motoboys'], false, true],
      ['blocked', 'employee', ['motoboys'], true, false],
    ]) {
      await setDoc(doc(store, 'users', id), { username: id, role, sectors, active });
      await setDoc(doc(store, 'auth_links', id), { user_id: id, role, active: linkActive });
    }
    await setDoc(popup(store, 'global'), payload('all'));
    await setDoc(popup(store, 'rider-sector'), payload('sector', [], ['motoboys']));
    await setDoc(popup(store, 'seller-sector'), payload('sector', [], ['vendas']));
    await setDoc(popup(store, 'rider-private'), payload('users', ['rider']));
    await setDoc(popup(store, 'seller-private'), payload('users', ['seller']));
    await setDoc(ack(store, 'legacy-ack'), {
      user_id: 'rider',
      popup_id: 'rider-private',
      created_at: serverTimestamp(),
    });
  });
  const rider = db('rider'),
    seller = db('seller'),
    admin = db('admin'),
    ti = db('ti');
  const riderPopups = collection(rider, 'admin_popups');
  await ok(
    'Mobile consulta anuncios gerais',
    getDocs(query(riderPopups, where('target_mode', '==', 'all')))
  );
  await ok(
    'ERP consulta anuncios do proprio setor',
    getDocs(
      query(
        riderPopups,
        where('target_mode', '==', 'sector'),
        where('target_sectors', 'array-contains', 'motoboys')
      )
    )
  );
  await ok(
    'ERP consulta anuncios pessoais',
    getDocs(
      query(
        riderPopups,
        where('target_mode', '==', 'users'),
        where('target_users', 'array-contains', 'rider')
      )
    )
  );
  await ok('Funcionario nao pode listar todos os anuncios', getDocs(riderPopups), false);
  await ok(
    'Funcionario nao pode consultar outro setor',
    getDocs(
      query(
        riderPopups,
        where('target_mode', '==', 'sector'),
        where('target_sectors', 'array-contains', 'vendas')
      )
    ),
    false
  );
  await ok(
    'Funcionario nao pode ler mensagem privada de terceiro',
    getDoc(popup(rider, 'seller-private')),
    false
  );
  await ok(
    'Funcionario nao pode ler mensagem de outro setor',
    getDoc(popup(rider, 'seller-sector')),
    false
  );
  await ok('Funcionario autorizado le seu anuncio pessoal', getDoc(popup(rider, 'rider-private')));
  await ok(
    'Anonimo nao le anuncios',
    getDoc(popup(env.unauthenticatedContext().firestore(), 'global')),
    false
  );
  await ok('Usuario inativo nao le anuncios', getDoc(popup(db('inactive'), 'global')), false);
  await ok('Vinculo inativo nao le anuncios', getDoc(popup(db('blocked'), 'global')), false);
  await ok('Administracao pode listar todos', getDocs(collection(admin, 'admin_popups')));
  await ok('TI autorizado pode enviar', setDoc(popup(ti, 'new-ti'), payload('all', [], [], 'ti')));
  await ok('Admin pode enviar', setDoc(popup(admin, 'new-admin'), payload('all')));
  await ok(
    'Funcionario nao pode enviar',
    setDoc(popup(rider, 'fake'), payload('all', [], [], 'rider')),
    false
  );
  await ok(
    'Admin nao pode falsificar autoria',
    setDoc(popup(admin, 'fake-author'), payload('all', [], [], 'rider')),
    false
  );
  await ok(
    'Funcionario nao pode editar anuncio',
    updateDoc(popup(rider, 'global'), { title: 'Forjado' }),
    false
  );
  await ok('Funcionario nao pode excluir anuncio', deleteDoc(popup(rider, 'global')), false);
  await ok('Leitura antiga permanece acessivel', getDoc(ack(rider, 'legacy-ack')));
  await ok(
    'Confirmacao propria com ID deterministico',
    setDoc(ack(rider, 'rider:global'), receipt('rider', 'global'))
  );
  await ok(
    'Confirmacao duplicada nao sobrescreve data',
    setDoc(ack(rider, 'rider:global'), receipt('rider', 'global')),
    false
  );
  await ok(
    'ID arbitrario nao cria duplicata',
    setDoc(ack(rider, 'fake-id'), receipt('rider', 'global')),
    false
  );
  await ok(
    'Nao confirma por terceiro',
    setDoc(ack(rider, 'seller:global'), receipt('seller', 'global')),
    false
  );
  await ok(
    'Nao confirma anuncio sem acesso',
    setDoc(ack(rider, 'rider:seller-private'), receipt('rider', 'seller-private')),
    false
  );
  await ok(
    'Nao confirma anuncio inexistente',
    setDoc(ack(rider, 'rider:missing'), receipt('rider', 'missing')),
    false
  );
  await ok('Nao le confirmacao de terceiro', getDoc(ack(seller, 'rider:global')), false);
  await ok(
    'Consulta propria de confirmacoes',
    getDocs(query(collection(rider, 'admin_popup_acks'), where('user_id', '==', 'rider')))
  );
  await ok('Nao lista confirmacoes alheias', getDocs(collection(rider, 'admin_popup_acks')), false);
  await ok('Admin consulta confirmacoes', getDocs(collection(admin, 'admin_popup_acks')));
  await ok('Funcionario nao exclui confirmacao', deleteDoc(ack(rider, 'rider:global')), false);
  await ok('Admin pode excluir anuncio', deleteDoc(popup(admin, 'new-admin')));
  console.log(`\nPASSOU: ${count} verificacoes de seguranca dos anuncios.`);
} finally {
  await env.cleanup();
}

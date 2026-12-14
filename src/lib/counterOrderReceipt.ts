import { getFunctions, httpsCallable } from 'firebase/functions';
import { doc, runTransaction, Timestamp } from 'firebase/firestore';
import app, { db } from '@/lib/firebase';

export async function confirmCounterOrderReceipt(orderId: string) {
  const call = httpsCallable<{ orderId: string }, { alreadyReceived: boolean }>(
    getFunctions(app, 'southamerica-east1'),
    'confirmCounterOrderReceipt'
  );
  return (await call({ orderId })).data;
}

// Read current status/history inside the transaction to avoid losing receipt audit on concurrent edits.
export async function changeCounterOrderStatus(
  orderId: string,
  status: string,
  actor: { id: string; name: string }
) {
  if (!['pending', 'ordered', 'completed', 'canceled'].includes(status)) {
    throw new Error('Status inválido.');
  }
  await runTransaction(db, async (tx) => {
    const ref = doc(db, 'counter_orders', orderId);
    const snapshot = await tx.get(ref);
    if (!snapshot.exists()) throw new Error('Encomenda não encontrada.');
    const order = snapshot.data();
    if (order.status === status) return;
    if (
      (order.received_at || order.status === 'received') &&
      ['pending', 'ordered'].includes(status)
    ) {
      throw new Error('Não é possível reabrir uma encomenda recebida.');
    }
    const now = new Date().toISOString();
    tx.update(ref, {
      status,
      status_history: [
        ...(Array.isArray(order.status_history) ? order.status_history : []),
        { status, at: now, by_id: actor.id, by_name: actor.name },
      ],
      ...(status === 'ordered' && !order.ordered_at ? { ordered_at: now } : {}),
      updated_at: Timestamp.now(),
    });
  });
}

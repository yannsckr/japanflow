'use strict';
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');
const { canReceive, receiptDecision } = require('./counterOrderReceiptCore.cjs');

const validId = (value) => typeof value === 'string' && /^[\w-]{1,180}$/.test(value);
const confirmCounterOrderReceipt = onCall(
  { region: 'southamerica-east1', enforceAppCheck: true, maxInstances: 5 },
  async (request) => {
    if (!request.auth?.uid) throw new HttpsError('unauthenticated', 'Faça login.');
    const orderId = request.data?.orderId;
    if (!validId(orderId)) throw new HttpsError('invalid-argument', 'Encomenda inválida.');
    const db = getFirestore();
    return db.runTransaction(async (tx) => {
      const link = (await tx.get(db.doc(`auth_links/${request.auth.uid}`))).data();
      if (!link || link.active === false || !validId(link.user_id))
        throw new HttpsError('permission-denied', 'Vínculo inativo.');
      const user = (await tx.get(db.doc(`users/${link.user_id}`))).data();
      if (!canReceive(user, link))
        throw new HttpsError('permission-denied', 'Sem permissão de recebimento.');
      const ref = db.doc(`counter_orders/${orderId}`);
      const order = (await tx.get(ref)).data();
      if (!order) throw new HttpsError('not-found', 'Encomenda não encontrada.');
      const decision = receiptDecision(order);
      if (decision === 'already') return { alreadyReceived: true };
      if (decision !== 'receive')
        throw new HttpsError('failed-precondition', 'Esta encomenda não está aguardando recebimento.');
      if (!validId(order.created_by_id))
        throw new HttpsError('failed-precondition', 'Encomenda sem solicitante válido. Procure a administração.');
      const recipient = await tx.get(db.doc(`users/${order.created_by_id}`));
      if (!recipient.exists)
        throw new HttpsError('failed-precondition', 'Solicitante não localizado. Procure a administração.');
      const notificationId = `counter_order_received_${orderId}`;
      const notificationRef = db.doc(`system_notifications/${notificationId}`);
      const notification = await tx.get(notificationRef);
      if (notification.exists)
        throw new HttpsError('failed-precondition', 'Recebimento já registrado. Procure a administração.');
      const actorName = String(user.name || user.username || 'Colaborador').slice(0, 160);
      const item = String(order.item_name || 'Encomenda').slice(0, 250);
      const quantity = Number.isFinite(order.quantity) ? order.quantity : 1;
      const event = { status: 'received', at: new Date().toISOString(), by_id: link.user_id, by_name: actorName };
      tx.update(ref, {
        status: 'received',
        status_history: FieldValue.arrayUnion(event),
        received_at: FieldValue.serverTimestamp(),
        received_by_id: link.user_id,
        received_by_name: actorName,
        receipt_notification_id: notificationId,
        updated_at: FieldValue.serverTimestamp(),
      });
      tx.create(notificationRef, {
        recipient_user_id: order.created_by_id,
        type: 'counter_order_received',
        source: 'counter_orders',
        title: 'Sua encomenda chegou!',
        message: `${item} — quantidade: ${quantity}. Recebida por ${actorName}. Você já pode dar prosseguimento ao pedido.`,
        severity: 'info',
        order_id: orderId,
        read: false,
        popup_acknowledged: false,
        created_at: FieldValue.serverTimestamp(),
      });
      return { alreadyReceived: false };
    });
  }
);
module.exports = { confirmCounterOrderReceipt };

'use strict';
function canReceive(user, link) {
  if (!user || !link || user.active === false || link.active === false) return false;
  const username = String(user.username || '').trim().toLowerCase().replace(/_+$/, '');
  return username === 'julio' || link.role === 'admin' ||
    (Array.isArray(user.sectors) && user.sectors.some((s) => ['ti', 'compras', 'estoque', 'vendas'].includes(s)));
}
function receiptDecision(order) {
  if (order.received_at || order.receipt_notification_id || order.status === 'received') return 'already';
  return ['pending', 'ordered'].includes(order.status) ? 'receive' : 'blocked';
}
module.exports = { canReceive, receiptDecision };

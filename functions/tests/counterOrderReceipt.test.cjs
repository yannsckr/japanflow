'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { canReceive, receiptDecision } = require('../counterOrderReceiptCore.cjs');
test('Julio ativo, inclusive alias legado, pode receber', () => {
  assert.equal(canReceive({ username: 'JULIO_' }, { active: true }), true);
  assert.equal(canReceive({ username: 'julio', active: false }, { active: true }), false);
  assert.equal(canReceive({ username: 'julio' }, { active: false }), false);
});
test('preserva operacao dos setores autorizados e administracao', () => {
  for (const sector of ['compras', 'estoque', 'vendas', 'ti'])
    assert.equal(canReceive({ sectors: [sector] }, {}), true);
  assert.equal(canReceive({}, { role: 'admin' }), true);
  assert.equal(canReceive({ sectors: ['motoboys'] }, {}), false);
  assert.equal(canReceive(null, { role: 'admin' }), false);
});
test('somente pendente ou pedido podem ser recebidos', () => {
  for (const status of ['pending', 'ordered']) assert.equal(receiptDecision({ status }), 'receive');
  for (const status of ['completed', 'canceled', 'unknown']) assert.equal(receiptDecision({ status }), 'blocked');
});
test('recebimento anterior nunca dispara novo aviso', () => {
  assert.equal(receiptDecision({ status: 'received' }), 'already');
  assert.equal(receiptDecision({ status: 'completed', received_at: {} }), 'already');
  assert.equal(receiptDecision({ status: 'pending', receipt_notification_id: 'x' }), 'already');
});

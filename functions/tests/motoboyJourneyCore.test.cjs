'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { saoPauloDay, operationalDay, isOpenRideForDay } = require('../motoboyJourneyCore.cjs');

const timestamp = (iso) => ({
  toDate: () => new Date(iso),
});

test('converte timestamps para o dia operacional de Sao Paulo', () => {
  assert.equal(saoPauloDay(timestamp('2026-12-01T02:00:00Z')), '2026-11-30');
  assert.equal(saoPauloDay(timestamp('2026-12-01T15:00:00Z')), '2026-12-01');
});

test('usa scheduled_for antes de created_at', () => {
  assert.equal(
    operationalDay({
      scheduled_for: '2026-11-30',
      created_at: timestamp('2026-12-01T15:00:00Z'),
    }),
    '2026-11-30'
  );
});

test('usa created_at quando scheduled_for nao existe', () => {
  assert.equal(
    operationalDay({
      scheduled_for: null,
      created_at: timestamp('2026-12-01T02:00:00Z'),
    }),
    '2026-11-30'
  );
});

test('corridas antigas nao bloqueiam o encerramento de hoje', () => {
  const oldRide = {
    assigned_to: 'rafael',
    status: 'pending',
    created_at: timestamp('2026-11-29T15:00:00Z'),
  };

  assert.equal(isOpenRideForDay(oldRide, 'rafael', '2026-11-30'), false);
});

test('corridas abertas do dia bloqueiam o encerramento', () => {
  const pending = {
    assigned_to: 'rafael',
    status: 'pending',
    created_at: timestamp('2026-11-30T15:00:00Z'),
  };

  const accepted = { ...pending, status: 'accepted' };

  assert.equal(isOpenRideForDay(pending, 'rafael', '2026-11-30'), true);
  assert.equal(isOpenRideForDay(accepted, 'rafael', '2026-11-30'), true);
});

test('nao bloqueia corrida de outro motoboy ou ja concluida', () => {
  const base = {
    assigned_to: 'rafael',
    status: 'pending',
    created_at: timestamp('2026-11-30T15:00:00Z'),
  };

  assert.equal(isOpenRideForDay(base, 'luciano', '2026-11-30'), false);
  assert.equal(isOpenRideForDay({ ...base, status: 'completed' }, 'rafael', '2026-11-30'), false);
});

// HF-01A - protecao do encerramento operacional

const currentDay = '2026-12-03';

const pendingRide = {
  assigned_to: 'motoboy-test',
  status: 'pending',
  created_at: timestamp('2026-12-01T12:00:00Z'),
};

const blocksJourney = (ride) => isOpenRideForDay(ride, 'motoboy-test', currentDay);

test('HF-01A: corrida antiga pendente nao bloqueia', () => {
  assert.equal(blocksJourney(pendingRide), false);
});

test('HF-01A: corrida antiga aceita bloqueia', () => {
  assert.equal(
    blocksJourney({
      ...pendingRide,
      status: 'accepted',
    }),
    true
  );
});

test('HF-01A: redesignacao de hoje bloqueia', () => {
  assert.equal(
    blocksJourney({
      ...pendingRide,
      assigned_at: timestamp('2026-12-03T12:00:00Z'),
    }),
    true
  );
});

test('HF-01A: agendamento antigo redesignado hoje bloqueia', () => {
  assert.equal(
    blocksJourney({
      ...pendingRide,
      scheduled_for: '2026-12-01',
      assigned_at: timestamp('2026-12-03T12:00:00Z'),
    }),
    true
  );
});

test('HF-01A: agendamento futuro nao bloqueia', () => {
  assert.equal(
    blocksJourney({
      ...pendingRide,
      scheduled_for: '2026-12-04',
      assigned_at: timestamp('2026-12-03T12:00:00Z'),
    }),
    false
  );
});

test('HF-01A: corrida aceita com agendamento futuro bloqueia', () => {
  assert.equal(
    blocksJourney({
      ...pendingRide,
      status: 'accepted',
      scheduled_for: '2026-12-04',
    }),
    true
  );
});

test('HF-01A: pendencia sem data bloqueia por seguranca', () => {
  assert.equal(
    blocksJourney({
      assigned_to: 'motoboy-test',
      status: 'pending',
    }),
    true
  );
});

test('HF-01A: corrida cancelada nao bloqueia', () => {
  assert.equal(
    blocksJourney({
      ...pendingRide,
      status: 'cancelled',
    }),
    false
  );
});

test('HF-01A: corrida agendada para hoje bloqueia', () => {
  assert.equal(
    blocksJourney({
      ...pendingRide,
      scheduled_for: currentDay,
    }),
    true
  );
});

// HF-01A-DATES
test('HF-01A-DATES: rejeita dia inexistente', () => {
  assert.equal(saoPauloDay('2026-02-30'), null);
  assert.equal(saoPauloDay('2026-13-01'), null);
  assert.equal(saoPauloDay('2026-02-30T12:00:00Z'), null);
  assert.equal(saoPauloDay('2026-12-03T12:00:00'), null);
  assert.equal(
    saoPauloDay({
      toDate() {
        throw new Error('bad');
      },
    }),
    null
  );
  assert.equal(saoPauloDay('2024-02-29'), '2024-02-29');
});
test('HF-01A-DATES: agendamento invalido nao libera corrida', () => {
  assert.equal(blocksJourney({ ...pendingRide, scheduled_for: '2026-99-99' }), true);
});
test('HF-01A-DATES: designacao invalida nao libera corrida antiga', () => {
  assert.equal(blocksJourney({ ...pendingRide, assigned_at: 'invalid' }), true);
});
test('HF-01A-DATES: designacao futura sem agendamento bloqueia', () => {
  assert.equal(blocksJourney({ ...pendingRide, assigned_at: '2026-12-04' }), true);
});

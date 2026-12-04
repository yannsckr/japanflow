import { describe, expect, it } from 'vitest';
import { buildMonthlyReport, type HistoryRecord, type Raw } from './monthlyReportModel';
const a = { id: 'a', name: 'A' };
const b = { id: 'b', name: 'B' };
const initial = {
  assigned_to: a.id,
  assigned_at: '2026-12-01T12:00:00.000Z',
  created_at: '2026-12-01T12:00:00.000Z',
  status: 'accepted',
  expected_distance_meters: 8000,
  expected_return_meters: 8000,
};
const carried = { ...initial, status: 'backlog', backlog_entry_id: 'entry' };
const moved = (user: string) => ({
  ...initial,
  assigned_to: user,
  status: 'pending',
  assigned_at: '2026-12-02T14:00:00.000Z',
  scheduled_for: '2026-12-04T11:00:00.000Z',
  backlog_rescheduled_day: '2026-12-04',
  expected_distance_meters: 9000,
  expected_return_meters: 9000,
});
const event = (id: string, time: string, before: Raw | null, after: Raw | null): HistoryRecord => ({
  id,
  data: { ride_id: 'r', event_at: time, before, after },
});
const journeys = [
  {
    user_id: 'a',
    day: '2026-12-01',
    started_at: '2026-12-01T10:00:00.000Z',
    ended_at: '2026-12-01T21:00:00.000Z',
    start_odometer: 187487,
    end_odometer: 187813,
    odometer_km: 999,
  },
];
describe('HF01C historical backlog', () => {
  it('keeps real odometer independent of backlog and planned distance', () => {
    const report = buildMonthlyReport(
      '2026-12',
      [a],
      journeys,
      [{ id: 'r', data: carried }],
      [event('close', '2026-12-01T21:00:00.000Z', initial, carried)]
    );
    const day = report[0].days[0];
    expect(day.km).toBe(326);
    expect(day.assigned).toBe(1);
    expect(day.completed).toBe(0);
    expect(day.expectedMeters ?? 0).toBe(0);
    expect(day.details[0].status).toBe('Aguardando realocação');
  });
  it('retains old day when rescheduling to the same rider and counts completion once', () => {
    const next = moved('a');
    const done = { ...next, status: 'completed', completed_at: '2026-12-04T15:00:00.000Z' };
    const events = [
      event('close', '2026-12-01T21:00:00.000Z', initial, carried),
      event('move', '2026-12-02T14:00:00.000Z', carried, next),
      event('finish', '2026-12-04T15:00:00.000Z', next, done),
    ];
    const [section] = buildMonthlyReport(
      '2026-12',
      [a],
      journeys,
      [{ id: 'r', data: done }],
      [...events, events[2]]
    );
    expect(section.days.map((d) => d.date)).toEqual(['2026-12-01', '2026-12-04']);
    expect(section.days[0].details[0].status).toBe('Realocada');
    expect(section.days[0].km).toBe(326);
    expect(section.days[0].expectedMeters ?? 0).toBe(0);
    expect(section.days[1].expectedMeters).toBe(18000);
    expect(section.totalAssigned).toBe(2);
    expect(section.totalCompleted).toBe(1);
  });
  it('retains the original rider when another rider takes the same delivery', () => {
    const next = moved('b');
    const done = { ...next, status: 'completed', completed_at: '2026-12-04T15:00:00.000Z' };
    const report = buildMonthlyReport(
      '2026-12',
      [a, b],
      journeys,
      [{ id: 'r', data: done }],
      [
        event('close', '2026-12-01T21:00:00.000Z', initial, carried),
        event('move', '2026-12-02T14:00:00.000Z', carried, next),
        event('finish', '2026-12-04T15:00:00.000Z', next, done),
      ]
    );
    expect(report.find((s) => s.person.id === 'a')?.totalKm).toBe(326);
    expect(report.find((s) => s.person.id === 'a')?.totalCompleted).toBe(0);
    expect(report.find((s) => s.person.id === 'b')?.totalCompleted).toBe(1);
    expect(report.find((s) => s.person.id === 'b')?.days[0].date).toBe('2026-12-04');
  });
});

import { describe, expect, it } from 'vitest';
import { buildMonthlyReport } from '../monthlyReportModel';
import { reportSheets } from '../monthlyReportExport';
const people = [{ id: 'real', name: 'Luciano' }];
const journey = {
  day: '2026-12-01',
  started_at: '2026-12-01T10:00:00Z',
  ended_at: '2026-12-01T20:00:00Z',
  start_odometer: 100,
  end_odometer: 426,
};
describe('operational monthly scope', () => {
  it('excludes historical riders absent from the allowed roster, including exports', () => {
    const sections = buildMonthlyReport(
      '2026-12',
      people,
      [
        { ...journey, user_id: 'real' },
        { ...journey, user_id: 'test' },
        { ...journey, user_id: 'inactive' },
      ],
      [],
      [],
      true
    );
    expect(sections.map((s) => s.person.id)).toEqual(['real']);
    expect(sections[0].totalKm).toBe(326);
    expect(reportSheets(sections)[0].rows.at(-1)?.[4]).toBe(326);
  });
  it('preserves the actual completion after reassignment from a hidden rider', () => {
    const old = { assigned_to: 'test', status: 'pending', assigned_at: '2026-12-01T10:00:00Z' };
    const next = { ...old, assigned_to: 'real', assigned_at: '2026-12-01T11:00:00Z' };
    const done = { ...next, status: 'completed', completed_at: '2026-12-01T12:00:00Z' };
    const sections = buildMonthlyReport(
      '2026-12',
      people,
      [],
      [{ id: 'r', data: done }],
      [
        {
          id: 'e',
          data: { ride_id: 'r', event_at: '2026-12-01T11:00:00Z', before: old, after: next },
        },
      ],
      true
    );
    expect(sections.map((s) => s.person.id)).toEqual(['real']);
    expect(sections[0].totalCompleted).toBe(1);
  });
  it('includes the test rider when explicitly allowed', () => {
    const sections = buildMonthlyReport(
      '2026-12',
      [...people, { id: 'test', name: 'Mototeste' }],
      [{ ...journey, user_id: 'test' }],
      [],
      [],
      true
    );
    expect(sections.find((s) => s.person.id === 'test')?.totalKm).toBe(326);
  });
});

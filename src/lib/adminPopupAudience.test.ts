import { describe, expect, it } from 'vitest';
import { popupAckId, selectUnreadPopups } from './adminPopupAudience';

const popups = [
  { id: 'new', target_mode: 'all', created_at: '2026-12-14T12:00:00Z' },
  { id: 'old', target_mode: 'all', created_at: '2026-12-13T12:00:00Z' },
  {
    id: 'sector',
    target_mode: 'sector',
    target_sectors: ['motoboys'],
    created_at: '2026-12-12T12:00:00Z',
  },
  {
    id: 'personal',
    target_mode: 'users',
    target_users: ['rider'],
    created_at: '2026-12-11T12:00:00Z',
  },
  {
    id: 'other',
    target_mode: 'users',
    target_users: ['other'],
    created_at: '2026-12-10T12:00:00Z',
  },
];
const ids = (acked: string[] = [], allOnly = true, user = 'rider') =>
  selectUnreadPopups(popups, new Set(acked), user, ['motoboys'], allOnly).map((p) => p.id);
describe('Administrative announcements', () => {
  it('mobile shows global messages in chronological order', () =>
    expect(ids()).toEqual(['old', 'new']));
  it('honors prior acknowledgements including legacy documents', () =>
    expect(ids(['old'])).toEqual(['new']));
  it('ERP keeps sector and personal targeting', () =>
    expect(ids([], false)).toEqual(['personal', 'sector', 'old', 'new']));
  it('does not show a message for another user', () =>
    expect(ids([], false)).not.toContain('other'));
  it('does not show messages without an identity', () => expect(ids([], true, '')).toEqual([]));
  it('uses stable, unambiguous acknowledgement document IDs', () => {
    expect(popupAckId('a:b', 'c')).not.toBe(popupAckId('a', 'b:c'));
    expect(popupAckId('rider', 'old')).toBe(popupAckId('rider', 'old'));
    expect(popupAckId('a/b', 'c')).not.toContain('/');
  });
});

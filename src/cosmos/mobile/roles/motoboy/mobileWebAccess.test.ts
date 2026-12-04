import { describe, expect, it } from 'vitest';
import type { User } from '@/types';
import { isMobileWebUser, MOBILE_WEB_USER_ID, MOBILE_WEB_TEST_USER_ID } from './mobileWebAccess';
const jose: User = {
  id: MOBILE_WEB_USER_ID,
  name: 'Jose',
  username: 'jose',
  active: true,
  role: 'employee',
  sectors: ['motoboys'],
};
describe('Mobile Web authorization', () => {
  it('accepts active non-admin motoboys regardless of ID', () => {
    expect(isMobileWebUser(jose)).toBe(true);
    const mototeste = { ...jose, id: MOBILE_WEB_TEST_USER_ID };
    expect(isMobileWebUser(mototeste)).toBe(true);
    expect(isMobileWebUser({ ...mototeste, active: false })).toBe(false);
    expect(isMobileWebUser({ ...mototeste, role: 'admin' })).toBe(false);
    expect(isMobileWebUser({ ...mototeste, sectors: [] })).toBe(false);
    expect(isMobileWebUser({ ...jose, id: 'other' })).toBe(true);
    expect(isMobileWebUser({ ...jose, active: false })).toBe(false);
    expect(isMobileWebUser({ ...jose, role: 'admin' })).toBe(false);
    expect(isMobileWebUser({ ...jose, sectors: [] })).toBe(false);
    expect(isMobileWebUser(null)).toBe(false);
  });
});

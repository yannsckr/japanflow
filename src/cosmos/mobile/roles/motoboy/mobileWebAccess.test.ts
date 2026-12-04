import { describe, expect, it } from 'vitest';
import type { User } from '@/types';
import { isMobileWebUser, MOBILE_WEB_USER_ID } from './mobileWebAccess';
const jose: User = {
  id: MOBILE_WEB_USER_ID,
  name: 'Jose',
  username: 'jose',
  active: true,
  role: 'employee',
  sectors: ['motoboys'],
};
describe('Mobile Web authorization', () => {
  it('accepts only the active authorized motoboy', () => {
    expect(isMobileWebUser(jose)).toBe(true);
    expect(isMobileWebUser({ ...jose, id: 'other' })).toBe(false);
    expect(isMobileWebUser({ ...jose, active: false })).toBe(false);
    expect(isMobileWebUser({ ...jose, role: 'admin' })).toBe(false);
    expect(isMobileWebUser({ ...jose, sectors: [] })).toBe(false);
    expect(isMobileWebUser(null)).toBe(false);
  });
});

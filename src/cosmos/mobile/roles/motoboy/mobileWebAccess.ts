import type { User } from '@/types';
import { isMotoboyUser } from './motoboyAccess';

export const MOBILE_WEB_USER_ID = 'emp-1796132115147';
export const MOBILE_WEB_TEST_USER_ID = 'emp-1794837590732';

export function isMobileWebUser(user: User | null | undefined): boolean {
  return Boolean(
    user && user.active === true && user.sectors.includes('motoboys') && isMotoboyUser(user)
  );
}

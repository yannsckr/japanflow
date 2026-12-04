import type { User } from '@/types';
import { isMotoboyUser } from './motoboyAccess';

export const MOBILE_WEB_USER_ID = 'emp-1796132115147';
export const MOBILE_WEB_TEST_USER_ID = 'emp-1794837590732';
const MOBILE_WEB_USER_IDS = [MOBILE_WEB_USER_ID, MOBILE_WEB_TEST_USER_ID];

export function isMobileWebUser(user: User | null | undefined): boolean {
  return Boolean(
    user &&
    MOBILE_WEB_USER_IDS.includes(user.id) &&
    user.active === true &&
    user.sectors.includes('motoboys') &&
    isMotoboyUser(user)
  );
}

import { describe, expect, it } from 'vitest';
import {
  canSeeOperationalUser,
  canUsePrivateChat,
  MOTOTESTE_ID,
  RYAN_ID,
} from '../operationalUserVisibility';

describe('HF03.5', () => {
  it('shows test account to Ryan and itself only', () => {
    expect(canSeeOperationalUser(RYAN_ID, MOTOTESTE_ID)).toBe(true);
    expect(canSeeOperationalUser(MOTOTESTE_ID, MOTOTESTE_ID)).toBe(true);
    expect(canSeeOperationalUser('other-admin', MOTOTESTE_ID)).toBe(false);
    expect(canSeeOperationalUser(undefined, MOTOTESTE_ID)).toBe(false);
  });
  it('preserves ordinary and unassigned records', () => {
    expect(canSeeOperationalUser('other', 'employee')).toBe(true);
    expect(canSeeOperationalUser('other', null)).toBe(true);
  });
  it('limits new private test conversations in both directions', () => {
    expect(canUsePrivateChat(RYAN_ID, MOTOTESTE_ID)).toBe(true);
    expect(canUsePrivateChat(MOTOTESTE_ID, RYAN_ID)).toBe(true);
    expect(canUsePrivateChat('other', MOTOTESTE_ID)).toBe(false);
    expect(canUsePrivateChat(MOTOTESTE_ID, 'other')).toBe(false);
    expect(canUsePrivateChat('other', 'employee')).toBe(true);
    expect(canUsePrivateChat('other', 'other')).toBe(false);
    expect(canUsePrivateChat(undefined, RYAN_ID)).toBe(false);
  });
});

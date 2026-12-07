import { describe, expect, it } from 'vitest';
import { canUseInventory } from './inventoryAccess';

describe('Inventory PWA eligibility', () => {
  it('accepts current inventory roles', () => {
    expect(canUseInventory({ id: 'admin', role: 'admin', active: true })).toBe(true);
    expect(canUseInventory({ id: 'worker', role: 'employee', sectors: ['estoque'] })).toBe(true);
    expect(canUseInventory({ id: 'emp-10', role: 'employee' })).toBe(true);
    expect(canUseInventory({ id: 'ti', role: 'employee', sectors: ['ti'] })).toBe(true);
  });

  it('denies other sectors, inactive users and missing identities', () => {
    expect(canUseInventory({ id: 'worker', role: 'employee', sectors: ['motoboys'] })).toBe(false);
    expect(canUseInventory({ id: 'admin', role: 'admin', active: false })).toBe(false);
    expect(canUseInventory(null)).toBe(false);
  });
});

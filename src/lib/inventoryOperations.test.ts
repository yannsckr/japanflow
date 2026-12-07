// @vitest-environment node
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, doc, getDoc, getDocs, setDoc, type Firestore } from 'firebase/firestore';
import {
  startInventory,
  saveInventoryLocation,
  finalizeInventory,
  cancelInventory,
  prepareLocation,
} from './inventoryOperations';

const actor = { id: 'stock-qa', name: 'QA', role: 'employee' };
const other = { id: 'other-qa', name: 'Other', role: 'employee' };
const location = prepareLocation(' A-01 ', [{ code: ' X ', type: 'peça', quantity: '2' }]);

describe('inventory input', () => {
  it('normalizes the location and removes empty rows', () => {
    expect(
      prepareLocation(' a ', [
        { code: '', type: '', quantity: '' },
        { code: ' x ', type: '', quantity: '1' },
      ])
    ).toEqual({
      location_code: 'A',
      items: [{ code: 'x', type: '', quantity: '1' }],
    });
    expect(() => prepareLocation('', [])).toThrow();
    expect(() => prepareLocation('A', [])).toThrow();
  });
});

const local = /^(?:127[.]0[.]0[.]1|localhost|\[::1\]):[0-9]+$/.test(
  process.env.FIRESTORE_EMULATOR_HOST || ''
);
describe.skipIf(!local)('inventory operations against Firestore emulator', () => {
  let env: RulesTestEnvironment;
  const dbFor = (id: string): Firestore =>
    env.authenticatedContext(id).firestore() as unknown as Firestore;
  beforeAll(async () => {
    env = await initializeTestEnvironment({
      projectId: 'demo-japanflow-inventory',
      firestore: { rules: readFileSync('firestore.rules', 'utf8') },
    });
    await env.clearFirestore();
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      for (const user of [actor, other]) {
        await setDoc(doc(db, 'users', user.id), {
          active: true,
          role: user.role,
          sectors: ['estoque'],
        });
        await setDoc(doc(db, 'auth_links', user.id), {
          active: true,
          role: user.role,
          user_id: user.id,
        });
      }
    });
  }, 30000);
  afterAll(async () => {
    if (env) await env.cleanup();
  });
  it('starts, saves concurrent locations, finalizes only once, and deletes popup', async () => {
    const db = dbFor(actor.id);
    const started = await startInventory(db, actor, 'QA');
    const inv = doc(db, 'inventories', started.id);
    expect((await getDoc(doc(db, 'admin_popups', started.popup_id))).exists()).toBe(true);
    await Promise.all([
      saveInventoryLocation(db, actor, started.id, location),
      saveInventoryLocation(db, actor, started.id, { ...location, location_code: 'A-02' }),
    ]);
    await expect(finalizeInventory(dbFor(other.id), other, started.id, null)).rejects.toThrow();
    expect((await getDoc(inv)).data()?.status).toBe('in_progress');
    expect((await getDocs(collection(db, 'tasks'))).size).toBe(0);
    expect((await getDocs(collection(db, 'notifications'))).size).toBe(0);
    const outcomes = await Promise.all([
      finalizeInventory(db, actor, started.id, null),
      finalizeInventory(db, actor, started.id, null),
    ]);
    expect(outcomes.sort()).toEqual(['already-completed', 'completed']);
    expect(await finalizeInventory(db, actor, started.id, location)).toBe('already-completed');
    const result = (await getDoc(inv)).data()!;
    expect(result.status).toBe('completed');
    expect(result.locations).toHaveLength(2);
    expect((await getDocs(collection(db, 'tasks'))).size).toBe(1);
    expect((await getDocs(collection(db, 'notifications'))).size).toBe(1);
    expect((await getDoc(doc(db, 'admin_popups', started.popup_id))).exists()).toBe(false);
    await expect(cancelInventory(db, actor, started.id)).rejects.toThrow();
  }, 30000);
  it('finalizes a single authorized session with pending input in one transaction', async () => {
    const db = dbFor(actor.id);
    const started = await startInventory(db, actor, 'QA-SINGLE');
    const tasksBefore = (await getDocs(collection(db, 'tasks'))).size;
    const notificationsBefore = (await getDocs(collection(db, 'notifications'))).size;
    expect(await finalizeInventory(db, actor, started.id, location)).toBe('completed');
    const result = (await getDoc(doc(db, 'inventories', started.id))).data()!;
    expect(result.status).toBe('completed');
    expect(result.locations).toEqual([location]);
    expect((await getDocs(collection(db, 'tasks'))).size).toBe(tasksBefore + 1);
    expect((await getDocs(collection(db, 'notifications'))).size).toBe(notificationsBefore + 1);
    expect((await getDoc(doc(db, 'admin_popups', started.popup_id))).exists()).toBe(false);
  }, 30000);
  it('does not finalize an empty inventory and cancels atomically', async () => {
    const db = dbFor(actor.id);
    const started = await startInventory(db, actor, 'QA-2');
    await expect(finalizeInventory(db, actor, started.id, null)).rejects.toThrow();
    expect((await getDoc(doc(db, 'inventories', started.id))).data()?.status).toBe('in_progress');
    await cancelInventory(db, actor, started.id);
    expect((await getDoc(doc(db, 'inventories', started.id))).exists()).toBe(false);
    expect((await getDoc(doc(db, 'admin_popups', started.popup_id))).exists()).toBe(false);
  }, 30000);
});

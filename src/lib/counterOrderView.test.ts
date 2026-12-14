import { describe, expect, it } from 'vitest';
import {
  filterOrders,
  newestOrders,
  isOrderLate,
  safeOrderLink,
  orderCsvCell,
  orderArrival,
  type CounterOrderView,
} from './counterOrderView';
const order = (patch: Partial<CounterOrderView> = {}): CounterOrderView => ({
  id: 'a',
  item_name: 'Sonda lâmbda',
  code: '123',
  application: null,
  quantity: 1,
  brand: 'Bosch',
  purchase_value: null,
  sold_value: null,
  deadline: '1 dia útil',
  supplier: 'Pellegrino',
  link: null,
  client_id: null,
  status: 'ordered',
  created_by_id: 'x',
  created_by_name: 'Paloma',
  created_at: '2026-12-08T12:00:00Z',
  ordered_at: '2026-12-08T12:00:00Z',
  status_history: [],
  ...patch,
});
describe('Counter order view', () => {
  it('sorts by original request, not status', () => {
    const a = order();
    const b = order({ id: 'b', created_at: '2026-12-09T12:00:00Z', status: 'pending' });
    expect(newestOrders([a, b]).map((o) => o.id)).toEqual(['b', 'a']);
  });
  it('combines accent-insensitive search and filters', () => {
    expect(
      filterOrders(
        [order(), order({ id: 'b', supplier: 'Outro' })],
        'lambda bosch',
        'ordered',
        'Pellegrino',
        'Paloma'
      ).map((o) => o.id)
    ).toEqual(['a']);
  });
  it('does not mark pending or unknown dates late', () => {
    const now = new Date('2026-12-14T12:00:00Z');
    expect(isOrderLate(order(), now)).toBe(true);
    expect(isOrderLate(order({ status: 'pending' }), now)).toBe(false);
    expect(orderArrival(order({ deadline: '12/12/2026' }))).toBeNull();
  });
  it('blocks unsafe links and spreadsheet formulas', () => {
    expect(safeOrderLink('javascript:alert(1)')).toBeNull();
    expect(safeOrderLink('https://example.com')).toBe('https://example.com/');
    expect(orderCsvCell(' =1+1')).toBe('"\' =1+1"');
    expect(orderCsvCell('a"b')).toBe('"a""b"');
  });
});

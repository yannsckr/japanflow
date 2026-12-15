import { describe, it, expect } from 'vitest';
import { filterIncomingOrders, incomingRequesters } from './incomingOrderFilters';
const orders = [
  {
    id: 'b',
    created_at: '2026-12-14',
    created_by_id: '1',
    created_by_name: 'Júlio',
    item_name: 'Vela ignição',
  },
  {
    id: 'a',
    created_at: '2026-12-01',
    created_by_id: '2',
    created_by_name: 'Rose',
    item_name: 'Disco',
  },
  { id: 'c', created_at: '', created_by_name: 'Júlio', item_name: 'Vela' },
];
describe('fila compacta de recebimento', () => {
  it('ordena pela data original, deixando datas invalidas no final', () => {
    expect(filterIncomingOrders(orders, '', '', 'newest').map((o) => o.id)).toEqual([
      'b',
      'a',
      'c',
    ]);
    expect(filterIncomingOrders(orders, '', '', 'oldest').map((o) => o.id)).toEqual([
      'a',
      'b',
      'c',
    ]);
  });
  it('combina busca sem acentos com solicitante por id', () => {
    expect(
      filterIncomingOrders(orders, 'ignicao julio', 'id:1', 'newest').map((o) => o.id)
    ).toEqual(['b']);
    expect(incomingRequesters(orders)).toHaveLength(3);
  });
  it('nao modifica a origem', () => {
    filterIncomingOrders(orders, '', '', 'oldest');
    expect(orders[0].id).toBe('b');
  });
});

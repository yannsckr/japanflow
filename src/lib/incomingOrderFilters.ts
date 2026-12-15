export type IncomingSort = 'newest' | 'oldest';
type Row = {
  id: string;
  created_at: string;
  created_by_id?: string | null;
  created_by_name?: string | null;
  item_name?: string;
  code?: string;
  brand?: string;
  supplier?: string;
  application?: string;
};
const normalized = (v: unknown) =>
  String(v ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('pt-BR')
    .trim();
const requesterKey = (o: Row) =>
  o.created_by_id ? `id:${o.created_by_id}` : `name:${normalized(o.created_by_name)}`;
export function incomingRequesters(orders: Row[]) {
  const options = new Map<string, string>();
  for (const order of orders)
    options.set(requesterKey(order), order.created_by_name || 'Não identificado');
  return [...options.entries()].sort(
    (a, b) => a[1].localeCompare(b[1], 'pt-BR') || a[0].localeCompare(b[0])
  );
}
export function filterIncomingOrders<T extends Row>(
  orders: T[],
  search: string,
  requester: string,
  sort: IncomingSort
): T[] {
  const terms = normalized(search).split(/\s+/).filter(Boolean);
  return orders
    .filter((o) => {
      if (requester && requesterKey(o) !== requester) return false;
      const hay = normalized(
        [o.item_name, o.code, o.brand, o.supplier, o.application, o.created_by_name].join(' ')
      );
      return terms.every((term) => hay.includes(term));
    })
    .sort((a, b) => {
      const at = Date.parse(a.created_at),
        bt = Date.parse(b.created_at);
      if (Number.isFinite(at) !== Number.isFinite(bt)) return Number.isFinite(at) ? -1 : 1;
      return (
        (Number.isFinite(at) && Number.isFinite(bt)
          ? sort === 'oldest'
            ? at - bt
            : bt - at
          : 0) || a.id.localeCompare(b.id)
      );
    });
}

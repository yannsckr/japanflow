import { computeArrival, parsePrazo } from '@/lib/counterOrderDeadline';

export interface CounterOrderView {
  id: string;
  item_name: string;
  code: string | null;
  application: string | null;
  quantity: number;
  brand: string | null;
  purchase_value: number | null;
  sold_value: number | null;
  deadline: string | null;
  supplier: string | null;
  link: string | null;
  client_id: string | null;
  status: string;
  created_by_id: string | null;
  created_by_name: string | null;
  created_at: string;
  ordered_at: string | null;
  status_history:
    { status: string; at: string; by_id?: string | null; by_name?: string | null }[] | null;
}
export const orderLabels: Record<string, string> = {
  pending: 'Pendente',
  ordered: 'Pedido',
  received: 'Recebido',
  completed: 'Concluído',
  canceled: 'Cancelado',
};
export const normalizeOrderText = (value: unknown) =>
  String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
const time = (value: string) => {
  const n = Date.parse(value);
  return Number.isFinite(n) ? n : 0;
};
export const newestOrders = <T extends CounterOrderView>(orders: T[]) =>
  [...orders].sort((a, b) => time(b.created_at) - time(a.created_at) || a.id.localeCompare(b.id));
export function orderArrival(o: CounterOrderView) {
  if (!o.ordered_at || !Number.isFinite(Date.parse(o.ordered_at))) return null;
  // Only interpret durations that actually specify a unit; avoid treating dates as days.
  if (
    !/^\s*\d+(?:[.,]\d+)?\s*(?:h|hr|hrs|horas?|dias?(?:\s+(?:[úu]til|[úu]teis))?)\s*$/i.test(
      o.deadline ?? ''
    )
  )
    return null;
  const parsed = parsePrazo(o.deadline);
  if (
    !parsed ||
    ('businessDays' in parsed && parsed.businessDays > 366) ||
    ('hours' in parsed && parsed.hours > 8784)
  )
    return null;
  const date = computeArrival(o.ordered_at, o.deadline);
  return date && Number.isFinite(date.getTime()) ? date : null;
}
export function isOrderLate(o: CounterOrderView, now = new Date()) {
  if (o.status !== 'ordered') return false;
  const arrival = orderArrival(o);
  if (!arrival) return false;
  if (!('hours' in (parsePrazo(o.deadline) ?? {}))) arrival.setHours(23, 59, 59, 999);
  return arrival.getTime() < now.getTime();
}
export function filterOrders(
  orders: CounterOrderView[],
  search: string,
  status: string,
  supplier: string,
  requester: string,
  now = new Date()
) {
  const terms = normalizeOrderText(search).split(/\s+/).filter(Boolean);
  return newestOrders(orders).filter((o) => {
    if (status === 'late' ? !isOrderLate(o, now) : status !== 'all' && o.status !== status)
      return false;
    if (supplier && o.supplier !== supplier) return false;
    if (requester && o.created_by_name !== requester) return false;
    const hay = normalizeOrderText(
      [
        o.item_name,
        o.code,
        o.brand,
        o.supplier,
        o.application,
        o.client_id,
        o.created_by_name,
      ].join(' ')
    );
    return terms.every((term) => hay.includes(term));
  });
}
export function safeOrderLink(value: string | null) {
  try {
    const url = new URL(value ?? '');
    return ['http:', 'https:'].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}
export function orderCsvCell(value: unknown) {
  let s = String(value ?? '');
  // Prevent spreadsheet formula execution, including leading whitespace/control characters.
  if (
    ['=', '+', '-', '@'].includes(
      Array.from(s).find((char) => char.charCodeAt(0) > 31 && !/\s/.test(char)) ?? ''
    ) ||
    /^[\t\r\n]/.test(s)
  )
    s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
}
export function ordersCsv(orders: CounterOrderView[]) {
  const headers = [
    'Item',
    'Código',
    'Marca',
    'Aplicação',
    'Quantidade',
    'Fornecedor',
    'Solicitante',
    'Cliente',
    'Compra',
    'Venda',
    'Prazo',
    'Solicitado em',
    'Pedido em',
    'Status',
    'Link',
  ];
  return (
    '\uFEFF' +
    [
      headers,
      ...orders.map((o) => [
        o.item_name,
        o.code,
        o.brand,
        o.application,
        o.quantity,
        o.supplier,
        o.created_by_name,
        o.client_id,
        o.purchase_value,
        o.sold_value,
        o.deadline,
        o.created_at,
        o.ordered_at,
        orderLabels[o.status] ?? o.status,
        safeOrderLink(o.link),
      ]),
    ]
      .map((row) => row.map(orderCsvCell).join(';'))
      .join('\r\n')
  );
}

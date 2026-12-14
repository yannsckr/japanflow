import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  Package,
  Truck,
  Car,
  CalendarDays,
  Clock,
  UserRound,
  Tag,
  Search,
  Check,
  Trash2,
  History,
  ExternalLink,
  Download,
  LayoutGrid,
  List,
  Plus,
  AlertTriangle,
  X,
  SlidersHorizontal,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import ConfirmActionDialog from '@/components/ConfirmActionDialog';
import {
  type CounterOrderView,
  orderLabels,
  orderArrival,
  isOrderLate,
  filterOrders,
  safeOrderLink,
  ordersCsv,
} from '@/lib/counterOrderView';
import { parsePrazo } from '@/lib/counterOrderDeadline';
import './counter-orders-grid.css';

interface Props {
  orders: CounterOrderView[];
  onStatus: (id: string, status: string) => Promise<void>;
  onDelete: (id: string) => void;
  onNew: () => void;
  userId?: string;
}
const money = (v: number | null) =>
  v == null ? '—' : v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const dateLabel = (v: string | null) =>
  v && Number.isFinite(Date.parse(v)) ? new Date(v).toLocaleString('pt-BR') : '—';
const choices = (orders: CounterOrderView[], key: 'supplier' | 'created_by_name') =>
  [...new Set(orders.map((o) => o[key]).filter((v): v is string => !!v))].sort((a, b) =>
    a.localeCompare(b, 'pt-BR')
  );
const info = (icon: ReactNode, label: string, value: ReactNode) => (
  <div className="jf-co-info">
    {icon}
    <span>
      <span className="jf-co-label">{label}: </span>
      {value ?? '—'}
    </span>
  </div>
);
function arrivalText(o: CounterOrderView) {
  const date = orderArrival(o);
  if (!date) return o.ordered_at ? 'Não calculada' : 'Aguardando pedido';
  return 'hours' in (parsePrazo(o.deadline) ?? {})
    ? date.toLocaleString('pt-BR')
    : date.toLocaleDateString('pt-BR');
}
function OrderDetails({ order: o }: { order: CounterOrderView }) {
  const link = safeOrderLink(o.link);
  return (
    <div className="space-y-4">
      <dl className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
        {[
          ['Código', o.code],
          ['Marca', o.brand],
          ['Aplicação', o.application],
          ['Quantidade', o.quantity],
          ['Fornecedor', o.supplier],
          ['Solicitante', o.created_by_name],
          ['ID Cliente', o.client_id],
          ['V. Compra', money(o.purchase_value)],
          ['V. Venda', money(o.sold_value)],
          ['Prazo', o.deadline],
          ['Solicitado em', dateLabel(o.created_at)],
          ['Pedido em', dateLabel(o.ordered_at)],
          ['Previsão de chegada', arrivalText(o)],
          ['Status', orderLabels[o.status] ?? o.status],
        ].map(([label, value]) => (
          <div key={String(label)} className="min-w-0 rounded-lg border p-2">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="break-words font-medium">{value ?? '—'}</dd>
          </div>
        ))}
      </dl>
      {link && (
        <a
          href={link}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 text-sm text-primary underline"
        >
          <ExternalLink size={15} /> Abrir link do fornecedor
        </a>
      )}
      <section>
        <h3 className="mb-2 flex items-center gap-2 font-semibold">
          <History size={16} /> Linha do tempo
        </h3>
        {(o.status_history ?? []).length ? (
          <ol className="space-y-2 border-l border-border pl-4">
            {(o.status_history ?? []).map((h, i) => (
              <li key={`${h.at}-${i}`} className="text-sm">
                <b>{orderLabels[h.status] ?? h.status}</b>
                <div className="text-xs text-muted-foreground">
                  {dateLabel(h.at)}
                  {h.by_name ? ` · ${h.by_name}` : ''}
                </div>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-sm text-muted-foreground">Nenhuma alteração registrada.</p>
        )}
      </section>
    </div>
  );
}
export default function CounterOrdersGrid({ orders, onStatus, onDelete, onNew, userId }: Props) {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [supplier, setSupplier] = useState('');
  const [requester, setRequester] = useState('');
  const [advanced, setAdvanced] = useState(false);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [receiptId, setReceiptId] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [compact, setCompact] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const prefKey = `jf:counter-orders:density:${userId ?? 'default'}`;
  useEffect(() => {
    try {
      setCompact(localStorage.getItem(prefKey) === 'compact');
    } catch {
      setCompact(false);
    }
  }, [prefKey]);
  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 60000);
    return () => window.clearInterval(t);
  }, []);
  const filtered = useMemo(
    () => filterOrders(orders, search, status, supplier, requester, now),
    [orders, search, status, supplier, requester, now]
  );
  const detail = orders.find((o) => o.id === detailId);
  const receipt = orders.find((o) => o.id === receiptId);
  const stats = [
    ['all', 'Em aberto', orders.length],
    ['pending', 'Pendentes', orders.filter((o) => o.status === 'pending').length],
    ['ordered', 'Pedidos', orders.filter((o) => o.status === 'ordered').length],
    ['received', 'Recebidas', orders.filter((o) => o.status === 'received').length],
    ['late', 'Atrasadas', orders.filter((o) => isOrderLate(o, now)).length],
  ] as const;
  const reset = () => {
    setSearch('');
    setStatus('all');
    setSupplier('');
    setRequester('');
  };
  const changeDensity = () => {
    const next = !compact;
    setCompact(next);
    try {
      localStorage.setItem(prefKey, next ? 'compact' : 'detail');
    } catch {
      /* private mode */
    }
  };
  const change = async (id: string, value: string) => {
    if (busy) return;
    setBusy(id);
    try {
      await onStatus(id, value);
    } finally {
      setBusy(null);
    }
  };
  const chooseStatus = (o: CounterOrderView, value: string) => {
    if (value === o.status) return;
    if (value === 'received') {
      setReceiptId(o.id);
      return;
    }
    void change(o.id, value);
  };
  const exportCsv = () => {
    const blob = new Blob([ordersCsv(filtered)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'encomendas-balcao.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <section className="jf-co-section space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
            Fila operacional
          </p>
          <h2 className="text-lg font-semibold">Encomendas em aberto ({orders.length})</h2>
        </div>
        <Button onClick={onNew} className="gap-2">
          <Plus size={16} /> Nova encomenda
        </Button>
      </div>
      <div className="jf-co-stats" aria-label="Filtrar por status">
        {stats.map(([key, label, count]) => (
          <button
            type="button"
            key={key}
            aria-pressed={status === key}
            className="jf-co-stat"
            data-active={status === key}
            onClick={() => setStatus(key)}
          >
            <span>{label}</span>
            <b>{count}</b>
          </button>
        ))}
      </div>
      <div className="jf-co-toolbar">
        <div className="relative min-w-[170px] flex-1">
          <Search
            size={16}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            aria-label="Buscar encomendas"
            placeholder="Buscar item, código, fornecedor, cliente..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => setAdvanced(!advanced)}
          aria-expanded={advanced}
          className="gap-1"
        >
          <SlidersHorizontal size={15} /> Filtros
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={changeDensity}
          className="gap-1"
          aria-pressed={compact}
        >
          {compact ? <List size={15} /> : <LayoutGrid size={15} />}{' '}
          {compact ? 'Compacto' : 'Detalhado'}
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={exportCsv}
          disabled={!filtered.length}
          className="gap-1"
        >
          <Download size={15} /> CSV
        </Button>
      </div>
      {advanced && (
        <div className="flex flex-wrap gap-2 rounded-xl border p-3">
          <label className="flex flex-1 flex-col gap-1 text-xs">
            Fornecedor
            <select
              className="jf-co-select"
              value={supplier}
              onChange={(e) => setSupplier(e.target.value)}
            >
              <option value="">Todos</option>
              {choices(orders, 'supplier').map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-1 flex-col gap-1 text-xs">
            Solicitante
            <select
              className="jf-co-select"
              value={requester}
              onChange={(e) => setRequester(e.target.value)}
            >
              <option value="">Todos</option>
              {choices(orders, 'created_by_name').map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>
          {filtered.length} de {orders.length} · Mais recentes primeiro
        </span>
        {(search || status !== 'all' || supplier || requester) && (
          <Button size="sm" variant="ghost" onClick={reset} className="gap-1">
            <X size={14} /> Limpar filtros
          </Button>
        )}
      </div>
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
          {orders.length
            ? 'Nenhuma encomenda corresponde aos filtros.'
            : 'Nenhuma encomenda em aberto.'}
        </div>
      ) : (
        <div className="jf-co-grid" data-compact={compact}>
          {filtered.map((o) => {
            const late = isOrderLate(o, now);
            const received = o.status === 'received';
            const link = safeOrderLink(o.link);
            const tone = received
              ? 'mint'
              : late
                ? 'coral'
                : o.status === 'ordered'
                  ? 'aqua'
                  : 'blush';
            const allowed = received
              ? ['received', 'completed', 'canceled']
              : ['pending', 'ordered', 'received', 'completed', 'canceled'];
            return (
              <article key={o.id} className="jf-co-card" data-tone={tone} data-late={late}>
                <header className="jf-co-head">
                  <div className="jf-co-icon">
                    <Package size={18} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 title={o.item_name}>{o.item_name}</h3>
                    <p>{[o.code, o.brand].filter(Boolean).join(' · ') || 'Sem código/marca'}</p>
                  </div>
                  <span className="jf-co-status" data-status={o.status}>
                    {orderLabels[o.status] ?? o.status}
                  </span>
                </header>
                <div className="jf-co-body">
                  {info(<Truck size={14} />, 'Fornecedor', o.supplier || '—')}
                  {info(<Package size={14} />, 'Qtd.', o.quantity)}
                  {info(<Car size={14} />, 'Aplicação', o.application || '—')}
                  {info(<UserRound size={14} />, 'Solicitante', o.created_by_name || '—')}
                  {info(<CalendarDays size={14} />, 'Solicitado', dateLabel(o.created_at))}
                  {info(<Clock size={14} />, 'Previsão', arrivalText(o))}
                  {!compact && (
                    <>
                      {info(<Tag size={14} />, 'Compra', money(o.purchase_value))}
                      {info(<Tag size={14} />, 'Venda', money(o.sold_value))}
                      {info(<Clock size={14} />, 'Prazo', o.deadline || '—')}
                    </>
                  )}
                  {late && (
                    <span className="jf-co-late">
                      <AlertTriangle size={14} /> Prazo vencido
                    </span>
                  )}
                </div>
                <div className="jf-co-links">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setDetailId(o.id)}
                    className="h-7 gap-1 px-1 text-xs"
                  >
                    <History size={13} /> Detalhes
                  </Button>
                  {link && (
                    <a
                      href={link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs underline"
                    >
                      <ExternalLink size={13} /> Link
                    </a>
                  )}
                </div>
                <footer className="jf-co-actions">
                  <select
                    aria-label={`Status de ${o.item_name}`}
                    className="jf-co-select"
                    value={o.status}
                    disabled={!!busy}
                    onChange={(e) => chooseStatus(o, e.target.value)}
                  >
                    {!allowed.includes(o.status) && (
                      <option value={o.status}>{orderLabels[o.status] ?? o.status}</option>
                    )}
                    {allowed.map((v) => (
                      <option value={v} key={v}>
                        {orderLabels[v]}
                      </option>
                    ))}
                  </select>
                  <Button
                    variant="outline"
                    size="sm"
                    className="gap-1"
                    disabled={!!busy || received || !['pending', 'ordered'].includes(o.status)}
                    onClick={() => setReceiptId(o.id)}
                  >
                    <Check size={14} />
                    {received ? 'Recebido' : 'Receber'}
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 shrink-0"
                    aria-label={`Excluir ${o.item_name}`}
                    disabled={!!busy}
                    onClick={() => onDelete(o.id)}
                  >
                    <Trash2 size={15} />
                  </Button>
                </footer>
              </article>
            );
          })}
        </div>
      )}
      <Dialog
        open={!!detail}
        onOpenChange={(v) => {
          if (!v) setDetailId(null);
        }}
      >
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{detail?.item_name}</DialogTitle>
            <DialogDescription>Dados da encomenda e histórico de status.</DialogDescription>
          </DialogHeader>
          {detail && <OrderDetails order={detail} />}
        </DialogContent>
      </Dialog>
      <ConfirmActionDialog
        open={!!receipt}
        onOpenChange={(v) => {
          if (!v && !busy) setReceiptId(null);
        }}
        title="Confirmar recebimento"
        description={`Confirma que ${receipt?.item_name ?? 'a encomenda'} chegou fisicamente? O solicitante será avisado.`}
        confirmLabel="Confirmar entrega"
        loading={!!busy}
        onConfirm={async () => {
          if (!receipt || busy) return;
          await change(receipt.id, 'received');
          setReceiptId(null);
        }}
      />
    </section>
  );
}

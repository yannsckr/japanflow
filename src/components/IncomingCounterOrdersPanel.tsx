import { useEffect, useRef, useState, useMemo } from 'react';
import {
  filterIncomingOrders,
  incomingRequesters,
  type IncomingSort,
} from '@/lib/incomingOrderFilters';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import {
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Check,
  PackageCheck,
  PackageOpen,
  Search,
  Truck,
  UserRound,
} from 'lucide-react';
import { toast } from 'sonner';
import { useApp } from '@/contexts/AppContext';
import { db } from '@/lib/firebase';
import { isJulio } from '@/lib/taskAudience';
import { confirmCounterOrderReceipt } from '@/lib/counterOrderReceipt';
import { arrivalLabel } from '@/lib/counterOrderDeadline';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import ConfirmActionDialog from '@/components/ConfirmActionDialog';
import './counter-order-glass.css';

type IncomingOrder = {
  id: string;
  item_name: string;
  code?: string;
  brand?: string;
  application?: string;
  quantity?: number;
  supplier?: string;
  deadline?: string;
  created_by_name?: string;
  created_by_id?: string;
  status: 'pending' | 'ordered';
  created_at: string;
  ordered_at: string | null;
};
const iso = (value: unknown): string => {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object' && 'toDate' in value && typeof value.toDate === 'function')
    return value.toDate().toISOString();
  return '';
};
const formatDate = (value: string) => {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toLocaleString('pt-BR') : 'Não informado';
};
export default function IncomingCounterOrdersPanel() {
  const { currentUser, authenticatedUser } = useApp();
  const eligible = isJulio(authenticatedUser) && currentUser?.id === authenticatedUser?.id;
  const [orders, setOrders] = useState<IncomingOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<IncomingSort>('newest');
  const [requester, setRequester] = useState('');
  const strip = useRef<HTMLDivElement>(null);
  const requesters = useMemo(() => incomingRequesters(orders), [orders]);
  const filtered = useMemo(
    () => filterIncomingOrders(orders, search, requester, sort),
    [orders, search, requester, sort]
  );
  useEffect(() => {
    strip.current?.scrollTo({ left: 0 });
  }, [search, requester, sort]);
  const scrollCards = (direction: number) => {
    const el = strip.current;
    if (el)
      el.scrollBy({
        left: direction * Math.max(194, el.clientWidth * 0.8),
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
      });
  };
  const [target, setTarget] = useState<IncomingOrder | null>(null);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  useEffect(() => {
    setOrders([]);
    setLoading(true);
    setFailed(false);
    if (!eligible) return;
    return onSnapshot(
      query(collection(db, 'counter_orders'), where('status', 'in', ['pending', 'ordered'])),
      (snapshot) => {
        const rows = snapshot.docs.map((item) => {
          const data = item.data();
          return {
            ...data,
            id: item.id,
            created_at: iso(data.created_at),
            ordered_at: iso(data.ordered_at) || null,
          } as IncomingOrder;
        });
        rows.sort(
          (a, b) =>
            (Date.parse(b.created_at) || 0) - (Date.parse(a.created_at) || 0) ||
            a.id.localeCompare(b.id)
        );
        setOrders(rows);
        setLoading(false);
        setFailed(false);
      },
      (error) => {
        console.error('Fila de recebimento:', error);
        setFailed(true);
        setLoading(false);
      }
    );
  }, [eligible, authenticatedUser?.id]);
  const confirm = async () => {
    if (!target || !eligible || lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      const result = await confirmCounterOrderReceipt(target.id);
      toast.success(
        result.alreadyReceived
          ? 'Encomenda já recebida.'
          : 'Entrega confirmada. Solicitante notificado.'
      );
      setTarget(null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível confirmar a entrega.');
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  if (!eligible) return null;
  return (
    <section className="min-w-0 space-y-3" aria-label="Encomendas a chegar">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <PackageCheck className="h-5 w-5 text-primary" />
          <span className="text-sm font-semibold">{orders.length} aguardando recebimento</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Ordenar encomendas"
            className="jf-incoming-select"
            value={sort}
            onChange={(e) => setSort(e.target.value === 'oldest' ? 'oldest' : 'newest')}
          >
            <option value="newest">Mais recentes</option>
            <option value="oldest">Mais antigas</option>
          </select>
          <select
            aria-label="Filtrar solicitante"
            className="jf-incoming-select"
            value={requester}
            onChange={(e) => setRequester(e.target.value)}
          >
            <option value="">Todos os solicitantes</option>
            {requester && !requesters.some(([key]) => key === requester) && (
              <option value={requester}>Solicitante sem encomendas</option>
            )}
            {requesters.map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
          <div className="relative w-full sm:w-52">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
            <Input
              className="pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Buscar encomenda"
              placeholder="Buscar encomenda..."
            />
          </div>
        </div>
      </div>
      {loading ? (
        <div aria-live="polite" className="text-sm text-muted-foreground">
          Carregando encomendas…
        </div>
      ) : failed ? (
        <p role="alert" className="text-sm text-destructive">
          Não foi possível carregar as encomendas.
        </p>
      ) : !filtered.length ? (
        <div className="rounded-xl border border-dashed p-5 text-center text-sm text-muted-foreground">
          <PackageOpen className="mx-auto mb-2 h-6 w-6" />
          {search || requester ? 'Nenhum resultado.' : 'Nenhuma encomenda aguardando recebimento.'}
        </div>
      ) : (
        <div className="min-w-0">
          <div className="mb-1 flex items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>
              {filtered.length} de {orders.length} · Deslize para navegar
            </span>
            <div className="flex gap-1">
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                aria-label="Encomendas anteriores"
                onClick={() => scrollCards(-1)}
              >
                <ChevronLeft size={16} />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                aria-label="Mais encomendas"
                onClick={() => scrollCards(1)}
              >
                <ChevronRight size={16} />
              </Button>
            </div>
          </div>
          <div
            ref={strip}
            className="jf-incoming-grid"
            tabIndex={0}
            aria-label="Fila horizontal de encomendas"
          >
            {filtered.map((order) => (
              <article
                key={order.id}
                className="jf-order-glass"
                data-tone={order.status === 'pending' ? 'coral' : 'mint'}
              >
                <header className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="break-words text-sm font-semibold">{order.item_name}</h3>
                    <p className="text-xs opacity-75">
                      {[order.code, order.brand].filter(Boolean).join(' · ') || 'Sem código'}
                    </p>
                  </div>
                  <span className="jf-order-status">
                    {order.status === 'pending' ? 'Pendente' : 'Pedido'}
                  </span>
                </header>
                <div className="space-y-1.5 text-xs">
                  <div className="flex gap-2">
                    <Truck className="h-4 w-4 shrink-0" />
                    <span className="sr-only">Fornecedor</span>
                    <span>{order.supplier || 'Não informado'}</span>
                  </div>
                  <div>
                    Quantidade: <strong>{order.quantity ?? 1}</strong>
                    {order.application ? ` · ${order.application}` : ''}
                  </div>
                  <div className="flex gap-2">
                    <CalendarClock className="h-4 w-4 shrink-0" />
                    <span className="sr-only">Previsão de chegada</span>
                    <span>
                      {order.ordered_at
                        ? arrivalLabel(order.ordered_at, order.deadline) ||
                          order.deadline ||
                          'Sem previsão'
                        : 'Aguardando pedido'}
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <UserRound className="h-4 w-4 shrink-0" />
                    <span className="sr-only">Solicitante</span>
                    <span>{order.created_by_name || 'Não identificado'}</span>
                  </div>
                  <div className="opacity-75">Solicitado em: {formatDate(order.created_at)}</div>
                </div>
                <Button
                  className="mt-auto h-8 w-full gap-1 px-1 text-xs"
                  size="sm"
                  disabled={busy}
                  onClick={() => setTarget(order)}
                >
                  <Check className="h-4 w-4" />
                  Confirmar entrega
                </Button>
              </article>
            ))}
          </div>
        </div>
      )}
      <ConfirmActionDialog
        open={!!target}
        onOpenChange={(open) => {
          if (!open && !busy) setTarget(null);
        }}
        title="Confirmar recebimento"
        description={`Confirme somente após receber fisicamente ${target?.item_name || 'a encomenda'}. O solicitante será avisado.`}
        confirmLabel="Confirmar entrega"
        loading={busy}
        onConfirm={confirm}
      />
    </section>
  );
}

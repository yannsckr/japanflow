import { useEffect, useRef, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import {
  CalendarClock,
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
  const filtered = orders.filter((order) =>
    [
      order.item_name,
      order.code,
      order.brand,
      order.supplier,
      order.created_by_name,
      order.application,
    ].some((part) =>
      String(part || '')
        .toLocaleLowerCase('pt-BR')
        .includes(search.trim().toLocaleLowerCase('pt-BR'))
    )
  );
  return (
    <section className="min-w-0 space-y-3" aria-label="Encomendas a chegar">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <PackageCheck className="h-5 w-5 text-primary" />
          <span className="text-sm font-semibold">{orders.length} aguardando recebimento</span>
        </div>
        <div className="relative w-full max-w-xs">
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
          {search ? 'Nenhum resultado.' : 'Nenhuma encomenda aguardando recebimento.'}
        </div>
      ) : (
        <div className="jf-incoming-grid">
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
                className="mt-auto w-full gap-2"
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

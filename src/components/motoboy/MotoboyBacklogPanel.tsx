import { useEffect, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';
import app, { db } from '@/lib/firebase';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';
import { useApp } from '@/contexts/AppContext';
import { canSeeOperationalUser } from '@/lib/operationalUserVisibility';

type Entry = {
  id: string;
  original_user_id: string;
  original_day: string | null;
  original_status: string;
  closed_day: string;
  client_name: string;
  description: string;
  location: string;
  backlog_status: string;
  rescheduled_day?: string;
  rescheduled_user_id?: string;
};
const call = httpsCallable(getFunctions(app, 'southamerica-east1'), 'motoboyBacklogManage');
const today = () =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
export default function MotoboyBacklogPanel({
  motoboys,
}: {
  motoboys: Array<{ id: string; name: string }>;
}) {
  const { authenticatedUser } = useApp();
  const [entries, setEntries] = useState<Entry[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [confirmed, setConfirmed] = useState(false);
  const [view, setView] = useState('waiting');
  const [person, setPerson] = useState('');
  const [origin, setOrigin] = useState('');
  const [status, setStatus] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [target, setTarget] = useState('');
  const [day, setDay] = useState('');
  const [time, setTime] = useState('08:00');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setLoading(true);
    setConfirmed(false);
    setEntries([]);
    setSelected([]);
    setError('');
    return onSnapshot(
      query(collection(db, 'motoboy_ride_backlog'), where('backlog_status', '==', view)),
      { includeMetadataChanges: true },
      (snap) => {
        setEntries(snap.docs.map((d) => ({ ...d.data(), id: d.id }) as Entry));
        setConfirmed(!snap.metadata.fromCache && !snap.metadata.hasPendingWrites);
        setLoading(false);
        setError('');
      },
      () => {
        setConfirmed(false);
        setLoading(false);
        setError('Não foi possível consultar as pendências.');
      }
    );
  }, [view]);
  const allowedEntries = entries.filter(
    (e) =>
      canSeeOperationalUser(authenticatedUser?.id, e.original_user_id) &&
      canSeeOperationalUser(authenticatedUser?.id, e.rescheduled_user_id)
  );
  const visible = allowedEntries
    .filter(
      (e) =>
        (!person || e.original_user_id === person) &&
        (!origin || e.original_day === origin) &&
        (!status || e.original_status === status)
    )
    .sort(
      (a, b) =>
        (a.original_day || '').localeCompare(b.original_day || '') || a.id.localeCompare(b.id)
    );
  const ids = selected.filter((id) => visible.some((e) => e.id === id));
  const name = (id: string) => motoboys.find((m) => m.id === id)?.name || 'Motoboy inativo';
  const submit = async () => {
    if (
      !confirmed ||
      busy ||
      !ids.length ||
      ids.length > 20 ||
      !motoboys.some((m) => m.id === target) ||
      day <= today() ||
      !time ||
      view !== 'waiting'
    )
      return;
    if (
      !window.confirm(
        'Realocar ' +
          ids.length +
          ' corrida(s) para ' +
          name(target) +
          ' em ' +
          day +
          ' às ' +
          time +
          '?'
      )
    )
      return;
    setBusy(true);
    try {
      await call({ entryIds: ids, targetId: target, day, time });
      setSelected([]);
      toast.success('Corridas realocadas.');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Falha ao realocar.');
    } finally {
      setBusy(false);
    }
  };
  const selectClass = 'h-10 rounded-md border border-input bg-background px-3 text-sm';
  return (
    <section className="jf-mb-card space-y-4 p-4">
      <h3 className="text-lg font-semibold">Corridas Pendentes</h3>
      <p className="text-sm text-muted-foreground">
        Entregas não concluídas no encerramento de jornadas. Histórico preservado por data e
        motoboy.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          variant={view === 'waiting' ? 'default' : 'outline'}
          disabled={busy}
          onClick={() => setView('waiting')}
        >
          Aguardando realocação
        </Button>
        <Button
          variant={view === 'rescheduled' ? 'default' : 'outline'}
          disabled={busy}
          onClick={() => setView('rescheduled')}
        >
          Histórico de realocações
        </Button>
      </div>
      <div className="grid gap-2 sm:grid-cols-3">
        <label className="grid gap-1 text-xs">
          Motoboy de origem
          <select
            className={selectClass}
            value={person}
            onChange={(e) => {
              setPerson(e.target.value);
              setSelected([]);
            }}
          >
            <option value="">Todos</option>
            {[...new Set(allowedEntries.map((e) => e.original_user_id))].map((id) => (
              <option key={id} value={id}>
                {name(id)}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-xs">
          Data original
          <Input
            type="date"
            value={origin}
            onChange={(e) => {
              setOrigin(e.target.value);
              setSelected([]);
            }}
          />
        </label>
        <label className="grid gap-1 text-xs">
          Estado original
          <select
            className={selectClass}
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setSelected([]);
            }}
          >
            <option value="">Todos</option>
            <option value="pending">Não iniciada</option>
            <option value="accepted">Aceita</option>
            <option value="pending_approval">Designação legada</option>
          </select>
        </label>
      </div>
      {loading && <p role="status">Carregando...</p>}
      {error && <p role="alert">{error}</p>}
      {!loading && !confirmed && !error && <p role="status">Aguardando confirmação do servidor.</p>}
      <p className="text-xs text-muted-foreground">{visible.length} corrida(s)</p>
      <div className="space-y-2">
        {visible.map((e) => (
          <div key={e.id} className="flex items-start gap-3 rounded-lg border p-3 text-sm">
            {view === 'waiting' && (
              <input
                type="checkbox"
                aria-label={'Selecionar ' + (e.client_name || e.id)}
                checked={ids.includes(e.id)}
                disabled={busy || !confirmed || (!ids.includes(e.id) && ids.length >= 20)}
                onChange={(v) =>
                  setSelected((old) =>
                    v.target.checked ? [...old, e.id] : old.filter((id) => id !== e.id)
                  )
                }
              />
            )}
            <div className="min-w-0">
              <p className="font-medium">{e.client_name || e.description || e.id}</p>
              <p className="text-muted-foreground">{e.location}</p>
              <p>
                {name(e.original_user_id)} · {e.original_day || 'Data desconhecida'} ·{' '}
                {e.original_status === 'accepted' ? 'Aceita' : 'Não iniciada'}
              </p>
              <p className="text-xs">Encaminhada em {e.closed_day}</p>
              {e.rescheduled_user_id && (
                <p>
                  Realocada: {name(e.rescheduled_user_id)} · {e.rescheduled_day}
                </p>
              )}
            </div>
          </div>
        ))}
      </div>
      {view === 'waiting' && (
        <div className="space-y-3 border-t pt-4">
          <h4 className="font-medium">Realocar {ids.length} corrida(s)</h4>
          <div className="grid gap-2 sm:grid-cols-3">
            <label className="grid gap-1 text-xs">
              Novo motoboy
              <select
                className={selectClass}
                value={target}
                onChange={(e) => setTarget(e.target.value)}
              >
                <option value="">Selecione</option>
                {motoboys.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-1 text-xs">
              Nova data
              <Input
                type="date"
                min={today()}
                value={day}
                onChange={(e) => setDay(e.target.value)}
              />
            </label>
            <label className="grid gap-1 text-xs">
              Horário
              <Input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
            </label>
          </div>
          <Button
            disabled={busy || !confirmed || !ids.length || !target || day <= today() || !time}
            onClick={() => void submit()}
          >
            {busy ? 'Realocando...' : 'Confirmar realocação'}
          </Button>
          <p className="text-xs text-muted-foreground">
            Até 20 corridas por operação. Selecione uma data posterior a hoje.
          </p>
        </div>
      )}
    </section>
  );
}

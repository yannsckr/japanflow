import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import {
  collection,
  doc,
  onSnapshot,
  query,
  where,
  runTransaction,
  serverTimestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Megaphone, PackageOpen } from 'lucide-react';
import { toast } from 'sonner';
type State = { shelves: string[]; canManage: boolean; userId: string; ready: boolean };
const Context = createContext<State>({ shelves: [], canManage: false, userId: '', ready: false });
export function ShelfAnnouncementsProvider({
  children,
  canManage,
  userId,
}: {
  children: ReactNode;
  canManage: boolean;
  userId: string;
}) {
  const [shelves, setShelves] = useState<string[]>([]);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setReady(false);
    setShelves([]);
    if (!userId) return;
    return onSnapshot(
      query(collection(db, 'shelf_announcements'), where('active', '==', true)),
      (snap) => {
        setShelves(snap.docs.map((d) => d.id).sort());
        setReady(true);
      },
      (error) => {
        setReady(false);
        setShelves([]);
        console.error('Avisos de prateleira:', error);
      }
    );
  }, [userId]);
  return (
    <Context.Provider value={{ shelves, canManage, userId, ready }}>{children}</Context.Provider>
  );
}
export function ShelfAnnouncementControl() {
  const { shelves, canManage, userId, ready } = useContext(Context);
  const [open, setOpen] = useState(false);
  const [shelf, setShelf] = useState('');
  const [busy, setBusy] = useState(false);
  const code = shelf.trim().toUpperCase();
  async function change(id: string, active: boolean) {
    if (!canManage || !ready || busy || !/^[A-Z0-9-]{1,24}$/.test(id)) return;
    setBusy(true);
    try {
      await runTransaction(db, async (tx) => {
        const ref = doc(db, 'shelf_announcements', id);
        const old = await tx.get(ref);
        if (old.exists() && old.data().active === active) return;
        if (!old.exists()) {
          if (!active) return;
          tx.set(ref, {
            shelf: id,
            active: true,
            created_by: userId,
            started_at: serverTimestamp(),
            ended_at: null,
          });
        } else
          tx.update(
            ref,
            active
              ? { active: true, started_at: serverTimestamp(), ended_at: null }
              : { active: false, ended_at: serverTimestamp() }
          );
      });
      if (active) setShelf('');
      toast.success(active ? 'Aviso ativado' : 'Aviso encerrado');
    } catch (e) {
      console.error(e);
      toast.error('Não foi possível salvar o aviso. Tente novamente.');
    } finally {
      setBusy(false);
    }
  }
  if (!canManage) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 text-xs font-medium hover:bg-muted sm:text-sm"
        aria-label="Gerenciar prateleiras em anúncio"
      >
        <PackageOpen className="h-4 w-4" />
        <span className="hidden sm:inline">Anúncios</span>
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Prateleiras em anúncio</DialogTitle>
            <DialogDescription>Central de controle · Ryan</DialogDescription>
          </DialogHeader>
          {!ready && (
            <p className="text-sm text-muted-foreground">
              Avisos indisponíveis. Verifique a conexão e as permissões.
            </p>
          )}
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void change(code, true);
            }}
          >
            <Input
              aria-label="Prateleira"
              placeholder="Ex.: F2A"
              maxLength={24}
              value={shelf}
              onChange={(e) => setShelf(e.target.value)}
            />
            <Button
              disabled={!ready || busy || !/^[A-Z0-9-]{1,24}$/.test(code) || shelves.includes(code)}
            >
              Ativar
            </Button>
          </form>
          <div className="max-h-[50vh] space-y-2 overflow-y-auto">
            {shelves.length === 0 && ready && (
              <p className="text-sm text-muted-foreground">Nenhum aviso ativo.</p>
            )}
            {shelves.map((id) => (
              <div
                key={id}
                className="flex items-center justify-between gap-2 rounded-lg border p-3"
              >
                <span className="font-medium">Prateleira {id}</span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={busy || !ready}
                  onClick={() => void change(id, false)}
                >
                  Encerrar
                </Button>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
export function ShelfAnnouncementBanner() {
  const { shelves } = useContext(Context);
  const [open, setOpen] = useState(false);
  if (!shelves.length) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex min-w-0 max-w-full items-center gap-2 rounded-md border border-red-500/50 bg-red-500/20 px-3 py-1 text-red-700 dark:text-red-300 motion-safe:animate-pulse"
        aria-label="Prateleiras em uso para anúncios"
      >
        <Megaphone className="h-4 w-4 shrink-0 md:h-5 md:w-5" />
        <span className="truncate text-sm font-bold md:text-base">
          {shelves.length === 1
            ? 'Prateleira ' + shelves[0] + ' está sendo usada para anúncios'
            : shelves.length + ' prateleiras em uso para anúncios'}
        </span>
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Prateleiras em anúncio</DialogTitle>
            <DialogDescription>Responsável: Ryan</DialogDescription>
          </DialogHeader>
          <div className="flex flex-wrap gap-2">
            {shelves.map((id) => (
              <span key={id} className="rounded-md border px-2 py-1 font-medium">
                {id}
              </span>
            ))}
          </div>
          <p className="text-sm">
            Estou retirando itens destas prateleiras para anunciar no site. Caso precise de algum
            produto dessas prateleiras, procure na minha mesa.
          </p>
        </DialogContent>
      </Dialog>
    </>
  );
}

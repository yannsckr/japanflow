import { useEffect, useRef, useState } from 'react';
import { collection, doc, onSnapshot, query, updateDoc, where } from 'firebase/firestore';
import { PackageCheck } from 'lucide-react';
import { toast } from 'sonner';
import { useApp } from '@/contexts/AppContext';
import { db } from '@/lib/firebase';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

type Receipt = {
  id: string;
  title: string;
  message: string;
  created_at?: { toMillis?: () => number };
};
export default function CounterOrderReceiptPopup() {
  const { authenticatedUser, currentUser } = useApp();
  const userId = authenticatedUser?.id === currentUser?.id ? authenticatedUser?.id : undefined;
  const [state, setState] = useState<{ owner?: string; items: Receipt[] }>({ items: [] });
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  useEffect(() => {
    setState({ owner: userId, items: [] });
    if (!userId) return;
    return onSnapshot(
      query(
        collection(db, 'system_notifications'),
        where('recipient_user_id', '==', userId),
        where('type', '==', 'counter_order_received'),
        where('popup_acknowledged', '==', false)
      ),
      (snapshot) => {
        const items = snapshot.docs.map((item) => ({ ...item.data(), id: item.id }) as Receipt);
        items.sort(
          (a, b) =>
            (a.created_at?.toMillis?.() || 0) - (b.created_at?.toMillis?.() || 0) ||
            a.id.localeCompare(b.id)
        );
        setState({ owner: userId, items });
      },
      (error) => console.error('Avisos de recebimento:', error)
    );
  }, [userId]);
  const receipt = userId && state.owner === userId ? state.items[0] : undefined;
  const acknowledge = async () => {
    if (!receipt || lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      // A confirmação do popup não limpa a notificação no menu do ERP.
      await updateDoc(doc(db, 'system_notifications', receipt.id), { popup_acknowledged: true });
    } catch {
      toast.error('Não foi possível confirmar a leitura.');
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  if (!receipt) return null;
  return (
    <Dialog open onOpenChange={() => {}}>
      <DialogContent
        className="max-w-md [&>button]:hidden"
        onEscapeKeyDown={(e) => e.preventDefault()}
        onInteractOutside={(e) => e.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <PackageCheck className="h-6 w-6 text-primary" />
            {receipt.title}
          </DialogTitle>
          <DialogDescription>Recebimento de mercadorias · JapanFlow</DialogDescription>
        </DialogHeader>
        <p className="rounded-xl border bg-muted/30 p-4 text-sm leading-relaxed">
          {receipt.message}
        </p>
        <DialogFooter>
          <Button className="w-full" disabled={busy} onClick={() => void acknowledge()}>
            {busy ? 'Confirmando…' : 'Entendido'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

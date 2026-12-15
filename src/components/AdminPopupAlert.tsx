import ExpandedImageLink from '@/components/ExpandedImageLink';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { popupAckId, selectUnreadPopups } from '@/lib/adminPopupAudience';

import { useApp } from '@/contexts/AppContext';
import { db } from '@/lib/firebase';

import {
  collection,
  doc,
  getDocFromServer,
  setDoc,
  serverTimestamp,
  onSnapshot,
  query,
  type Timestamp,
  where,
} from 'firebase/firestore';

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

import { Button } from '@/components/ui/button';
import { Download, FileIcon, Megaphone } from 'lucide-react';

interface PopupAttachment {
  url: string;
  name: string;
  type: string;
}

interface AdminPopupRow {
  id: string;
  title: string;
  content: string;
  created_by: string;
  target_mode: 'all' | 'sector' | 'users';
  target_sectors: string[];
  target_users: string[];
  attachments?: PopupAttachment[];
  created_at: string;
}

interface AdminPopupFirestore {
  title: string;
  content: string;
  created_by: string;
  target_mode: 'all' | 'sector' | 'users';
  target_sectors?: string[];
  target_users?: string[];
  attachments?: PopupAttachment[];
  created_at?: Timestamp;
}

/**
 * Compatibilidade com pop-ups antigos que foram salvos contendo HTML.
 * Não renderizamos HTML diretamente: convertemos para texto seguro.
 */
const normalizePopupContent = (value: string) => {
  if (!value) return '';

  const hasHtml = /<\/?[a-z][\s\S]*>/i.test(value);
  if (!hasHtml) return value;

  const withBreaks = value
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>\s*<p[^>]*>/gi, '\n\n')
    .replace(/<\/?p[^>]*>/gi, '');

  const parsed = new DOMParser().parseFromString(withBreaks, 'text/html');

  return parsed.body.textContent?.trim() || '';
};

export default function AdminPopupAlert({ allOnly = false }: { allOnly?: boolean }) {
  const { authenticatedUser } = useApp();
  // A confirmacao pertence sempre a identidade autenticada, nunca ao perfil visualizado.
  const userId = authenticatedUser?.active !== false ? authenticatedUser?.id : undefined;
  const sectorsKey = JSON.stringify(authenticatedUser?.sectors || []);
  const owner = userId ? JSON.stringify([userId, sectorsKey, allOnly]) : '';
  const [state, setState] = useState<{ owner: string; items: AdminPopupRow[] }>({
    owner: '',
    items: [],
  });
  const [pending, setPending] = useState<string | null>(null);
  const lock = useRef<string | null>(null);

  useEffect(() => {
    if (!userId || !owner) return;
    const sectors = [...new Set(JSON.parse(sectorsKey) as string[])];
    const base = collection(db, 'admin_popups');
    const queries = [query(base, where('target_mode', '==', 'all'))];
    if (!allOnly) {
      for (const sector of sectors) {
        queries.push(
          query(
            base,
            where('target_mode', '==', 'sector'),
            where('target_sectors', 'array-contains', sector)
          )
        );
      }
      queries.push(
        query(
          base,
          where('target_mode', '==', 'users'),
          where('target_users', 'array-contains', userId)
        )
      );
    }
    let disposed = false;
    let failed = false;
    setState({ owner, items: [] });
    const sources = new Map<number, AdminPopupRow[]>();
    let acked: Set<string> | undefined;
    const publish = () => {
      if (disposed || failed || sources.size !== queries.length || !acked) return;
      const merged = new Map<string, AdminPopupRow>();
      for (const items of sources.values()) for (const item of items) merged.set(item.id, item);
      setState({
        owner,
        items: selectUnreadPopups([...merged.values()], acked, userId, sectors, allOnly),
      });
    };
    const fail = (error: unknown) => {
      if (!disposed) {
        failed = true;
        console.warn('[JapanFlow] comunicados administrativos:', error);
        setState({ owner, items: [] });
      }
    };
    const subscriptions = queries.map((popupQuery, index) =>
      onSnapshot(
        popupQuery,
        { includeMetadataChanges: true },
        (snapshot) => {
          if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) return;
          sources.set(
            index,
            snapshot.docs.map((item) => {
              const data = item.data() as AdminPopupFirestore;
              return {
                id: item.id,
                title: data.title,
                content: data.content,
                created_by: data.created_by,
                target_mode: data.target_mode,
                target_sectors: data.target_sectors || [],
                target_users: data.target_users || [],
                attachments: data.attachments || [],
                created_at: data.created_at?.toDate ? data.created_at.toDate().toISOString() : '',
              };
            })
          );
          publish();
        },
        fail
      )
    );
    const unsubscribeAcks = onSnapshot(
      query(collection(db, 'admin_popup_acks'), where('user_id', '==', userId)),
      { includeMetadataChanges: true },
      (snapshot) => {
        if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) return;
        acked = new Set(
          snapshot.docs.map((item) => String(item.data().popup_id || '')).filter(Boolean)
        );
        publish();
      },
      fail
    );
    return () => {
      disposed = true;
      for (const unsubscribe of subscriptions) unsubscribe();
      unsubscribeAcks();
    };
  }, [owner, userId, sectorsKey, allOnly]);

  const queue = owner && state.owner === owner ? state.items : [];
  const current = queue[0] || null;
  const handleClose = async () => {
    if (!current || !userId || lock.current) return;
    const key = popupAckId(userId, current.id);
    lock.current = key;
    setPending(key);
    try {
      const ref = doc(db, 'admin_popup_acks', key);
      try {
        const now = serverTimestamp();
        await setDoc(ref, {
          popup_id: current.id,
          user_id: userId,
          created_at: now,
          acknowledged_at: now,
        });
      } catch (error) {
        // Se outro dispositivo confirmou primeiro, a regra bloqueia a segunda escrita.
        // Somente aceite sucesso se o servidor confirmar o mesmo registro.
        const existing = await getDocFromServer(ref);
        if (
          !existing.exists() ||
          existing.data().user_id !== userId ||
          existing.data().popup_id !== current.id
        )
          throw error;
      }
      setState((prev) =>
        prev.owner === owner
          ? { ...prev, items: prev.items.filter((item) => item.id !== current.id) }
          : prev
      );
    } catch (error) {
      console.warn('[JapanFlow] confirmar leitura:', error);
      toast.error('Não foi possível confirmar a leitura. Verifique a conexão e tente novamente.');
    } finally {
      lock.current = null;
      setPending(null);
    }
  };

  if (!current || !userId) return null;
  const busy = pending !== null;

  return (
    <Dialog
      open={!!current}
      onOpenChange={() => {
        // Bloqueado: precisa confirmar a leitura.
      }}
    >
      <DialogContent
        className={
          allOnly
            ? 'z-[2101] max-w-md gap-3 border-primary/30 p-4 [&>button]:hidden'
            : 'max-w-2xl border-2 border-primary/40 [&>button]:hidden'
        }
        overlayClassName={allOnly ? 'z-[2100] bg-black/50 backdrop-blur-sm' : undefined}
        onPointerDownOutside={(event) => event.preventDefault()}
        onEscapeKeyDown={(event) => event.preventDefault()}
        onInteractOutside={(event) => event.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <Megaphone className="h-4 w-4 animate-pulse text-primary" />
            <span>📣 Mensagem da Administração</span>
          </DialogTitle>

          <DialogDescription className="text-xs">
            {queue.length > 1 && (
              <span className="text-muted-foreground">(+{queue.length - 1} aguardando)</span>
            )}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="jf-glass-block jf-block max-h-[50dvh] overflow-y-auto rounded-xl border border-border bg-card p-4">
            <h4 className="mb-2 text-base font-semibold">{current.title}</h4>

            <p className="whitespace-pre-line break-words text-sm leading-relaxed text-foreground/90">
              {normalizePopupContent(current.content)}
            </p>

            {Array.isArray(current.attachments) && current.attachments.length > 0 && (
              <div className="mt-3 space-y-2">
                {current.attachments.map((attachment, index) =>
                  attachment.type?.startsWith('image/') ? (
                    <ExpandedImageLink
                      filename={attachment.name}
                      key={`${attachment.url}-${index}`}
                      href={attachment.url}
                      target="_blank"
                      rel="noreferrer"
                      className="block"
                    >
                      <img
                        src={attachment.url}
                        alt={attachment.name}
                        className="max-h-80 max-w-full w-auto rounded-lg border border-border"
                      />
                    </ExpandedImageLink>
                  ) : (
                    <a
                      key={`${attachment.url}-${index}`}
                      href={attachment.url}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center gap-2 rounded-lg border border-border bg-muted/40 p-2 transition-colors hover:bg-muted"
                    >
                      <FileIcon className="h-4 w-4 text-primary" />
                      <span className="flex-1 truncate text-xs">{attachment.name}</span>
                      <Download className="h-3 w-3 text-muted-foreground" />
                    </a>
                  )
                )}
              </div>
            )}

            <p className="mt-3 text-[10px] text-muted-foreground">
              {current.created_at
                ? new Date(current.created_at).toLocaleString('pt-BR')
                : 'Data não informada'}
            </p>
          </div>

          <p className="text-center text-[11px] text-muted-foreground">
            Para confirmar que você leu este aviso, curta com 👍
          </p>
        </div>

        <DialogFooter>
          <Button onClick={() => void handleClose()} disabled={busy} className="w-full gap-2">
            <span className="text-lg">👍</span>
            {busy ? 'Confirmando…' : 'Curtir e Fechar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

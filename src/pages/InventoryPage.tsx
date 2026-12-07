import { useEffect, useRef, useState } from 'react';
import { useApp } from '@/contexts/AppContext';
import { db } from '@/lib/firebase';
import { collection, onSnapshot, orderBy, query } from 'firebase/firestore';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { toast } from 'sonner';
import ConfirmActionDialog from '@/components/ConfirmActionDialog';
import { Plus, Play, FileText, CheckCircle2, Trash2, X, Camera, Loader2 } from 'lucide-react';
import { Sector } from '@/types';
import { parseInventoryLabelApi } from '@/lib/api';
import { compressImage } from '@/lib/compressImage';
import {
  startInventory,
  saveInventoryLocation,
  finalizeInventory,
  cancelInventory,
  prepareLocation,
  type InventoryItem,
  type InventoryLocation,
} from '@/lib/inventoryOperations';

const MOISES_ID = 'emp-10';

interface Inventory {
  id: string;
  shelf_code: string;
  status: 'in_progress' | 'completed';
  started_by_id: string;
  started_by_name: string;
  locations: InventoryLocation[];
  started_at: string;
  finished_at: string | null;
}

const emptyItem = (): InventoryItem => ({ code: '', type: '', quantity: '' });

const InventoryPage = ({ online = true }: { online?: boolean }) => {
  const { currentUser } = useApp();
  const [shelfCode, setShelfCode] = useState('');
  const [inventories, setInventories] = useState<Inventory[]>([]);
  const [activeInventory, setActiveInventory] = useState<Inventory | null>(null);
  const [reportsOpen, setReportsOpen] = useState(false);
  const [detailInv, setDetailInv] = useState<Inventory | null>(null);

  // Active-session local editing state
  const [locationCode, setLocationCode] = useState('');
  const [items, setItems] = useState<InventoryItem[]>(() => Array.from({ length: 5 }, emptyItem));
  const [scanningIdx, setScanningIdx] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const operationLock = useRef(false);
  const scanLock = useRef(false);
  const blocked = saving || scanningIdx !== null || !online;
  const [confirmAction, setConfirmAction] = useState<{
    title: string;
    description: string;
    confirmLabel?: string;
    destructive?: boolean;
    action: () => void | Promise<void>;
  } | null>(null);

  const fileToBase64 = (file: File): Promise<{ base64: string; mimeType: string }> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = reader.result as string;
        const base64 = result.split(',')[1] ?? '';
        resolve({ base64, mimeType: file.type || 'image/jpeg' });
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });

  const handleScan = async (idx: number, file: File | null) => {
    if (!file || !online || operationLock.current || scanLock.current) return;
    scanLock.current = true;
    setScanningIdx(idx);
    try {
      const startedAt = performance.now();
      const originalMode =
        new URLSearchParams(window.location.search).get('labelScan') === 'original';

      const optimizedFile = originalMode
        ? file
        : await compressImage(file, {
            maxDimension: 1600,
            quality: 0.8,
            mime: 'image/jpeg',
          });

      const { base64, mimeType } = await fileToBase64(optimizedFile);
      const preparedAt = performance.now();
      const data = await parseInventoryLabelApi({
        imageBase64: base64,
        mimeType,
      });
      const finishedAt = performance.now();
      const elapsed = (finishedAt - startedAt) / 1000;

      console.info('[Inventory Scan]', {
        mode: originalMode ? 'original' : 'optimized',
        originalKB: Math.round(file.size / 1024),
        sentKB: Math.round(optimizedFile.size / 1024),
        preparationMs: Math.round(preparedAt - startedAt),
        apiMs: Math.round(finishedAt - preparedAt),
        totalMs: Math.round(finishedAt - startedAt),
      });

      const type = (data?.type || '').toString();
      const code = (data?.code || '').toString();
      if (!type && !code) {
        toast.error('Não foi possível ler a etiqueta. Tente novamente.');
      } else {
        setItems((prev) =>
          prev.map((it, i) =>
            i === idx ? { ...it, type: type || it.type, code: code || it.code } : it
          )
        );
        toast.success(`Etiqueta lida em ${elapsed.toFixed(1)} s`);
      }
    } catch (e: any) {
      toast.error('Erro ao ler etiqueta: ' + (e?.message ?? 'desconhecido'));
    } finally {
      scanLock.current = false;
      setScanningIdx(null);
    }
  };

  const isAdmin = currentUser?.role === 'admin';
  const isMoises = currentUser?.id === MOISES_ID;
  const isEstoque = currentUser?.sectors?.includes('estoque' as Sector);
  const canReports = isAdmin || isMoises;

  useEffect(() => {
    if (!isAdmin && !isEstoque && !isMoises) return;
    const inventoriesQuery = query(collection(db, 'inventories'), orderBy('started_at', 'desc'));

    const unsubscribe = onSnapshot(
      inventoriesQuery,
      (snapshot) => {
        setInventories(
          snapshot.docs.map((inventoryDoc) => {
            const data = inventoryDoc.data();
            return {
              id: inventoryDoc.id,
              shelf_code: data.shelf_code || '',
              status: data.status || 'in_progress',
              started_by_id: data.started_by_id || '',
              started_by_name: data.started_by_name || '',
              locations: Array.isArray(data.locations) ? data.locations : [],
              started_at: data.started_at?.toDate
                ? data.started_at.toDate().toISOString()
                : data.started_at || '',
              finished_at: data.finished_at?.toDate
                ? data.finished_at.toDate().toISOString()
                : data.finished_at || null,
              popup_id: data.popup_id || null,
              task_id: data.task_id || null,
            } as any;
          })
        );
      },
      (error) => console.error('Erro ao carregar inventários:', error)
    );

    return () => unsubscribe();
  }, [isAdmin, isEstoque, isMoises]);

  const resetFields = () => {
    setLocationCode('');
    setItems(Array.from({ length: 5 }, emptyItem));
  };

  const operate = async (action: () => Promise<void>) => {
    if (operationLock.current || scanLock.current || !online) return;
    operationLock.current = true;
    setSaving(true);
    try {
      await action();
    } catch (error) {
      console.error('Erro na operação de inventário:', error);
      toast.error(error instanceof Error ? error.message : 'Não foi possível concluir a operação.');
    } finally {
      operationLock.current = false;
      setSaving(false);
    }
  };

  const handleStart = () =>
    operate(async () => {
      if (!shelfCode.trim() || !currentUser) return;
      const shelf = shelfCode.trim().toUpperCase();
      const created = await startInventory(db, currentUser, shelf);
      setActiveInventory({
        ...created,
        shelf_code: shelf,
        status: 'in_progress',
        started_by_id: currentUser.id,
        started_by_name: currentUser.name,
        locations: [],
        finished_at: null,
      });
      setShelfCode('');
      resetFields();
      toast.success('Inventário iniciado e equipe notificada');
    });

  const addItemFields = () => {
    setItems((prev) => [...prev, ...Array.from({ length: 3 }, emptyItem)]);
  };

  const updateItem = (idx: number, field: keyof InventoryItem, value: string) => {
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, [field]: value } : it)));
  };

  const handleAddAnotherLocation = () =>
    operate(async () => {
      if (!activeInventory || !currentUser) return;
      const location = prepareLocation(locationCode, items);
      const locations = await saveInventoryLocation(db, currentUser, activeInventory.id, location);
      setActiveInventory({ ...activeInventory, locations });
      resetFields();
      toast.success('Localização adicionada. Continue com a próxima.');
    });

  const handleFinalize = () =>
    operate(async () => {
      if (!activeInventory || !currentUser) return;
      const hasPending = locationCode.trim() || items.some((i) => i.code || i.type || i.quantity);
      const pending = hasPending ? prepareLocation(locationCode, items) : null;
      const outcome = await finalizeInventory(db, currentUser, activeInventory.id, pending);
      if (outcome === 'already-completed') {
        toast.warning(
          'Este inventário já foi concluído. Os campos pendentes não foram gravados. Confira a sessão antes de sair.'
        );
        return;
      }
      setActiveInventory(null);
      resetFields();
      toast.success('Inventário finalizado e tarefa enviada a Moisés');
    });

  const handleCancel = () =>
    operate(async () => {
      if (!activeInventory || !currentUser) return;
      await cancelInventory(db, currentUser, activeInventory.id);
      setActiveInventory(null);
      resetFields();
      setConfirmAction(null);
      toast.success('Inventário cancelado');
    });

  const inProgress = inventories.filter((i) => i.status === 'in_progress');
  const completed = inventories.filter((i) => i.status === 'completed');

  if (!isAdmin && !isEstoque && !isMoises) {
    return (
      <div className="jf-surface p-6 text-center text-sm text-muted-foreground">
        Você não tem acesso a esta área.
      </div>
    );
  }

  return (
    <div className="w-full min-w-0 space-y-5 md:space-y-6">
      <section className="jf-surface overflow-hidden p-4 md:p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">
              Controle de estoque
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-foreground md:text-3xl">
              Inventário
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground">
              Registre prateleiras, localizações e itens com apoio de leitura por câmera.
            </p>
          </div>

          {canReports && (
            <Button variant="outline" onClick={() => setReportsOpen(true)}>
              <FileText className="h-4 w-4" />
              Relatórios
            </Button>
          )}
        </div>
      </section>

      {!activeInventory && (
        <>
          <Card className="space-y-4 p-4 md:p-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                Nova contagem
              </p>
              <h2 className="mt-1 text-base font-semibold text-foreground">
                Iniciar novo inventário
              </h2>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="min-w-0 flex-1">
                <Label>Código da prateleira</Label>
                <Input
                  disabled={saving}
                  placeholder="Ex: F7E"
                  value={shelfCode}
                  onChange={(e) => setShelfCode(e.target.value)}
                />
              </div>
              <Button onClick={handleStart} disabled={blocked || !shelfCode.trim()}>
                <Play className="h-4 w-4" />
                Iniciar
              </Button>
            </div>
          </Card>

          {inProgress.length > 0 && (
            <Card className="space-y-3 p-4 md:p-5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-warning">
                    Sessões ativas
                  </p>
                  <h2 className="mt-1 text-base font-semibold">Em andamento</h2>
                </div>
                <span className="rounded-lg bg-warning/10 px-2 py-1 text-xs font-semibold text-warning">
                  {inProgress.length}
                </span>
              </div>
              {inProgress.map((inv) => (
                <div
                  key={inv.id}
                  className="jf-interactive flex flex-col gap-3 rounded-2xl border border-border/70 bg-muted/10 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <div className="font-medium">Prateleira {inv.shelf_code}</div>
                    <div className="text-xs text-muted-foreground">
                      Iniciado por {inv.started_by_name} —{' '}
                      {new Date(inv.started_at).toLocaleString('pt-BR')}
                    </div>
                  </div>
                  {(inv.started_by_id === currentUser?.id || isAdmin) && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={blocked}
                      onClick={() => setActiveInventory(inv)}
                    >
                      Continuar
                    </Button>
                  )}
                </div>
              ))}
            </Card>
          )}
        </>
      )}

      {activeInventory && (
        <Card className="space-y-5 p-4 md:p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="text-xs text-muted-foreground">Prateleira em inventário</div>
              <div className="mt-1 text-2xl font-semibold tracking-tight">
                {activeInventory.shelf_code}
              </div>
            </div>
            <Button
              variant="ghost"
              size="sm"
              disabled={blocked}
              onClick={() =>
                setConfirmAction({
                  title: 'Cancelar inventário',
                  description:
                    'Os dados informados neste inventário serão descartados definitivamente.',
                  confirmLabel: 'Cancelar inventário',
                  destructive: true,
                  action: handleCancel,
                })
              }
            >
              <X className="h-4 w-4" /> Cancelar
            </Button>
          </div>

          <Button
            variant="outline"
            size="sm"
            disabled={saving || scanningIdx !== null}
            onClick={() => {
              const hasPending =
                locationCode.trim() ||
                items.some((item) => item.code || item.type || item.quantity);
              if (
                hasPending &&
                !window.confirm('Voltar às sessões? Os campos ainda não salvos serão descartados.')
              )
                return;
              setActiveInventory(null);
              resetFields();
            }}
          >
            Voltar às sessões (sem cancelar)
          </Button>

          {activeInventory.locations.length > 0 && (
            <div className="space-y-2 rounded-2xl border border-border/70 bg-muted/20 p-3 text-sm">
              <div className="font-medium">Localizações já salvas:</div>
              {activeInventory.locations.map((loc, idx) => (
                <div key={idx} className="text-xs">
                  <strong>{loc.location_code}</strong> — {loc.items.length} item(ns)
                </div>
              ))}
            </div>
          )}

          <div>
            <Label>Código de localização</Label>
            <Input
              disabled={saving}
              placeholder="Ex: F7E-1/A"
              value={locationCode}
              onChange={(e) => setLocationCode(e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <Label>Itens</Label>
            {items.map((it, idx) => (
              <div
                key={idx}
                className="grid grid-cols-12 items-center gap-2 rounded-xl border border-border/60 bg-muted/10 p-2"
              >
                <label
                  className="jf-interactive col-span-2 flex h-11 cursor-pointer items-center justify-center rounded-xl border border-input bg-card hover:bg-muted sm:col-span-1"
                  title="Ler etiqueta com a câmera"
                >
                  {scanningIdx === idx ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Camera className="h-4 w-4" />
                  )}
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="hidden"
                    disabled={blocked}
                    onChange={(e) => {
                      const f = e.target.files?.[0] ?? null;
                      e.currentTarget.value = '';
                      handleScan(idx, f);
                    }}
                  />
                </label>
                <Input
                  className="col-span-10 sm:col-span-4"
                  disabled={saving || scanningIdx !== null}
                  placeholder="Código"
                  value={it.code}
                  onChange={(e) => updateItem(idx, 'code', e.target.value)}
                />
                <Input
                  className="col-span-6 sm:col-span-3"
                  disabled={saving || scanningIdx !== null}
                  placeholder="Tipo do item"
                  value={it.type}
                  onChange={(e) => updateItem(idx, 'type', e.target.value)}
                />
                <Input
                  className="col-span-4 sm:col-span-3"
                  disabled={saving || scanningIdx !== null}
                  placeholder="Qtd"
                  type="number"
                  value={it.quantity}
                  onChange={(e) => updateItem(idx, 'quantity', e.target.value)}
                />
                <Button
                  className="col-span-2 sm:col-span-1"
                  variant="ghost"
                  size="icon"
                  disabled={saving || scanningIdx !== null}
                  onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                  title="Remover"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ))}
            <Button
              variant="outline"
              size="sm"
              disabled={saving || scanningIdx !== null}
              onClick={addItemFields}
            >
              <Plus className="h-4 w-4" /> Novo item
            </Button>
          </div>

          {saving && (
            <p role="status" className="text-sm text-muted-foreground">
              Salvando no servidor...
            </p>
          )}
          <div className="flex flex-col gap-2 border-t border-border/70 pt-4 sm:flex-row sm:flex-wrap">
            <Button variant="outline" disabled={blocked} onClick={handleAddAnotherLocation}>
              Salvar localização e adicionar outra
            </Button>
            <Button disabled={blocked} onClick={handleFinalize}>
              <CheckCircle2 className="h-4 w-4" />
              Finalizar inventário
            </Button>
          </div>
        </Card>
      )}

      <Dialog open={reportsOpen} onOpenChange={setReportsOpen}>
        <DialogContent className="max-h-[85vh] max-w-3xl overflow-y-auto rounded-2xl">
          <DialogHeader>
            <DialogTitle>Relatórios de Inventário</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            {completed.length === 0 && (
              <div className="text-sm text-muted-foreground">Nenhum relatório ainda.</div>
            )}
            {completed.map((inv) => {
              const totalItems = inv.locations.reduce((s, l) => s + l.items.length, 0);
              return (
                <Card
                  key={inv.id}
                  className="jf-interactive cursor-pointer p-3.5 hover:bg-muted/25"
                  onClick={() => setDetailInv(inv)}
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="font-semibold">Prateleira {inv.shelf_code}</div>
                      <div className="text-xs text-muted-foreground">
                        Realizado por {inv.started_by_name} —{' '}
                        {inv.finished_at ? new Date(inv.finished_at).toLocaleString('pt-BR') : '-'}
                      </div>
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {inv.locations.length} loc. • {totalItems} item(ns)
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!detailInv} onOpenChange={(o) => !o && setDetailInv(null)}>
        <DialogContent className="max-h-[85vh] max-w-3xl overflow-y-auto rounded-2xl">
          <DialogHeader>
            <DialogTitle>{detailInv ? `Prateleira ${detailInv.shelf_code}` : ''}</DialogTitle>
          </DialogHeader>
          {detailInv && (
            <div>
              <div className="text-xs text-muted-foreground mb-3">
                Realizado por {detailInv.started_by_name} —{' '}
                {detailInv.finished_at
                  ? new Date(detailInv.finished_at).toLocaleString('pt-BR')
                  : '-'}
              </div>
              {detailInv.locations.map((loc, idx) => (
                <div key={idx} className="mt-3 border-t border-border/70 pt-3">
                  <div className="font-medium text-sm">Localização: {loc.location_code}</div>
                  <ul className="mt-1 list-disc space-y-1 pl-5 text-xs text-muted-foreground">
                    {loc.items.map((it, i) => (
                      <li key={i}>
                        Código <strong>{it.code}</strong> — {it.type} — Qtd:{' '}
                        <strong>{it.quantity}</strong>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <ConfirmActionDialog
        open={!!confirmAction}
        onOpenChange={(open) => !open && !saving && setConfirmAction(null)}
        title={confirmAction?.title || 'Confirmar ação'}
        description={confirmAction?.description || ''}
        confirmLabel={confirmAction?.confirmLabel}
        destructive={confirmAction?.destructive}
        loading={saving}
        onConfirm={async () => {
          if (!confirmAction) return;
          await confirmAction.action();
        }}
      />
    </div>
  );
};

export default InventoryPage;

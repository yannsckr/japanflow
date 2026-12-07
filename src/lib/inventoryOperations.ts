import {
  collection,
  doc,
  getDocFromServer,
  runTransaction,
  Timestamp,
  type Firestore,
} from 'firebase/firestore';

const MOISES_ID = 'emp-10';
export type InventoryItem = { code: string; type: string; quantity: string };
export type InventoryLocation = { location_code: string; items: InventoryItem[] };
type Actor = { id: string; name: string; role: string };

function requireOnline() {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error('Sem conexão. Reconecte-se antes de gravar o inventário.');
  }
}

export function prepareLocation(code: string, items: InventoryItem[]): InventoryLocation {
  if (!code.trim()) throw new Error('Informe o código de localização');
  const cleanItems = items
    .map((item) => ({
      code: item.code.trim(),
      type: item.type.trim(),
      quantity: item.quantity.trim(),
    }))
    .filter((item) => item.code || item.type || item.quantity);
  if (!cleanItems.length) throw new Error('Adicione ao menos um item');
  return { location_code: code.trim().toUpperCase(), items: cleanItems };
}

function requireActive(data: Record<string, unknown> | undefined, actor: Actor) {
  if (!data || data.status !== 'in_progress') {
    throw new Error('Inventário não está mais em andamento. Atualize a sessão.');
  }
  if (actor.role !== 'admin' && data.started_by_id !== actor.id) {
    throw new Error('Você não pode alterar o inventário de outro funcionário.');
  }
}

function locationsOf(data: Record<string, unknown>): InventoryLocation[] {
  return Array.isArray(data.locations) ? (data.locations as InventoryLocation[]) : [];
}

export async function startInventory(db: Firestore, actor: Actor, shelf: string) {
  requireOnline();
  const inventoryRef = doc(collection(db, 'inventories'));
  const popupRef = doc(collection(db, 'admin_popups'));
  const now = Timestamp.now();
  await runTransaction(db, async (tx) => {
    tx.set(inventoryRef, {
      shelf_code: shelf,
      status: 'in_progress',
      started_by_id: actor.id,
      started_by_name: actor.name,
      locations: [],
      started_at: now,
      finished_at: null,
      popup_id: popupRef.id,
      updated_at: now,
    });
    tx.set(popupRef, {
      title: `📦 Inventário em andamento - Prateleira ${shelf}`,
      content: `A prateleira ${shelf} está em processo de inventário.\n\nSe precisar de algum item dela, entre em contato com o Estoque antes de retirar.\n\nIniciado por ${actor.name}.`,
      created_by: actor.id,
      target_mode: 'all',
      target_sectors: [],
      target_users: [],
      attachments: [],
      created_at: now,
    });
  });
  return { id: inventoryRef.id, popup_id: popupRef.id, started_at: now.toDate().toISOString() };
}

export async function saveInventoryLocation(
  db: Firestore,
  actor: Actor,
  id: string,
  location: InventoryLocation
) {
  requireOnline();
  const ref = doc(db, 'inventories', id);
  return runTransaction(db, async (tx) => {
    const snapshot = await tx.get(ref);
    const data = snapshot.data();
    requireActive(data, actor);
    const locations = [...locationsOf(data!), location];
    tx.update(ref, { locations, updated_at: Timestamp.now() });
    return locations;
  });
}

export async function finalizeInventory(
  db: Firestore,
  actor: Actor,
  id: string,
  pending: InventoryLocation | null
) {
  requireOnline();
  const ref = doc(db, 'inventories', id);
  const task = doc(collection(db, 'tasks'));
  const notification = doc(collection(db, 'notifications'));
  try {
    return await runTransaction(db, async (tx) => {
      const snapshot = await tx.get(ref);
      const data = snapshot.data();
      // A segunda tentativa após uma confirmação bem-sucedida não cria nova tarefa.
      if (
        data?.status === 'completed' &&
        (actor.role === 'admin' || data.started_by_id === actor.id)
      ) {
        return 'already-completed' as const;
      }
      requireActive(data, actor);
      const locations = [...locationsOf(data!), ...(pending ? [pending] : [])];
      if (!locations.length)
        throw new Error('Adicione ao menos uma localização antes de finalizar');
      const shelf = String(data!.shelf_code || '');
      const sections = locations
        .map(
          (loc) =>
            `Localização: ${loc.location_code}\n${loc.items.map((it) => `  • Código ${it.code} — ${it.type} — Qtd: ${it.quantity}`).join('\n')}`
        )
        .join('\n\n');
      const report = `Relatório de Inventário — Prateleira ${shelf}\nRealizado por: ${String(data!.started_by_name || '')}\n\n${sections}`;
      const now = Timestamp.now();
      tx.set(task, {
        board_visible: true,
        title: `📋 Baixa de Inventário - Prateleira ${shelf}`,
        description: `Realizar a baixa no sistema referente ao inventário da prateleira ${shelf}.\n\n${report}`,
        status: 'todo',
        priority: 'medium',
        assignee_id: MOISES_ID,
        created_by: actor.id,
        deadline: '',
        sector: 'estoque',
        status_history: [{ status: 'todo', enteredAt: now.toDate().toISOString() }],
        created_at: now,
        updated_at: now,
      });
      tx.update(ref, {
        locations,
        status: 'completed',
        finished_at: now,
        task_id: task.id,
        updated_at: now,
      });
      tx.set(notification, {
        user_id: MOISES_ID,
        message: `Nova baixa de inventário disponível — Prateleira ${shelf}`,
        type: 'task_created',
        read: false,
        created_at: now,
      });
      if (typeof data!.popup_id === 'string' && data!.popup_id)
        tx.delete(doc(db, 'admin_popups', data!.popup_id));
      return 'completed' as const;
    });
  } catch (error) {
    // Uma finalização concorrente pode tornar a escrita antiga inválida pelas regras
    // antes de o SDK repetir a transação. Nunca converte uma negativa genérica em sucesso.
    const code = error && typeof error === 'object' && 'code' in error ? String(error.code) : '';
    if (code === 'permission-denied' || code === 'aborted' || code === 'failed-precondition') {
      try {
        const snapshot = await getDocFromServer(ref);
        const data = snapshot.data();
        if (
          data?.status === 'completed' &&
          (actor.role === 'admin' || data.started_by_id === actor.id)
        ) {
          return 'already-completed' as const;
        }
      } catch {
        // Sem confirmação do servidor, preservar o erro original e os campos do usuário.
      }
    }
    throw error;
  }
}

export async function cancelInventory(db: Firestore, actor: Actor, id: string) {
  requireOnline();
  const ref = doc(db, 'inventories', id);
  await runTransaction(db, async (tx) => {
    const snapshot = await tx.get(ref);
    const data = snapshot.data();
    requireActive(data, actor);
    if (typeof data!.popup_id === 'string' && data!.popup_id)
      tx.delete(doc(db, 'admin_popups', data!.popup_id));
    tx.delete(ref);
  });
}

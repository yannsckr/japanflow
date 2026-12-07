// Espelha as permissões atuais de InventoryPage, sem ampliar privilégios.
export const INVENTORY_REPORT_USER_ID = 'emp-10';

export function canUseInventory(
  user: { id: string; role?: unknown; active?: unknown; sectors?: unknown } | null | undefined
): boolean {
  return Boolean(
    user &&
      user.active !== false &&
      (user.role === 'admin' ||
        user.id === INVENTORY_REPORT_USER_ID ||
        (Array.isArray(user.sectors) && (user.sectors.includes('estoque') || user.sectors.includes('ti'))))
  );
}

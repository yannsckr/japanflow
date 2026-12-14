export type PopupAudience = {
  id: string;
  target_mode: string;
  target_sectors?: string[];
  target_users?: string[];
  created_at: string;
};

export function selectUnreadPopups<T extends PopupAudience>(
  popups: T[],
  acked: ReadonlySet<string>,
  userId: string,
  sectors: readonly string[],
  allOnly = false
): T[] {
  if (!userId) return [];
  return popups
    .filter((popup) => {
      if (acked.has(popup.id)) return false;
      if (popup.target_mode === 'all') return true;
      if (allOnly) return false;
      if (popup.target_mode === 'sector')
        return (popup.target_sectors || []).some((sector) => sectors.includes(sector));
      if (popup.target_mode === 'users') return (popup.target_users || []).includes(userId);
      return false;
    })
    .sort(
      (a, b) =>
        (Date.parse(a.created_at) || 0) - (Date.parse(b.created_at) || 0) ||
        a.id.localeCompare(b.id)
    );
}

export const popupAckId = (userId: string, popupId: string) =>
  `${encodeURIComponent(userId)}:${encodeURIComponent(popupId)}`;

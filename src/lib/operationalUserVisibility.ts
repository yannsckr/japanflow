export const RYAN_ID = 'emp-1786105180740';
export const MOTOTESTE_ID = 'emp-1794837590732';

/** Operational visibility, not a Firestore read authorization boundary. */
export function canSeeOperationalUser(
  viewer: string | null | undefined,
  target: string | null | undefined
): boolean {
  return target !== MOTOTESTE_ID || viewer === RYAN_ID || viewer === MOTOTESTE_ID;
}

export function canUsePrivateChat(
  viewer: string | null | undefined,
  target: string | null | undefined
): boolean {
  if (!viewer || !target || viewer === target) return false;
  if (viewer === MOTOTESTE_ID) return target === RYAN_ID;
  return canSeeOperationalUser(viewer, target);
}

export function boardPathForRole(role: string | undefined): '/admin' | '/board' {
  return role === 'admin' ? '/admin' : '/board';
}

type ShortcutKey = Pick<
  KeyboardEvent,
  | 'key'
  | 'repeat'
  | 'isComposing'
  | 'altKey'
  | 'ctrlKey'
  | 'metaKey'
  | 'shiftKey'
  | 'defaultPrevented'
>;
export function isPlainEscape(event: ShortcutKey): boolean {
  return (
    event.key === 'Escape' &&
    !event.repeat &&
    !event.isComposing &&
    !event.altKey &&
    !event.ctrlKey &&
    !event.metaKey &&
    !event.shiftKey &&
    !event.defaultPrevented
  );
}

export const ESCAPE_OVERLAY_SELECTOR =
  '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"][data-state="open"], [role="combobox"][aria-expanded="true"]';
export function hasOpenEscapeOverlay(doc: Document): boolean {
  return (
    Boolean(doc.fullscreenElement) ||
    Array.from(doc.querySelectorAll(ESCAPE_OVERLAY_SELECTOR)).some(
      (node) =>
        node.getClientRects().length > 0 &&
        !node.closest('[hidden], [inert], [aria-hidden="true"], [data-state="closed"]')
    )
  );
}

// Ordem de prioridade do Esc: camada modal, camada local, conversa, quadro.
export function escapeNavigationAction(state: {
  overlay: boolean;
  layer: boolean;
  conversation: boolean;
  onBoard: boolean;
  busy: boolean;
}): 'native' | 'layer' | 'blocked' | 'conversation' | 'board' | 'none' {
  if (state.overlay) return 'native';
  if (state.layer) return 'layer';
  if (state.onBoard && !state.conversation) return 'none';
  if (state.busy) return 'blocked';
  if (state.conversation) return 'conversation';
  return 'board';
}

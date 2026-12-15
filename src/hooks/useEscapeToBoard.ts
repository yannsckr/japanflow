import { useEffect, useLayoutEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import {
  boardPathForRole,
  isPlainEscape,
  hasOpenEscapeOverlay,
  escapeNavigationAction,
} from '@/lib/escapeNavigation';

const layers = new Map<symbol, () => void>();
const conversations = new Map<symbol, () => void>();
const blockers = new Map<symbol, string>();

function useRegisteredEscapeAction(
  registry: Map<symbol, () => void>,
  active: boolean,
  close: () => void
) {
  const latest = useRef(close);
  useLayoutEffect(() => {
    latest.current = close;
  }, [close]);
  useLayoutEffect(() => {
    if (!active) return;
    const key = Symbol();
    registry.set(key, () => latest.current());
    return () => {
      registry.delete(key);
    };
  }, [registry, active]);
}
export function useEscapeLayer(active: boolean, close: () => void) {
  useRegisteredEscapeAction(layers, active, close);
}
export function useEscapeConversation(active: boolean, close: () => void) {
  useRegisteredEscapeAction(conversations, active, close);
}
export function useEscapeBlocker(active: boolean, message: string) {
  useLayoutEffect(() => {
    if (!active) return;
    const key = Symbol();
    blockers.set(key, message);
    return () => {
      blockers.delete(key);
    };
  }, [active, message]);
}

function mayLeaveConversation(): boolean {
  const busy = blockers.values().next().value;
  if (busy) {
    toast.info(busy);
    return false;
  }
  const hasDraft = Array.from(
    document.querySelectorAll<HTMLTextAreaElement>('textarea.jf-chat-composer')
  ).some((field) => field.getClientRects().length > 0 && field.value.trim());
  return (
    !hasDraft ||
    window.confirm('Há uma mensagem não enviada. Fechar a conversa e descartar o texto?')
  );
}

export function useEscapeToBoard(role: string | undefined, pathname: string, enabled: boolean) {
  const navigate = useNavigate();
  const boardPath = boardPathForRole(role);
  const goToBoard = useCallback(() => {
    if (!enabled || pathname === boardPath || !mayLeaveConversation()) return;
    navigate(boardPath, { replace: true });
  }, [enabled, pathname, boardPath, navigate]);

  useEffect(() => {
    if (!enabled) return;
    const onEscape = (event: KeyboardEvent) => {
      if (!isPlainEscape(event)) return;
      const overlay = hasOpenEscapeOverlay(document) || event.target instanceof HTMLSelectElement;
      const topLayer = Array.from(layers.values()).pop();
      const conversation =
        pathname === '/chat' ? Array.from(conversations.values()).pop() : undefined;
      const action = escapeNavigationAction({
        overlay,
        layer: Boolean(topLayer),
        conversation: Boolean(conversation),
        onBoard: pathname === boardPath,
        busy: blockers.size > 0,
      });
      if (action === 'native' || action === 'none') return;
      event.preventDefault();
      event.stopPropagation();
      if (action === 'layer') {
        topLayer?.();
        return;
      }
      if (action === 'blocked') {
        const message = blockers.values().next().value;
        if (message) toast.info(message);
        return;
      }
      if (action === 'conversation') {
        if (mayLeaveConversation()) conversation?.();
        return;
      }
      goToBoard();
    };
    window.addEventListener('keydown', onEscape, true);
    return () => window.removeEventListener('keydown', onEscape, true);
  }, [enabled, pathname, boardPath, goToBoard]);
  return { boardPath, goToBoard };
}

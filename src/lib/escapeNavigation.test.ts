import { describe, expect, it } from 'vitest';
import { boardPathForRole, isPlainEscape, hasOpenEscapeOverlay } from './escapeNavigation';

const escape = {
  key: 'Escape',
  repeat: false,
  isComposing: false,
  altKey: false,
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
  defaultPrevented: false,
};
describe('atalho Esc', () => {
  it('respeita a rota do quadro por perfil', () => {
    expect(boardPathForRole('admin')).toBe('/admin');
    expect(boardPathForRole('employee')).toBe('/board');
  });
  it('aceita apenas Esc isolado', () => {
    expect(isPlainEscape(escape)).toBe(true);
    expect(isPlainEscape({ ...escape, key: 'Enter' })).toBe(false);
    for (const flag of [
      'repeat',
      'isComposing',
      'altKey',
      'ctrlKey',
      'metaKey',
      'shiftKey',
      'defaultPrevented',
    ] as const) {
      expect(isPlainEscape({ ...escape, [flag]: true })).toBe(false);
    }
  });
  it('protege fullscreen e janelas visiveis', () => {
    const doc = (nodes: unknown[], fullscreenElement: unknown = null) =>
      ({ fullscreenElement, querySelectorAll: () => nodes }) as unknown as Document;
    const visible = { getClientRects: () => [1], closest: () => null };
    const hidden = { getClientRects: () => [], closest: () => null };
    const closed = { getClientRects: () => [1], closest: () => ({}) };
    expect(hasOpenEscapeOverlay(doc([]))).toBe(false);
    expect(hasOpenEscapeOverlay(doc([visible]))).toBe(true);
    expect(hasOpenEscapeOverlay(doc([hidden, closed]))).toBe(false);
    expect(hasOpenEscapeOverlay(doc([], {}))).toBe(true);
  });
});

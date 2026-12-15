import { describe, expect, it } from 'vitest';
import { escapeNavigationAction } from './escapeNavigation';
const base = { overlay: false, layer: false, conversation: false, onBoard: false, busy: false };
describe('Esc em dois níveis', () => {
  it('fecha primeiro a conversa e depois retorna ao quadro', () => {
    expect(escapeNavigationAction({ ...base, conversation: true })).toBe('conversation');
    expect(escapeNavigationAction(base)).toBe('board');
    expect(escapeNavigationAction({ ...base, onBoard: true })).toBe('none');
  });
  it('preserva a prioridade dos modais e camadas locais', () => {
    expect(
      escapeNavigationAction({ ...base, conversation: true, overlay: true, layer: true })
    ).toBe('native');
    expect(escapeNavigationAction({ ...base, conversation: true, layer: true })).toBe('layer');
    expect(escapeNavigationAction({ ...base, onBoard: true, layer: true })).toBe('layer');
  });
  it('não abandona envio ou gravação em andamento', () => {
    expect(escapeNavigationAction({ ...base, busy: true, conversation: true })).toBe('blocked');
    expect(escapeNavigationAction({ ...base, busy: true })).toBe('blocked');
    expect(escapeNavigationAction({ ...base, busy: true, layer: true })).toBe('layer');
  });
});

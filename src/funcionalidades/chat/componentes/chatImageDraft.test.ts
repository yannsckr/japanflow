import { describe, expect, it } from 'vitest';
import { chatImageContent, clampImageZoom } from './chatImageDraft';
import { showChatCaption } from './chatCaption';
describe('imagem colada no chat', () => {
  it('mantem a legenda na mesma mensagem', () => {
    const content = chatImageContent('  Foto da peça\nModelo TR4  ');
    expect(content).toBe('Foto da peça\nModelo TR4');
    expect(showChatCaption(content, 'image', true, false)).toBe(true);
  });
  it('mantem o marcador legado quando nao existe legenda', () => {
    expect(showChatCaption(chatImageContent('  '), 'image', true, false)).toBe(false);
  });
  it('limita zoom sem valores invalidos', () => {
    expect([0, 1.5, 10, NaN].map(clampImageZoom)).toEqual([1, 1.5, 4, 1]);
  });
});

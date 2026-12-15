import { describe, expect, it } from 'vitest';
import { imageDownloadName } from './imageDownloadName';

describe('nome do download de imagem', () => {
  it('usa o nome original e a extensao real', () => {
    expect(imageDownloadName('attachments/chat/123', 'image/png', 'foto.png')).toBe('foto.png');
    expect(
      imageDownloadName('https://storage.example/o/attachments%2Ffoto.jpeg?token=x', 'image/jpeg')
    ).toBe('foto.jpeg');
    expect(imageDownloadName('https://example.com/a.jpg', 'image/webp')).toBe('a.webp');
  });
  it('trata blobs, data URLs e nomes sem extensao', () => {
    expect(imageDownloadName('blob:https://example.com/abc', 'image/png')).toBe('imagem.png');
    expect(imageDownloadName('data:image/gif;base64,AA', 'image/gif')).toBe('imagem.gif');
    expect(imageDownloadName('attachments/abc', 'image/jpeg', 'Peça')).toBe('Peça.jpg');
  });
  it('remove caracteres invalidos e nao inclui tokens', () => {
    expect(imageDownloadName('https://example.com/foto.png?token=secreto', 'image/png')).toBe(
      'foto.png'
    );
    expect(imageDownloadName('', 'image/png', '../foto:1')).toBe('_foto_1.png');
    expect(imageDownloadName('', 'image/png', 'CON.png')).toBe('_CON.png');
    expect(imageDownloadName('', 'image/png', 'a'.repeat(200) + '.png').endsWith('.png')).toBe(
      true
    );
  });
});

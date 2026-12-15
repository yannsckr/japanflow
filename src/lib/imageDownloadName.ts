const extensions: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
  'image/svg+xml': 'svg',
  'image/bmp': 'bmp',
  'image/tiff': 'tiff',
  'image/heic': 'heic',
  'image/heif': 'heif',
  'image/x-icon': 'ico',
  'image/vnd.microsoft.icon': 'ico',
};

export function imageDownloadName(source: string, mime: string, preferred?: string): string {
  let original = preferred?.trim() || '';
  if (!original && !/^(blob:|data:)/i.test(source)) {
    const raw = source.split(/[?#]/)[0];
    try {
      original = decodeURIComponent(raw).split('/').pop() || '';
    } catch {
      original = raw.split('/').pop() || '';
    }
  }
  const cleaned = Array.from(original, (char) =>
    char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127 ? '_' : char
  )
    .join('')
    .replace(/[\\/:*?"<>|]/g, '_')
    .replace(/^[.\s]+|[.\s]+$/g, '');
  const ext = extensions[mime.split(';')[0].trim().toLowerCase()];
  const existing = cleaned.match(/\.([a-z0-9]{2,5})$/i)?.[1].toLowerCase();
  const compatible =
    ext === existing ||
    (ext === 'jpg' && existing === 'jpeg') ||
    (ext === 'tiff' && existing === 'tif');
  const suffix = ext ? (compatible ? existing : ext) : existing;
  let base =
    (suffix && existing ? cleaned.replace(/\.[a-z0-9]{2,5}$/i, '') : cleaned)
      .slice(0, 130)
      .replace(/[.\s]+$/g, '') || 'imagem';
  if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(base)) base = '_' + base;
  return suffix ? base + '.' + suffix : base;
}

export const chatImageContent = (caption: string) => caption.trim() || '📷 Imagem';
export const clampImageZoom = (zoom: number) =>
  Number.isFinite(zoom) ? Math.max(1, Math.min(4, zoom)) : 1;

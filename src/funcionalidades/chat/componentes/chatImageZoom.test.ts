import { describe, expect, it } from 'vitest';
import { clampZoomPose, easeZoom, initialZoom, wheelZoomFactor, zoomAt } from './chatImageZoom';
const bounds = { width: 800, height: 600 };
describe('zoom suave de imagens do chat', () => {
  it('mantem o ponto sob o cursor ao ampliar', () => {
    expect(zoomAt(initialZoom(), 2, { x: 250, y: 100 }, bounds)).toEqual({
      scale: 2,
      x: -250,
      y: -100,
    });
  });
  it('limita escala e deslocamento e restaura em 100%', () => {
    const expanded = zoomAt(initialZoom(), 99, { x: 800, y: 600 }, bounds);
    expect(expanded).toEqual({ scale: 4, x: -2400, y: -1800 });
    expect(zoomAt(expanded, 0, { x: 400, y: 300 }, bounds)).toEqual(initialZoom());
    expect(clampZoomPose({ scale: 2, x: 100, y: -9999 }, bounds)).toEqual({
      scale: 2,
      x: 0,
      y: -600,
    });
  });
  it('suaviza cada passo sem ultrapassar o destino', () => {
    const goal = zoomAt(initialZoom(), 3, { x: 400, y: 300 }, bounds);
    let current = initialZoom();
    for (let i = 0; i < 120; i++) {
      const next = easeZoom(current, goal, 16.67);
      expect(next.scale).toBeGreaterThanOrEqual(current.scale);
      expect(next.scale).toBeLessThanOrEqual(goal.scale);
      current = next;
    }
    expect(current).toBe(goal);
  });
  it('normaliza roda e limita saltos', () => {
    expect(wheelZoomFactor(-1000, 0, 600)).toBeCloseTo(wheelZoomFactor(-80, 0, 600));
    expect(wheelZoomFactor(-3, 1, 600)).toBeCloseTo(wheelZoomFactor(-48, 0, 600));
    expect(wheelZoomFactor(80, 0, 600)).toBeLessThan(1);
    expect(wheelZoomFactor(0, 0, 600)).toBe(1);
  });
});

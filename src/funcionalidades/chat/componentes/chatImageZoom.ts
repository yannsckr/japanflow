import { clampImageZoom } from './chatImageDraft';

export type ZoomPoint = { x: number; y: number };
export type ZoomPose = ZoomPoint & { scale: number };
export type ZoomBounds = { width: number; height: number };
export const initialZoom = (): ZoomPose => ({ scale: 1, x: 0, y: 0 });

export function clampZoomPose(pose: ZoomPose, bounds: ZoomBounds): ZoomPose {
  const scale = clampImageZoom(pose.scale);
  if (scale === 1) return initialZoom();
  return {
    scale,
    x: Math.max(bounds.width * (1 - scale), Math.min(0, pose.x)),
    y: Math.max(bounds.height * (1 - scale), Math.min(0, pose.y)),
  };
}

export function zoomAt(pose: ZoomPose, value: number, point: ZoomPoint, bounds: ZoomBounds) {
  const scale = clampImageZoom(value);
  const ratio = scale / pose.scale;
  return clampZoomPose(
    { scale, x: point.x - (point.x - pose.x) * ratio, y: point.y - (point.y - pose.y) * ratio },
    bounds
  );
}

export function wheelZoomFactor(deltaY: number, deltaMode: number, height: number) {
  const pixels = deltaY * (deltaMode === 1 ? 16 : deltaMode === 2 ? height : 1);
  return Math.exp(-Math.max(-80, Math.min(80, pixels)) * 0.0018);
}

export function easeZoom(from: ZoomPose, to: ZoomPose, elapsedMs: number): ZoomPose {
  const alpha = 1 - Math.exp(-Math.max(0, elapsedMs) / 65);
  const next = {
    scale: from.scale + (to.scale - from.scale) * alpha,
    x: from.x + (to.x - from.x) * alpha,
    y: from.y + (to.y - from.y) * alpha,
  };
  return Math.abs(next.scale - to.scale) < 0.001 &&
    Math.abs(next.x - to.x) < 0.3 &&
    Math.abs(next.y - to.y) < 0.3
    ? to
    : next;
}

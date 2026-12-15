import ImageDownloadButton from '@/components/ImageDownloadButton';
import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { Minus, Plus, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { SafeChatImage } from './ChatMedia';
import {
  clampZoomPose,
  easeZoom,
  initialZoom,
  wheelZoomFactor,
  zoomAt,
  type ZoomPoint,
  type ZoomPose,
} from './chatImageZoom';

const ViewerImage = memo(SafeChatImage);
const distance = (a: ZoomPoint, b: ZoomPoint) => Math.hypot(a.x - b.x, a.y - b.y);
const midpoint = (a: ZoomPoint, b: ZoomPoint) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

export default function ChatImageViewer({ src, onClose }: { src: string; onClose: () => void }) {
  const [percent, setPercent] = useState(100);
  const [viewport, setViewport] = useState<HTMLDivElement | null>(null);
  const layer = useRef<HTMLDivElement>(null);
  const pose = useRef(initialZoom());
  const goal = useRef(initialZoom());
  const bounds = useRef({ width: 0, height: 0 });
  const frame = useRef<number | null>(null);
  const lastTime = useRef<number | null>(null);
  const pointers = useRef(new Map<number, ZoomPoint>());
  const shownPercent = useRef(100);

  const paint = useCallback((next: ZoomPose) => {
    pose.current = next;
    if (layer.current)
      layer.current.style.transform = `translate3d(${next.x}px, ${next.y}px, 0) scale(${next.scale})`;
    const rounded = Math.round(next.scale * 100);
    if (shownPercent.current !== rounded) {
      shownPercent.current = rounded;
      setPercent(rounded);
    }
  }, []);
  const stopAnimation = useCallback(() => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
    lastTime.current = null;
  }, []);
  const animate = useCallback(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      stopAnimation();
      paint(goal.current);
      return;
    }
    if (frame.current !== null) return;
    const tick = (now: number) => {
      const elapsed = lastTime.current === null ? 16.7 : Math.min(50, now - lastTime.current);
      lastTime.current = now;
      const next = easeZoom(pose.current, goal.current, elapsed);
      paint(next);
      if (next === goal.current) {
        frame.current = null;
        lastTime.current = null;
      } else frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
  }, [paint, stopAnimation]);
  const changeZoom = useCallback(
    (value: number, point?: ZoomPoint) => {
      const size = bounds.current;
      if (!size.width || !size.height) return;
      goal.current = zoomAt(
        goal.current,
        value,
        point ?? { x: size.width / 2, y: size.height / 2 },
        size
      );
      animate();
    },
    [animate]
  );
  const localPoint = (el: HTMLDivElement, point: ZoomPoint) => {
    const rect = el.getBoundingClientRect();
    return { x: point.x - rect.left, y: point.y - rect.top };
  };

  useEffect(() => {
    if (!viewport) return;
    const activePointers = pointers.current;
    const resize = () => {
      bounds.current = { width: viewport.clientWidth, height: viewport.clientHeight };
      goal.current = clampZoomPose(goal.current, bounds.current);
      paint(clampZoomPose(pose.current, bounds.current));
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(viewport);
    const wheel = (event: WheelEvent) => {
      if (!event.deltaY || (event.target instanceof Element && event.target.closest('button, a')))
        return;
      event.preventDefault();
      if (activePointers.size) return;
      changeZoom(
        goal.current.scale * wheelZoomFactor(event.deltaY, event.deltaMode, bounds.current.height),
        localPoint(viewport, { x: event.clientX, y: event.clientY })
      );
    };
    viewport.addEventListener('wheel', wheel, { passive: false });
    return () => {
      viewport.removeEventListener('wheel', wheel);
      observer.disconnect();
      stopAnimation();
      activePointers.clear();
    };
  }, [viewport, changeZoom, paint, stopAnimation]);

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="max-h-[95dvh] w-[95vw] max-w-[95vw] gap-2 overflow-hidden p-2">
        <DialogTitle className="sr-only">Imagem ampliada do chat</DialogTitle>
        <DialogDescription className="sr-only">
          Use a roda do mouse, os controles ou dois dedos para ampliar. Arraste para navegar.
        </DialogDescription>
        <div className="flex items-center justify-center gap-2 pr-8" aria-label="Controles de zoom">
          <ImageDownloadButton src={src} iconOnly />
          <Button
            size="icon"
            variant="outline"
            aria-label="Diminuir zoom"
            disabled={percent <= 100}
            onClick={() => changeZoom(goal.current.scale / 1.25)}
          >
            <Minus size={16} />
          </Button>
          <span className="min-w-14 text-center text-xs tabular-nums">{percent}%</span>
          <Button
            size="icon"
            variant="outline"
            aria-label="Aumentar zoom"
            disabled={percent >= 400}
            onClick={() => changeZoom(goal.current.scale * 1.25)}
          >
            <Plus size={16} />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            aria-label="Restaurar zoom"
            onClick={() => changeZoom(1)}
          >
            <RotateCcw size={16} />
          </Button>
        </div>
        <div
          ref={setViewport}
          className="relative h-[76dvh] min-h-0 w-full select-none overflow-hidden rounded-xl bg-black/90"
          style={{ touchAction: 'none', cursor: percent > 100 ? 'grab' : 'zoom-in' }}
          onDragStart={(e) => e.preventDefault()}
          onDoubleClick={(e) =>
            changeZoom(
              goal.current.scale > 1 ? 1 : 2,
              localPoint(e.currentTarget, { x: e.clientX, y: e.clientY })
            )
          }
          onPointerDown={(e) => {
            if (
              (e.target as HTMLElement).closest('button, a') ||
              (e.pointerType === 'mouse' && (e.button !== 0 || pose.current.scale <= 1))
            )
              return;
            stopAnimation();
            goal.current = pose.current;
            pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            const previous = pointers.current.get(e.pointerId);
            if (!previous) return;
            const other = [...pointers.current.entries()].find(([id]) => id !== e.pointerId)?.[1];
            const next = { x: e.clientX, y: e.clientY };
            pointers.current.set(e.pointerId, next);
            let result = pose.current;
            if (other) {
              const before = distance(previous, other);
              const centerBefore = midpoint(previous, other);
              const centerAfter = midpoint(next, other);
              if (before > 0)
                result = zoomAt(
                  result,
                  (result.scale * distance(next, other)) / before,
                  localPoint(e.currentTarget, centerBefore),
                  bounds.current
                );
              result = clampZoomPose(
                {
                  ...result,
                  x: result.x + centerAfter.x - centerBefore.x,
                  y: result.y + centerAfter.y - centerBefore.y,
                },
                bounds.current
              );
            } else if (result.scale > 1) {
              result = clampZoomPose(
                { ...result, x: result.x + next.x - previous.x, y: result.y + next.y - previous.y },
                bounds.current
              );
            }
            goal.current = result;
            paint(result);
          }}
          onPointerUp={(e) => {
            pointers.current.delete(e.pointerId);
          }}
          onPointerCancel={(e) => {
            pointers.current.delete(e.pointerId);
          }}
          onLostPointerCapture={(e) => {
            pointers.current.delete(e.pointerId);
          }}
        >
          <div
            ref={layer}
            className="absolute inset-0 flex items-center justify-center"
            style={{ transformOrigin: '0 0', willChange: 'transform' }}
          >
            <ViewerImage src={src} alt="Imagem ampliada" className="h-full w-full object-contain" />
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

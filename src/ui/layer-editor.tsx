import { type KeyboardEvent, type PointerEvent, type ReactNode, useRef } from 'react';
import { overlaySize } from '../pipeline/overlays';
import type { OutputSettings } from '../shared/constants';
import { OVERLAY_SIZE, type Overlay } from '../shared/overlay';
import { changeLayer, layerName, removeLayer } from './layer-actions';

const measurer = new OffscreenCanvas(1, 1).getContext('2d') as OffscreenCanvasRenderingContext2D;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const inFrame = (value: number) => clamp(value, 0, 1);
const validSize = (size: number) => clamp(size, OVERLAY_SIZE.min, OVERLAY_SIZE.max);

const STEP = 0.01;
const LARGE_STEP = 0.05;
const ARROWS: Record<string, readonly [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

interface Drag {
  overlay: Overlay;
  resizing: boolean;
  x: number;
  y: number;
  /** The picture as shown on the page when the drag began. */
  frame: DOMRect;
}

function Handle({
  overlay,
  output,
  selected,
  onSelect,
}: {
  overlay: Overlay;
  output: OutputSettings;
  selected: boolean;
  onSelect: (id: string | null) => void;
}) {
  const drag = useRef<Drag | null>(null);
  const size = overlaySize(measurer, overlay, output);
  const { id } = overlay;

  const begin = (event: PointerEvent<HTMLButtonElement>) => {
    const frame = event.currentTarget.parentElement?.getBoundingClientRect();
    if (event.button !== 0 || !frame) return;
    onSelect(id);
    event.currentTarget.setPointerCapture(event.pointerId);
    const resizing = event.target instanceof Element && event.target.closest('[data-resize]');
    drag.current = {
      overlay,
      resizing: Boolean(resizing),
      x: event.clientX,
      y: event.clientY,
      frame,
    };
  };

  const move = (event: PointerEvent) => {
    if (!drag.current) return;
    const { overlay: start, resizing, x, y, frame } = drag.current;
    if (!resizing) {
      return changeLayer(id, {
        x: inFrame(start.x + (event.clientX - x) / frame.width),
        y: inFrame(start.y + (event.clientY - y) / frame.height),
      });
    }
    // The centre stays put, so the size follows the pointer's distance from it.
    const centre = [
      frame.left + start.x * frame.width,
      frame.top + start.y * frame.height,
    ] as const;
    const distance = (px: number, py: number) => Math.hypot(px - centre[0], py - centre[1]);
    const scale = distance(event.clientX, event.clientY) / Math.max(1, distance(x, y));
    changeLayer(id, { size: validSize(start.size * scale) });
  };

  const end = () => {
    drag.current = null;
  };

  const press = (event: KeyboardEvent) => {
    const arrow = ARROWS[event.key];
    const step = event.shiftKey ? LARGE_STEP : STEP;
    if (arrow) {
      changeLayer(id, {
        x: inFrame(overlay.x + arrow[0] * step),
        y: inFrame(overlay.y + arrow[1] * step),
      });
    } else if (event.key === '+' || event.key === '=') {
      changeLayer(id, { size: validSize(overlay.size + 2) });
    } else if (event.key === '-') changeLayer(id, { size: validSize(overlay.size - 2) });
    else if (event.key === 'Delete' || event.key === 'Backspace') removeLayer(id);
    else if (event.key === 'Escape') onSelect(null);
    else return;
    event.preventDefault();
  };

  return (
    <button
      type="button"
      data-layer={id}
      aria-label={`Camada ${layerName(overlay)}`}
      title="Arraste para mover. Setas movem, + e - mudam o tamanho."
      aria-pressed={selected}
      onFocus={() => onSelect(id)}
      onPointerDown={begin}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
      onKeyDown={press}
      className="absolute -translate-1/2 cursor-move touch-none rounded-sm outline-2 outline-transparent can-hover:hover:outline-stage-muted focus-visible:outline-stage-foreground aria-pressed:outline-stage-foreground"
      style={{
        left: `${overlay.x * 100}%`,
        top: `${overlay.y * 100}%`,
        width: `${(size.width / output.width) * 100}%`,
        height: `${(size.height / output.height) * 100}%`,
      }}
    >
      {selected && (
        <span
          data-resize
          aria-hidden
          className="absolute -right-2 -bottom-2 size-4 cursor-nwse-resize rounded-sm border-2 border-stage bg-stage-foreground after:absolute after:-inset-2"
        />
      )}
    </button>
  );
}

/** Lies exactly over the picture, whatever bars the preview leaves around it. */
export function LayerEditor({
  overlays,
  output,
  selected,
  onSelect,
  children,
}: {
  overlays: Overlay[];
  output: OutputSettings;
  selected: string | null;
  onSelect: (id: string | null) => void;
  /** Lies under the layers, over the same area. */
  children?: ReactNode;
}) {
  const ratio = output.width / output.height;
  return (
    <div className="absolute inset-0 grid place-items-center overflow-hidden [container-type:size]">
      <div
        data-testid="layer-editor"
        className="relative"
        style={{ width: `min(100cqw, ${100 * ratio}cqh)`, aspectRatio: ratio }}
      >
        {children}
        {overlays
          .filter(({ visible }) => visible)
          .map((overlay) => (
            <Handle
              key={overlay.id}
              overlay={overlay}
              output={output}
              selected={overlay.id === selected}
              onSelect={onSelect}
            />
          ))}
      </div>
    </div>
  );
}

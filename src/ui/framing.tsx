import { type KeyboardEvent, type PointerEvent, useRef } from 'react';
import type { EngineState } from '../messaging/studio-protocol';
import { pushSource, roomToMove } from '../pipeline/geometry';
import { type Framing, framingOf, isFramed } from '../shared/settings';
import { engine } from './engine-store';

export function setFraming({ settings, source }: EngineState, change: Partial<Framing>): void {
  const kind = source?.kind;
  if (!isFramed(kind)) return;
  const framing = { ...framingOf(settings, kind), ...change };
  engine.setSettings({ framing: { ...settings.framing, [kind]: framing } });
}

const STEP_PX = 10;
const LARGE_STEP_PX = 60;
const ARROWS: Record<string, readonly [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/** Lets the picture itself be dragged, wherever no layer is in the way. */
export function FramingSurface({ state, onStart }: { state: EngineState; onStart: () => void }) {
  const drag = useRef<{ framing: Framing; x: number; y: number; scale: number } | null>(null);
  const { settings, source, sourceSize, output } = state;
  if (!sourceSize || !isFramed(source?.kind)) return null;
  const framing = framingOf(settings, source.kind);
  const view = { ...settings, framing };
  const room = roomToMove(sourceSize, output, view);
  if (room.x === 0 && room.y === 0) return null;

  const push = (from: Framing, x: number, y: number) =>
    setFraming(state, pushSource(sourceSize, output, { ...view, framing: from }, { x, y }));

  const begin = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return;
    onStart();
    event.currentTarget.setPointerCapture(event.pointerId);
    const { width } = event.currentTarget.getBoundingClientRect();
    drag.current = { framing, x: event.clientX, y: event.clientY, scale: output.width / width };
  };
  const move = (event: PointerEvent) => {
    if (!drag.current) return;
    const { framing: from, x, y, scale } = drag.current;
    push(from, (event.clientX - x) * scale, (event.clientY - y) * scale);
  };
  const end = () => {
    drag.current = null;
  };
  const press = (event: KeyboardEvent) => {
    const arrow = ARROWS[event.key];
    if (!arrow) return;
    event.preventDefault();
    const step = event.shiftKey ? LARGE_STEP_PX : STEP_PX;
    push(framing, arrow[0] * step, arrow[1] * step);
  };

  return (
    <button
      type="button"
      aria-label="Enquadrar a imagem"
      title="Arraste para enquadrar. As setas também movem."
      onPointerDown={begin}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
      onKeyDown={press}
      className="absolute inset-0 cursor-grab touch-none -outline-offset-2 outline-transparent focus-visible:outline-2 focus-visible:outline-stage-foreground active:cursor-grabbing"
    />
  );
}

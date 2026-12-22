import {
  MAX_OVERLAY_FILE_BYTES,
  MAX_OVERLAYS,
  type Overlay,
  type TextOverlay,
} from '../shared/overlay';
import { putOverlayFile } from '../storage/overlay-files';
import { engine } from './engine-store';

/** Beside a person who sits in the middle of the picture. */
const BESIDE = { x: 0.78, y: 0.3 };

const placed = () => ({ id: crypto.randomUUID(), opacity: 100, visible: true });

export const layerName = (overlay: Overlay): string =>
  overlay.kind === 'image' ? overlay.name : overlay.text.trim() || 'Texto vazio';

export function changeLayer(id: string, change: Partial<Overlay>): void {
  engine.setOverlays((overlays) =>
    overlays.map((overlay) =>
      overlay.id === id ? ({ ...overlay, ...change } as Overlay) : overlay,
    ),
  );
}

export const removeLayer = (id: string): void =>
  engine.setOverlays((overlays) => overlays.filter((overlay) => overlay.id !== id));

/** Moves a layer one step towards the viewer, or away. */
export function restackLayer(id: string, step: 1 | -1): void {
  engine.setOverlays((overlays) => {
    const from = overlays.findIndex((overlay) => overlay.id === id);
    const layer = overlays[from];
    const other = overlays[from + step];
    if (!layer || !other) return overlays;
    return overlays.with(from, other).with(from + step, layer);
  });
}

const add = (overlay: Overlay): string => {
  engine.setOverlays((overlays) =>
    overlays.length < MAX_OVERLAYS ? [...overlays, overlay] : overlays,
  );
  return overlay.id;
};

export function addText(): string {
  const text: TextOverlay = {
    ...placed(),
    kind: 'text',
    text: 'Seu texto',
    color: '#ffffff',
    background: '#16181b',
    size: 20,
    x: 0.5,
    y: 0.85,
  };
  return add(text);
}

/** Resolves with the new layer, or with what the user should know. */
export async function addImage(file: File): Promise<{ id: string } | { problem: string }> {
  if (file.size > MAX_OVERLAY_FILE_BYTES) {
    return { problem: 'Este arquivo passa de 10 MB. Escolha um menor.' };
  }
  let aspect: number;
  try {
    const bitmap = await createImageBitmap(file);
    aspect = bitmap.width / bitmap.height;
    bitmap.close();
  } catch {
    return {
      problem: 'O Chrome não consegue abrir este arquivo. Use GIF, PNG, JPEG ou WebP.',
    };
  }
  const base = placed();
  try {
    // The engine looks the file up as soon as it hears about the layer.
    await putOverlayFile(base.id, file);
  } catch {
    return {
      problem: 'Não foi possível guardar o arquivo. Libere espaço no disco e tente de novo.',
    };
  }
  const name = file.name.slice(0, 256);
  return { id: add({ ...base, ...BESIDE, kind: 'image', name, aspect, size: 35 }) };
}

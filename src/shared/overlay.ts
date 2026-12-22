import { z } from '../messaging/zod';
import { colorSchema, MAX_TEXT_LENGTH } from './source';

export const MAX_OVERLAYS = 8;
export const MAX_OVERLAY_FILE_BYTES = 10 * 1024 * 1024;
export const OVERLAY_SIZE = { min: 5, max: 100 } as const;
export const OVERLAY_OPACITY = { min: 10, max: 100 } as const;

const fraction = z.number().min(0).max(1);

const placement = {
  id: z.string().min(1).max(64),
  /** Centre of the overlay as a fraction of the output, so it survives any change of format. */
  x: fraction,
  y: fraction,
  size: z.number().min(OVERLAY_SIZE.min).max(OVERLAY_SIZE.max),
  opacity: z.number().min(OVERLAY_OPACITY.min).max(OVERLAY_OPACITY.max),
  visible: z.boolean(),
};

export const overlaySchema = z.discriminatedUnion('kind', [
  z.object({
    ...placement,
    kind: z.literal('text'),
    text: z.string().max(MAX_TEXT_LENGTH),
    color: colorSchema,
    background: colorSchema.nullable(),
  }),
  z.object({
    ...placement,
    kind: z.literal('image'),
    name: z.string().max(256),
    /** Width divided by height. */
    aspect: z.number().positive(),
  }),
]);
export type Overlay = z.infer<typeof overlaySchema>;
export type TextOverlay = Extract<Overlay, { kind: 'text' }>;
export type ImageOverlay = Extract<Overlay, { kind: 'image' }>;

/** Later entries are drawn on top. */
export const overlaysSchema = z.array(overlaySchema).max(MAX_OVERLAYS);

/** Keeps every overlay that is still readable. */
export function parseOverlays(value: unknown): Overlay[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => overlaySchema.safeParse(item).data ?? []).slice(0, MAX_OVERLAYS);
}

import { z } from '../messaging/zod';
import type { OutputSettings } from './constants';

export const RESOLUTIONS = [480, 720, 1080] as const;
export const FRAME_RATES = [24, 30, 60] as const;
export const RATIOS = { '16:9': 16 / 9, '4:3': 4 / 3, '1:1': 1, '9:16': 9 / 16 } as const;
export const ROTATIONS = [0, 90, 180, 270] as const;
export type Ratio = keyof typeof RATIOS;

const percent = z.number().int().min(0).max(200);

export const settingsSchema = z.object({
  resolution: z.literal(RESOLUTIONS),
  frameRate: z.literal(FRAME_RATES),
  ratio: z.enum(Object.keys(RATIOS) as [Ratio, ...Ratio[]]),
  fit: z.enum(['cover', 'contain']),
  mirror: z.boolean(),
  rotation: z.literal(ROTATIONS),
  brightness: percent,
  contrast: percent,
  saturation: percent,
});
export type StudioSettings = z.infer<typeof settingsSchema>;

/** How the source is drawn, as opposed to the size and rate of the output. */
export type Look = Omit<StudioSettings, 'resolution' | 'frameRate' | 'ratio'>;

export const DEFAULT_IMAGE = {
  mirror: false,
  rotation: 0,
  brightness: 100,
  contrast: 100,
  saturation: 100,
} satisfies Partial<StudioSettings>;

export const DEFAULT_SETTINGS: StudioSettings = {
  resolution: 720,
  frameRate: 30,
  ratio: '16:9',
  fit: 'cover',
  ...DEFAULT_IMAGE,
};

/** The resolution names the shorter side. Encoders need even sizes. */
export function toOutput({ resolution, ratio, frameRate }: StudioSettings): OutputSettings {
  const value = RATIOS[ratio];
  const even = (size: number) => Math.round(size / 2) * 2;
  return value >= 1
    ? { width: even(resolution * value), height: resolution, frameRate }
    : { width: resolution, height: even(resolution / value), frameRate };
}

import { z } from '../messaging/zod';
import { type Overlay, parseOverlays } from './overlay';
import { DEFAULT_SETTINGS, type StudioSettings, settingsSchema } from './settings';
import { type SavedSource, savedSourceSchema } from './source';

export interface SavedState {
  version: 1;
  settings: StudioSettings;
  source: SavedSource | null;
  /** The webcam used last, so that coming back to it needs no new choice. */
  webcam: string | null;
  /** Drawn over any source. Their files are kept apart, by overlay id. */
  overlays: Overlay[];
}

const envelope = z.object({
  version: z.literal(1),
  settings: z.unknown().optional(),
  source: z.unknown().optional(),
  overlays: z.unknown().optional(),
  webcam: z.string().max(256).nullable().catch(null),
});

/** Reads anything ever stored. Each part that is missing or damaged falls back on its own. */
export function parseSavedState(value: unknown): SavedState {
  const saved = envelope.safeParse(value).data;
  const settings = settingsSchema.safeParse(saved?.settings);
  const source = savedSourceSchema.safeParse(saved?.source);
  // A capture needs a new choice in the browser's picker, so it cannot be resumed.
  const resumable = source.success && !['screen', 'window'].includes(source.data.kind);
  return {
    version: 1,
    settings: settings.success ? settings.data : DEFAULT_SETTINGS,
    source: resumable ? source.data : null,
    webcam: saved?.webcam ?? null,
    overlays: parseOverlays(saved?.overlays),
  };
}

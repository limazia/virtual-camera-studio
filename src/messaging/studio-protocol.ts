import type { OutputSettings } from '../shared/constants';
import type { StudioErrorCode } from '../shared/errors';
import {
  GESTURES,
  type Gesture,
  type GestureSettings,
  type GestureStatus,
  gestureSettingsSchema,
} from '../shared/gestures';
import { type Overlay, overlaysSchema } from '../shared/overlay';
import { type StudioSettings, settingsSchema } from '../shared/settings';
import {
  type FailedSwitch,
  type SourceKind,
  type SourceSummary,
  sourceSchema,
} from '../shared/source';
import { z } from './zod';

export const studioCommandSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('start') }),
  z.object({ type: z.literal('stop') }),
  z.object({ type: z.literal('set-source'), source: sourceSchema }),
  z.object({ type: z.literal('retry-source') }),
  z.object({ type: z.literal('reopen-image') }),
  z.object({ type: z.literal('forget-image') }),
  z.object({ type: z.literal('set-settings'), settings: settingsSchema }),
  z.object({ type: z.literal('set-overlays'), overlays: overlaysSchema }),
  z.object({ type: z.literal('set-gestures'), gestures: gestureSettingsSchema }),
  z.object({ type: z.literal('try-gesture'), gesture: z.enum(GESTURES) }),
  z.object({
    type: z.literal('playback'),
    action: z.enum(['play', 'pause', 'restart', 'loop-on', 'loop-off']),
  }),
]);
export type StudioCommand = z.infer<typeof studioCommandSchema>;
export type PlaybackAction = Extract<StudioCommand, { type: 'playback' }>['action'];

export interface PipelineStats {
  frameRate: number;
  processingMs: number;
  /** Frames lost since the previous report, about one second ago. */
  dropped: number;
}

export interface Playback {
  playing: boolean;
  loop: boolean;
}

export interface EngineState {
  running: boolean;
  source: SourceSummary | null;
  /** A new source is being opened. The previous one stays on screen until it is ready. */
  opening: SourceKind | null;
  sourceError: StudioErrorCode | null;
  failedSwitch: FailedSwitch | null;
  /** Origins of the pages holding a stream from the virtual camera. One entry for each page. */
  sites: string[];
  /** Origin of a site whose connection failed. It has to select the camera again. */
  lostSite: string | null;
  settings: StudioSettings;
  output: OutputSettings;
  playback: Playback | null;
  /** Shape of the source in pixels, once known. Null for sources drawn to fill the output. */
  sourceSize: { width: number; height: number } | null;
  /** Name of the picture kept on this computer, which can be opened again without its file. */
  savedImage: string | null;
  overlays: Overlay[];
  /** Overlays whose file is gone, so nothing can be drawn for them. */
  missingOverlays: string[];
  gestures: GestureSettings;
  gestureStatus: GestureStatus;
  /** The count tells one from the next when the same gesture is made again. */
  lastGesture: { gesture: Gesture; count: number } | null;
  stats: PipelineStats;
}

export interface StudioEvent {
  type: 'state';
  state: EngineState;
}

export const STUDIO_PORT = 'studio';

/** Ports carry JSON only. Files reach the engine through this extension-only channel. */
export const FILE_CHANNEL = 'studio-files';

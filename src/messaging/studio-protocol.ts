import type { OutputSettings } from '../shared/constants';
import { z } from './zod';

export const studioCommandSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('start') }),
  z.object({ type: z.literal('stop') }),
  z.object({ type: z.literal('check-screen-capture') }),
]);
export type StudioCommand = z.infer<typeof studioCommandSchema>;

export interface PipelineStats {
  frameRate: number;
  processingMs: number;
  dropped: number;
}

export interface EngineState {
  running: boolean;
  /** Pages holding a stream from the virtual camera, previews excluded. */
  siteConsumers: number;
  /** A site's connection failed and it has to select the camera again. */
  siteLost: boolean;
  output: OutputSettings;
  stats: PipelineStats;
}

export type StudioEvent =
  | { type: 'state'; state: EngineState }
  | { type: 'screen-capture-result'; ok: boolean; detail: string };

export const STUDIO_PORT = 'studio';

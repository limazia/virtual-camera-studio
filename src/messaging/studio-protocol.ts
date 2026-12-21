import type { OutputSettings } from '../shared/constants';
import type { StudioErrorCode } from '../shared/errors';
import { z } from './zod';

export const sourceSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('webcam'), deviceId: z.string().min(1).max(256) }),
  z.object({ kind: z.literal('pattern') }),
]);
export type Source = z.infer<typeof sourceSchema>;

export const studioCommandSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('start') }),
  z.object({ type: z.literal('stop') }),
  z.object({ type: z.literal('check-screen-capture') }),
  z.object({ type: z.literal('set-source'), source: sourceSchema }),
]);
export type StudioCommand = z.infer<typeof studioCommandSchema>;

export interface PipelineStats {
  frameRate: number;
  processingMs: number;
  dropped: number;
}

export interface EngineState {
  running: boolean;
  source: Source | null;
  sourceError: StudioErrorCode | null;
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

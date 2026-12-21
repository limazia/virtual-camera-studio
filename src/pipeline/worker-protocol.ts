import type { PipelineStats } from '../messaging/studio-protocol';
import type { OutputSettings } from '../shared/constants';

export interface PipelineState {
  output: OutputSettings;
  running: boolean;
  previewActive: boolean;
  programActive: boolean;
}

/** What the source output shows. Frames keep the last picture until the first new one arrives. */
export type Picture =
  | { kind: 'pattern' }
  | { kind: 'card'; text: string }
  | { kind: 'frames'; frames: ReadableStream<VideoFrame> };

export type PipelineMessage =
  | {
      type: 'init';
      preview: WritableStream<VideoFrame>;
      program: WritableStream<VideoFrame>;
      state: PipelineState;
    }
  | { type: 'update'; state: PipelineState }
  | { type: 'picture'; picture: Picture };

export type PipelineReport = PipelineStats;

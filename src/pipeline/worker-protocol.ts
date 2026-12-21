import type { PipelineStats } from '../messaging/studio-protocol';
import type { OutputSettings } from '../shared/constants';

export interface PipelineState {
  output: OutputSettings;
  running: boolean;
  previewActive: boolean;
  programActive: boolean;
}

export type PipelineMessage =
  | {
      type: 'init';
      preview: WritableStream<VideoFrame>;
      program: WritableStream<VideoFrame>;
      state: PipelineState;
    }
  | { type: 'update'; state: PipelineState };

export type PipelineReport = PipelineStats;

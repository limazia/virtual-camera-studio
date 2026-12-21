import type { PipelineStats } from '../messaging/studio-protocol';
import type { OutputSettings } from '../shared/constants';
import type { Look } from '../shared/settings';
import type { TextSource } from '../shared/source';

export interface PipelineState {
  output: OutputSettings;
  look: Look;
  running: boolean;
  previewActive: boolean;
  programActive: boolean;
}

/** Pictures that need no stream. They are drawn with the user's adjustments. */
export type StillPicture =
  { kind: 'pattern' } | TextSource | { kind: 'image'; bitmap: ImageBitmap };

/** What the source output shows. Frames keep the last picture until the first new one arrives. */
export type Picture =
  | StillPicture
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

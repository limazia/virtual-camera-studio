import type { PipelineStats } from '../messaging/studio-protocol';
import type { OutputSettings } from '../shared/constants';
import type { Gesture, GestureSettings, GestureStatus } from '../shared/gestures';
import type { Overlay } from '../shared/overlay';
import type { Look } from '../shared/settings';
import type { TextSource } from '../shared/source';
import type { Size } from './geometry';

export interface PipelineState {
  output: OutputSettings;
  look: Look;
  overlays: readonly Overlay[];
  /** Null when they are off or the source cannot show the user. */
  gestures: GestureSettings | null;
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
  | { type: 'picture'; picture: Picture }
  /** Acts as if the gesture had been made. */
  | { type: 'try-gesture'; gesture: Gesture }
  | { type: 'overlay-file'; id: string; file: Blob };

export type PipelineReport =
  | { type: 'stats'; stats: PipelineStats }
  /** Shape of the source, or null for one that has none of its own. */
  | { type: 'source-size'; size: Size | null }
  | { type: 'gesture-status'; status: GestureStatus }
  /** Seen and enabled. Its effect is already on screen. */
  | { type: 'gesture'; gesture: Gesture };

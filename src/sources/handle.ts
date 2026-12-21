import type { Playback, PlaybackAction } from '../messaging/studio-protocol';
import type { Picture } from '../pipeline/worker-protocol';
import type { OutputSettings } from '../shared/constants';

export interface Player {
  readonly state: Playback;
  control(action: PlaybackAction): void;
  onChange: () => void;
}

/** An open source. `close` releases the device, capture or file. */
export interface SourceHandle {
  picture: Picture;
  /** Capture that can end by itself, such as an unplugged webcam. */
  track?: MediaStreamTrack;
  player?: Player;
  /** Asks the device for the new output size and rate without reopening it. */
  adapt?(output: OutputSettings): void;
  close(): void;
}

export const framesOf = (track: MediaStreamTrack): Picture => ({
  kind: 'frames',
  frames: new MediaStreamTrackProcessor({ track }).readable,
});

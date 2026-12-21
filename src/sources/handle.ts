import type { Playback, PlaybackAction } from '../messaging/studio-protocol';
import type { Picture } from '../pipeline/worker-protocol';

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
  close(): void;
}

export const framesOf = (track: MediaStreamTrack): Picture => ({
  kind: 'frames',
  frames: new MediaStreamTrackProcessor({ track }).readable,
});

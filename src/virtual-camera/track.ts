import type { RequestedSize } from '../messaging/consumer-protocol';
import { type OutputSettings, VIRTUAL_CAMERA_LABEL } from '../shared/constants';
import { requestedSize } from './selection';

export interface DeviceIdentity {
  deviceId: string;
  groupId: string;
}

export interface CameraSession {
  track: MediaStreamTrack;
  settings(): OutputSettings;
  resize(size: RequestedSize): void;
  release(): void;
}

/**
 * Makes a received track answer as the virtual camera instead of as a remote WebRTC track.
 * The session is released once this track and all its clones have stopped.
 */
export function presentTrack(session: CameraSession, identity: DeviceIdentity): MediaStreamTrack {
  let live = 0;

  const present = (track: MediaStreamTrack, initial: MediaTrackConstraints) => {
    let stopped = false;
    let constraints = initial;
    live++;
    const stop = track.stop.bind(track);
    const clone = track.clone.bind(track);
    const overrides = {
      getSettings: (): MediaTrackSettings => {
        const { width, height, frameRate } = session.settings();
        return { ...identity, width, height, frameRate, aspectRatio: width / height };
      },
      getCapabilities: (): MediaTrackCapabilities => {
        const { width, height, frameRate } = session.settings();
        return {
          ...identity,
          width: { min: 1, max: width },
          height: { min: 1, max: height },
          frameRate: { min: 1, max: frameRate },
        };
      },
      getConstraints: () => constraints,
      applyConstraints: async (next: MediaTrackConstraints = {}) => {
        constraints = next;
        session.resize(requestedSize(next));
      },
      clone: () => present(clone(), constraints),
      stop: () => {
        stop();
        if (stopped) return;
        stopped = true;
        live--;
        if (live === 0) session.release();
      },
    };
    for (const [name, value] of Object.entries(overrides)) {
      Object.defineProperty(track, name, { value, configurable: true });
    }
    Object.defineProperty(track, 'label', { value: VIRTUAL_CAMERA_LABEL, configurable: true });
    return track;
  };

  return present(session.track, {});
}

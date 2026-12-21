import type { RequestedSize } from '../messaging/consumer-protocol';
import { type OutputSettings, VIRTUAL_CAMERA_LABEL } from '../shared/constants';
import { negotiateOutput } from './negotiate';
import { requestedSize, unsatisfiable } from './selection';

export interface DeviceIdentity {
  deviceId: string;
  groupId: string;
}

export interface CameraSession {
  track: MediaStreamTrack;
  /** What the studio produces, before this page's own size request. */
  output(): OutputSettings;
  resize(size: RequestedSize): void;
  release(): void;
}

export const describeRange = ({ width, height, frameRate }: OutputSettings) => ({
  width: { min: 1, max: width },
  height: { min: 1, max: height },
  frameRate: { min: 1, max: frameRate },
});

/** One connection feeds every clone, so it carries the largest size any of them needs. */
function largest(sizes: RequestedSize[]): RequestedSize {
  const pick = (name: keyof RequestedSize) => {
    const values = sizes.map((size) => size[name]);
    return values.some((value) => value === undefined)
      ? {}
      : { [name]: Math.max(...(values as number[])) };
  };
  return { ...pick('width'), ...pick('height'), ...pick('frameRate') };
}

const assign = (target: object, members: Record<string, unknown>) => {
  for (const [name, value] of Object.entries(members)) {
    Object.defineProperty(target, name, { value, configurable: true });
  }
};

/**
 * Makes a received track answer as the virtual camera instead of as a remote WebRTC track.
 * The session is released once this track and all its clones have stopped.
 */
export function presentTrack(
  session: CameraSession,
  identity: DeviceIdentity,
  requested: MediaTrackConstraints,
): MediaStreamTrack {
  const live = new Map<MediaStreamTrack, MediaTrackConstraints>();
  const combined = () => largest([...live.values()].map(requestedSize));

  const present = (track: MediaStreamTrack, initial: MediaTrackConstraints) => {
    let constraints = initial;
    live.set(track, constraints);
    const stop = track.stop.bind(track);
    const clone = track.clone.bind(track);
    assign(track, {
      label: VIRTUAL_CAMERA_LABEL,
      getSettings: (): MediaTrackSettings => {
        const { width, height, frameRate } = negotiateOutput(session.output(), combined());
        return { ...identity, width, height, frameRate, aspectRatio: width / height };
      },
      getCapabilities: (): MediaTrackCapabilities => ({
        ...identity,
        ...describeRange(session.output()),
      }),
      getConstraints: () => constraints,
      applyConstraints: async (next: MediaTrackConstraints = {}) => {
        const failed = unsatisfiable(next, session.output());
        if (failed) throw new OverconstrainedError(failed);
        constraints = next;
        if (!live.has(track)) return;
        live.set(track, next);
        session.resize(combined());
      },
      clone: () => present(clone(), constraints),
      stop: () => {
        stop();
        if (!live.delete(track)) return;
        if (live.size === 0) session.release();
        else session.resize(combined());
      },
    });
    return track;
  };

  return present(session.track, requested);
}

/** The browser clones a stream's tracks internally, which would skip the behaviour above. */
export function presentStream(
  tracks: MediaStreamTrack[],
  createStream: (tracks: MediaStreamTrack[]) => MediaStream,
): MediaStream {
  const stream = createStream(tracks);
  assign(stream, {
    clone: () =>
      presentStream(
        stream.getTracks().map((track) => track.clone()),
        createStream,
      ),
  });
  return stream;
}

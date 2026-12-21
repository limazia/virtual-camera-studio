import type { OutputSettings } from '../shared/constants';
import { StudioError, type StudioErrorCode } from '../shared/errors';
import { framesOf, type SourceHandle } from './handle';

const WEBCAM_ERRORS: Record<string, StudioErrorCode> = {
  NotAllowedError: 'permission-denied',
  NotFoundError: 'device-missing',
  OverconstrainedError: 'device-missing',
  NotReadableError: 'device-busy',
};

type Constraints = (output: OutputSettings) => MediaTrackConstraints;

/** Chrome names a camera blocked by macOS only in the message. */
export const webcamError = ({ name, message }: DOMException): StudioErrorCode =>
  name === 'NotAllowedError' && /system/i.test(message)
    ? 'webcam-blocked'
    : (WEBCAM_ERRORS[name] ?? 'capture-failed');

function screenError(cause: DOMException): StudioErrorCode {
  if (cause.name !== 'NotAllowedError') return 'capture-failed';
  // The only difference Chrome exposes between a blocked system permission and "Cancel".
  return /system/i.test(cause.message) ? 'screen-blocked' : 'cancelled';
}

function toHandle(stream: MediaStream, constraints: Constraints): SourceHandle {
  const track = stream.getVideoTracks()[0];
  if (!track) throw new StudioError('capture-failed');
  return {
    track,
    picture: framesOf(track),
    // A device that refuses keeps its current mode, which the pipeline rescales.
    adapt: (output) => void track.applyConstraints(constraints(output)).catch(() => {}),
    close: () => track.stop(),
  };
}

const translate = (cause: unknown, code: (cause: DOMException) => StudioErrorCode) =>
  cause instanceof DOMException
    ? new StudioError(code(cause), { cause })
    : new StudioError('capture-failed', { cause });

export async function openWebcam(deviceId: string, output: OutputSettings): Promise<SourceHandle> {
  const constraints: Constraints = ({ width, height, frameRate }) => ({
    deviceId: { exact: deviceId },
    width: { ideal: Math.max(width, height) },
    height: { ideal: Math.min(width, height) },
    frameRate: { ideal: frameRate },
  });
  try {
    return toHandle(
      await navigator.mediaDevices.getUserMedia({ video: constraints(output) }),
      constraints,
    );
  } catch (cause) {
    throw translate(cause, webcamError);
  }
}

export async function openDisplay(
  displaySurface: 'monitor' | 'window',
  output: OutputSettings,
): Promise<SourceHandle> {
  const constraints: Constraints = ({ frameRate }) => ({ frameRate: { ideal: frameRate } });
  try {
    return toHandle(
      await navigator.mediaDevices.getDisplayMedia({
        video: { displaySurface, ...constraints(output) },
        audio: false,
      }),
      constraints,
    );
  } catch (cause) {
    throw translate(cause, screenError);
  }
}

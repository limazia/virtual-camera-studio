import type { OutputSettings } from '../shared/constants';
import { StudioError, type StudioErrorCode } from '../shared/errors';
import { framesOf, type SourceHandle } from './handle';

const WEBCAM_ERRORS: Record<string, StudioErrorCode> = {
  NotAllowedError: 'permission-denied',
  NotFoundError: 'device-missing',
  OverconstrainedError: 'device-missing',
  NotReadableError: 'device-busy',
};

function screenError(cause: DOMException): StudioErrorCode {
  if (cause.name !== 'NotAllowedError') return 'capture-failed';
  // The only difference Chrome exposes between a blocked system permission and "Cancel".
  return /system/i.test(cause.message) ? 'screen-blocked' : 'cancelled';
}

function toHandle(stream: MediaStream): SourceHandle {
  const track = stream.getVideoTracks()[0];
  if (!track) throw new StudioError('capture-failed');
  return { track, picture: framesOf(track), close: () => track.stop() };
}

const translate = (cause: unknown, code: (cause: DOMException) => StudioErrorCode) =>
  cause instanceof DOMException
    ? new StudioError(code(cause), { cause })
    : new StudioError('capture-failed', { cause });

export async function openWebcam(
  deviceId: string,
  { width, height, frameRate }: OutputSettings,
): Promise<SourceHandle> {
  try {
    return toHandle(
      await navigator.mediaDevices.getUserMedia({
        video: {
          deviceId: { exact: deviceId },
          width: { ideal: Math.max(width, height) },
          height: { ideal: Math.min(width, height) },
          frameRate: { ideal: frameRate },
        },
      }),
    );
  } catch (cause) {
    throw translate(cause, ({ name }) => WEBCAM_ERRORS[name] ?? 'capture-failed');
  }
}

export async function openDisplay(
  displaySurface: 'monitor' | 'window',
  { frameRate }: OutputSettings,
): Promise<SourceHandle> {
  try {
    return toHandle(
      await navigator.mediaDevices.getDisplayMedia({
        video: { displaySurface, frameRate: { ideal: frameRate } },
        audio: false,
      }),
    );
  } catch (cause) {
    throw translate(cause, screenError);
  }
}

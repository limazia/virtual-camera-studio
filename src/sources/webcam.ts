import type { OutputSettings } from '../shared/constants';
import { StudioError, type StudioErrorCode } from '../shared/errors';
import type { WebcamSource } from './source-manager';

const CODES: Record<string, StudioErrorCode> = {
  NotAllowedError: 'permission-denied',
  NotFoundError: 'device-missing',
  OverconstrainedError: 'device-missing',
  NotReadableError: 'device-busy',
};

export async function openWebcam(
  { deviceId }: WebcamSource,
  { width, height, frameRate }: OutputSettings,
): Promise<MediaStreamTrack> {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: {
        deviceId: { exact: deviceId },
        width: { ideal: width },
        height: { ideal: height },
        frameRate: { ideal: frameRate },
      },
    });
    const track = stream.getVideoTracks()[0];
    if (!track) throw new StudioError('device-missing');
    return track;
  } catch (cause) {
    if (cause instanceof StudioError) throw cause;
    const name = cause instanceof Error ? cause.name : '';
    throw new StudioError(CODES[name] ?? 'capture-failed', { cause });
  }
}

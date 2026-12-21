import type { RequestedSize } from '../messaging/consumer-protocol';
import { MAX_DIMENSION, type OutputSettings } from '../shared/constants';

type VideoConstraint = MediaStreamConstraints['video'];

/**
 * Marks our device ids, so a saved id is recognised even when the extension does not answer.
 * Such a request must fail: the browser would treat it as a hint and open the physical webcam.
 */
export const VIRTUAL_ID_PREFIX = '7663732d63616d65';

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/** True only when the page explicitly names the virtual camera as its choice. */
export function requestsVirtualCamera(
  video: VideoConstraint | null,
): video is MediaTrackConstraints {
  if (typeof video !== 'object' || video === null) return false;
  const wanted = video.deviceId ?? undefined;
  const id =
    typeof wanted === 'object' && !Array.isArray(wanted)
      ? first(wanted.exact ?? wanted.ideal)
      : first(wanted);
  return typeof id === 'string' && id.startsWith(VIRTUAL_ID_PREFIX);
}

/**
 * Follows the browser's rule: names stay hidden until the site gets camera access. A one-time
 * grant can already read as `prompt` while the names are still visible.
 */
export function shouldListVirtual(
  devices: readonly Pick<MediaDeviceInfo, 'kind' | 'label'>[],
  permission: PermissionState,
): boolean {
  if (permission !== 'prompt') return permission === 'granted';
  return devices.some(({ kind, label }) => kind === 'videoinput' && label !== '');
}

const amount = (value: ConstrainULong | undefined): number | undefined => {
  const picked = typeof value === 'object' ? (value.exact ?? value.ideal ?? value.max) : value;
  return picked !== undefined && Number.isFinite(picked) && picked > 0
    ? Math.min(picked, MAX_DIMENSION)
    : undefined;
};

export function requestedSize(video: MediaTrackConstraints): RequestedSize {
  return {
    width: amount(video.width),
    height: amount(video.height),
    frameRate: amount(video.frameRate),
  };
}

/** The first mandatory value above what the studio produces, if any. */
export function unsatisfiable(
  video: MediaTrackConstraints,
  output: OutputSettings,
): keyof OutputSettings | undefined {
  return (['width', 'height', 'frameRate'] as const).find((name) => {
    const value = video[name];
    const required = typeof value === 'object' ? (value.exact ?? value.min) : undefined;
    return required !== undefined && required > output[name];
  });
}

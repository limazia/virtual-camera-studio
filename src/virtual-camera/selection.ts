import type { RequestedSize } from '../messaging/consumer-protocol';

type VideoConstraint = MediaStreamConstraints['video'];

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/** True only when the page explicitly names the virtual camera as its choice. */
export function requestsDevice(video: VideoConstraint, deviceId: string): boolean {
  if (typeof video !== 'object') return false;
  const wanted = video.deviceId;
  if (wanted === undefined) return false;
  if (typeof wanted === 'string' || Array.isArray(wanted)) return first(wanted) === deviceId;
  return first(wanted.exact ?? wanted.ideal) === deviceId;
}

/** Follows the browser's rule: names stay hidden until the site gets camera access. */
export function shouldListVirtual(
  devices: readonly Pick<MediaDeviceInfo, 'kind' | 'label'>[],
  permission: PermissionState,
): boolean {
  if (permission === 'denied') return false;
  const cameras = devices.filter((device) => device.kind === 'videoinput');
  return cameras.length === 0 || cameras.some((camera) => camera.label !== '');
}

const amount = (value: ConstrainULong | undefined): number | undefined => {
  const picked = typeof value === 'object' ? (value.exact ?? value.ideal ?? value.max) : value;
  return picked !== undefined && Number.isFinite(picked) && picked > 0 ? picked : undefined;
};

export function requestedSize(video: VideoConstraint): RequestedSize {
  if (typeof video !== 'object') return {};
  return {
    width: amount(video.width),
    height: amount(video.height),
    frameRate: amount(video.frameRate),
  };
}

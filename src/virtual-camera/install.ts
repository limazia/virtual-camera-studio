import type { RequestedSize } from '../messaging/consumer-protocol';
import { VIRTUAL_CAMERA_LABEL } from '../shared/constants';
import { requestedSize, requestsDevice, shouldListVirtual } from './selection';
import { type CameraSession, type DeviceIdentity, presentTrack } from './track';

export interface CameraBridge {
  /** Null when the extension does not answer, for example after it was reloaded. */
  describe(): Promise<DeviceIdentity | null>;
  open(size: RequestedSize): Promise<CameraSession>;
}

export interface InstallDeps {
  target: Pick<MediaDevices, 'getUserMedia' | 'enumerateDevices'>;
  bridge: CameraBridge;
  queryCameraPermission(): Promise<PermissionState>;
  createDeviceInfo(info: DeviceIdentity & { label: string }): MediaDeviceInfo;
  createStream(tracks: MediaStreamTrack[]): MediaStream;
}

/** Adds one camera to the page's media APIs. Every other request reaches the browser untouched. */
export function installVirtualCamera(deps: InstallDeps): void {
  const { target, bridge } = deps;
  const nativeGetUserMedia = target.getUserMedia;
  const nativeEnumerateDevices = target.enumerateDevices;

  target.enumerateDevices = async function (this: MediaDevices) {
    const devices = await nativeEnumerateDevices.call(this);
    const identity = await bridge.describe();
    if (!identity || !shouldListVirtual(devices, await deps.queryCameraPermission())) {
      return devices;
    }
    return [...devices, deps.createDeviceInfo({ ...identity, label: VIRTUAL_CAMERA_LABEL })];
  };

  target.getUserMedia = async function (this: MediaDevices, constraints?: MediaStreamConstraints) {
    const video = constraints?.video;
    // Requests without a deviceId never wait for the extension.
    const namesDevice = typeof video === 'object' && video.deviceId !== undefined;
    const identity = namesDevice ? await bridge.describe() : null;
    if (!identity || !requestsDevice(video, identity.deviceId)) {
      return nativeGetUserMedia.call(this, constraints);
    }

    const audioTracks = await acquireAudio(this, constraints?.audio);
    try {
      const session = await bridge.open(requestedSize(video));
      return deps.createStream([...audioTracks, presentTrack(session, identity)]);
    } catch (cause) {
      for (const track of audioTracks) track.stop();
      throw Object.assign(new DOMException('Could not start video source', 'NotReadableError'), {
        cause,
      });
    }
  };

  /** Applies the site's camera permission and returns native audio, with a single prompt. */
  async function acquireAudio(
    media: MediaDevices,
    audio: MediaStreamConstraints['audio'],
  ): Promise<MediaStreamTrack[]> {
    const permission = await deps.queryCameraPermission();
    if (permission === 'denied') {
      throw new DOMException('Permission denied', 'NotAllowedError');
    }
    let askForCamera = false;
    if (permission === 'prompt') {
      const devices = await nativeEnumerateDevices.call(media);
      askForCamera = devices.some((device) => device.kind === 'videoinput');
    }
    if (!audio && !askForCamera) return [];
    const stream = await nativeGetUserMedia.call(media, {
      ...(audio ? { audio } : {}),
      ...(askForCamera ? { video: true } : {}),
    });
    for (const track of stream.getVideoTracks()) track.stop();
    return stream.getAudioTracks();
  }
}

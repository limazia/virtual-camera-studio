import type { RequestedSize } from '../messaging/consumer-protocol';
import { VIRTUAL_CAMERA_LABEL } from '../shared/constants';
import {
  requestedSize,
  requestsVirtualCamera,
  shouldListVirtual,
  unsatisfiable,
} from './selection';
import { type CameraSession, type DeviceIdentity, presentStream, presentTrack } from './track';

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
  let known: DeviceIdentity | null = null;

  target.enumerateDevices = async function (this: MediaDevices) {
    const devices = await nativeEnumerateDevices.call(this);
    // A camera that vanishes from the list can make a site switch to the physical webcam.
    known = (await bridge.describe()) ?? known;
    if (!known || !shouldListVirtual(devices, await deps.queryCameraPermission())) return devices;
    return [...devices, deps.createDeviceInfo({ ...known, label: VIRTUAL_CAMERA_LABEL })];
  };

  target.getUserMedia = async function (this: MediaDevices, constraints?: MediaStreamConstraints) {
    const video = constraints?.video;
    if (!requestsVirtualCamera(video)) return nativeGetUserMedia.call(this, constraints);

    const audioTracks = await acquireAudio(this, constraints?.audio);
    try {
      return presentStream([...audioTracks, await acquireVideo(video)], deps.createStream);
    } catch (error) {
      for (const track of audioTracks) track.stop();
      throw error;
    }
  };

  async function acquireVideo(video: MediaTrackConstraints): Promise<MediaStreamTrack> {
    let session: CameraSession;
    try {
      const identity = await bridge.describe();
      if (!identity) throw new Error('The extension did not answer');
      known = identity;
      session = await bridge.open(requestedSize(video));
    } catch (cause) {
      const error = new DOMException('Could not start video source', 'NotReadableError');
      throw Object.assign(error, { cause });
    }
    const failed = unsatisfiable(video, session.output());
    if (failed) {
      session.track.stop();
      session.release();
      throw new OverconstrainedError(failed);
    }
    return presentTrack(session, known, video);
  }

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

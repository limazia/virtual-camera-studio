import type { ConsumerChannel } from '@/src/messaging/consumer-protocol';
import { PAGE_LINK, type PageLinkMessage } from '@/src/messaging/page-link';
import { DEFAULT_OUTPUT } from '@/src/shared/constants';
import { StudioError } from '@/src/shared/errors';
import { receiveCamera } from '@/src/transport/receiver';
import { installVirtualCamera } from '@/src/virtual-camera/install';
import { type DeviceIdentity, describeRange } from '@/src/virtual-camera/track';

const DESCRIBE_TIMEOUT_MS = 1000;

export default defineUnlistedScript(() => {
  if (!('MediaDevices' in window) || !navigator.mediaDevices) return;
  // Kept from before the page runs, so its own wrappers do not affect the local link.
  const NativePeerConnection = window.RTCPeerConnection;

  const link = (kind: PageLinkMessage['kind']): MessagePort => {
    const { port1, port2 } = new MessageChannel();
    window.postMessage({ source: PAGE_LINK, kind } satisfies PageLinkMessage, location.origin, [
      port2,
    ]);
    return port1;
  };

  const describe = () =>
    new Promise<DeviceIdentity | null>((resolve) => {
      const port = link('describe');
      const finish = (identity: DeviceIdentity | null) => {
        clearTimeout(timeout);
        port.close();
        resolve(identity);
      };
      const timeout = setTimeout(() => finish(null), DESCRIBE_TIMEOUT_MS);
      port.onmessage = ({ data }: MessageEvent<DeviceIdentity | null>) => finish(data);
    });

  const openChannel = (): ConsumerChannel => {
    const port = link('consume');
    return {
      send: (request) => port.postMessage(request),
      onEvent: (listener) => {
        port.onmessage = ({ data }) => listener(data);
      },
      // The bridge closes the port after it reads the close request.
      close: () => {
        port.onmessage = null;
      },
    };
  };

  installVirtualCamera({
    target: MediaDevices.prototype,
    bridge: {
      describe,
      open: (size) => {
        const attempt = () =>
          receiveCamera(openChannel(), size, { PeerConnection: NativePeerConnection });
        return attempt().catch((error: unknown) => {
          if (error instanceof StudioError && error.code === 'connection-failed') return attempt();
          throw error;
        });
      },
    },
    queryCameraPermission: async () =>
      (await navigator.permissions.query({ name: 'camera' as PermissionName })).state,
    createDeviceInfo: (info) => {
      const values = { ...info, kind: 'videoinput' as const };
      const device = Object.create(InputDeviceInfo.prototype);
      for (const [name, value] of Object.entries(values)) {
        Object.defineProperty(device, name, { value, enumerable: true });
      }
      Object.defineProperty(device, 'toJSON', { value: () => values });
      Object.defineProperty(device, 'getCapabilities', {
        value: () => ({
          deviceId: info.deviceId,
          groupId: info.groupId,
          ...describeRange(DEFAULT_OUTPUT),
        }),
      });
      return device;
    },
    createStream: (tracks) => new MediaStream(tracks),
  });
});

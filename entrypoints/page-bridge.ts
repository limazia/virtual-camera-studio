import { browser } from 'wxt/browser';
import type { ConsumerEvent } from '@/src/messaging/consumer-protocol';
import { openEngineChannel } from '@/src/messaging/engine-channel';
import { isPageLink } from '@/src/messaging/page-link';
import type { StudioErrorCode } from '@/src/shared/errors';
import { VIRTUAL_ID_PREFIX } from '@/src/virtual-camera/selection';
import type { DeviceIdentity } from '@/src/virtual-camera/track';

const INSTALL_KEY = 'installId';

/** Stable per site and different between sites, like the browser's own device ids. */
async function identify(): Promise<DeviceIdentity | null> {
  if (!(await cameraAllowed())) return null;
  let { [INSTALL_KEY]: installId } = await browser.storage.local.get(INSTALL_KEY);
  if (typeof installId !== 'string') {
    installId = crypto.randomUUID();
    await browser.storage.local.set({ [INSTALL_KEY]: installId });
  }
  const hash = async (scope: string) => {
    const bytes = new TextEncoder().encode(`${installId}|${location.origin}|${scope}`);
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
  };
  const device = await hash('device');
  return {
    deviceId: VIRTUAL_ID_PREFIX + device.slice(VIRTUAL_ID_PREFIX.length),
    groupId: await hash('group'),
  };
}

const cameraPermission = () => navigator.permissions.query({ name: 'camera' as PermissionName });

/**
 * Enforced here because the page can tamper with its own script. Only a site the user already
 * trusts with a camera may see or open this one: the scripts run in every page, so anything less
 * would let any site watch, or recognise the user by the camera's id.
 */
const cameraAllowed = async () => (await cameraPermission()).state === 'granted';

const refuse = (page: MessagePort, code: StudioErrorCode) =>
  page.postMessage({ type: 'error', code } satisfies ConsumerEvent);

async function consume(page: MessagePort): Promise<void> {
  const permission = await cameraPermission();
  if (!(await cameraAllowed().catch(() => false))) return refuse(page, 'permission-denied');
  const stop = relay(page);
  // Only a block cuts the feed. A one-time grant can return to `prompt` during a call, because
  // Chrome does not know that the virtual camera is in use.
  permission.addEventListener('change', () => {
    if (permission.state !== 'denied') return;
    refuse(page, 'permission-denied');
    stop();
  });
}

/** Returns a function that cuts the feed. */
function relay(page: MessagePort): () => void {
  const channel = openEngineChannel();
  const stop = () => {
    channel.close();
    page.close();
  };
  channel.onEvent((event: ConsumerEvent) => page.postMessage(event));
  page.onmessage = ({ data }) => {
    // Passed on as it came. The engine validates everything it receives.
    channel.send(data);
    if (data?.type === 'close') stop();
  };
  return stop;
}

export default defineUnlistedScript(() => {
  window.addEventListener('message', (event) => {
    const port = event.ports[0];
    if (event.source !== window || !port || !isPageLink(event.data)) return;
    // Added before any page script, so the page never sees this message.
    event.stopImmediatePropagation();
    if (event.data.kind === 'consume') void consume(port);
    else {
      identify().then(
        (identity) => port.postMessage(identity),
        () => port.postMessage(null),
      );
    }
  });
});

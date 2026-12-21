import { browser } from 'wxt/browser';
import { type ConsumerEvent, consumerRequestSchema } from '@/src/messaging/consumer-protocol';
import { openEngineChannel } from '@/src/messaging/engine-channel';
import { isPageLink } from '@/src/messaging/page-link';
import type { DeviceIdentity } from '@/src/virtual-camera/track';

const INSTALL_KEY = 'installId';

/** Stable per site and different between sites, like the browser's own device ids. */
async function identify(): Promise<DeviceIdentity> {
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
  return { deviceId: await hash('device'), groupId: await hash('group') };
}

function relay(page: MessagePort): void {
  const channel = openEngineChannel();
  channel.onEvent((event: ConsumerEvent) => page.postMessage(event));
  page.onmessage = ({ data }) => {
    const request = consumerRequestSchema.safeParse(data);
    if (!request.success) return;
    channel.send(request.data);
    if (request.data.type === 'close') {
      channel.close();
      page.close();
    }
  };
}

export default defineUnlistedScript(() => {
  window.addEventListener('message', (event) => {
    const port = event.ports[0];
    if (event.source !== window || !port || !isPageLink(event.data)) return;
    // Registered before any page script, so the page never sees this message.
    event.stopImmediatePropagation();
    if (event.data.kind === 'consume') relay(port);
    else {
      identify().then(
        (identity) => port.postMessage(identity),
        () => port.postMessage(null),
      );
    }
  });
});

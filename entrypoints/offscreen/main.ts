import { browser } from 'wxt/browser';
import { Engine } from '@/src/engine/engine';
import { revokeSiteSchema } from '@/src/messaging/background-client';

const engine = new Engine(location.origin);
browser.runtime.onMessage.addListener((message, sender) => {
  const request = revokeSiteSchema.safeParse(message);
  if (request.success && sender.id === browser.runtime.id && !sender.tab) {
    engine.revoke(request.data.match);
  }
});
browser.runtime.onConnect.addListener((port) => engine.connect(port));

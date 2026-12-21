import { browser } from 'wxt/browser';
import { backgroundRequestSchema } from '@/src/messaging/background-client';
import { isAllowedOrigin, SITES } from '@/src/shared/sites';

export default defineBackground(() => {
  let engineReady: Promise<void> | undefined;

  const engineExists = async () => {
    const contexts = await browser.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] });
    return contexts.length > 0;
  };

  /** Concurrent callers share one creation: Chrome allows a single offscreen document. */
  const ensureEngine = () => {
    engineReady ??= (async () => {
      if (await engineExists()) return;
      await browser.offscreen.createDocument({
        url: 'offscreen.html',
        reasons: ['WEB_RTC', 'USER_MEDIA', 'DISPLAY_MEDIA'],
        justification: 'Processa a câmera virtual enquanto o estúdio está fechado.',
      });
    })().finally(() => {
      engineReady = undefined;
    });
    return engineReady;
  };

  let syncing = Promise.resolve();
  const syncSites = () => {
    syncing = syncing.then(async () => {
      const registered = new Set(
        (await browser.scripting.getRegisteredContentScripts()).map((script) => script.id),
      );
      for (const site of SITES) {
        const allowed = await browser.permissions.contains({ origins: [site.match] });
        const ids = [`${site.id}-bridge`, `${site.id}-camera`];
        const present = ids.filter((id) => registered.has(id));
        if (!allowed && present.length > 0) {
          await browser.scripting.unregisterContentScripts({ ids: present });
        }
        if (allowed && present.length === 0) {
          const shared = { matches: [site.match], runAt: 'document_start' as const };
          await browser.scripting.registerContentScripts([
            { ...shared, id: `${site.id}-bridge`, js: ['page-bridge.js'], world: 'ISOLATED' },
            { ...shared, id: `${site.id}-camera`, js: ['page-camera.js'], world: 'MAIN' },
          ]);
        }
      }
    });
    return syncing;
  };

  browser.runtime.onInstalled.addListener(syncSites);
  browser.runtime.onStartup.addListener(syncSites);
  browser.permissions.onAdded.addListener(syncSites);
  browser.permissions.onRemoved.addListener(syncSites);

  browser.action.onClicked.addListener(async () => {
    await browser.tabs.create({ url: browser.runtime.getURL('/studio.html') });
  });

  browser.runtime.onMessage.addListener((message, sender, respond) => {
    const request = backgroundRequestSchema.safeParse(message);
    if (!request.success || sender.id !== browser.runtime.id) return false;
    const own = sender.origin === location.origin;
    if (request.data.type === 'close-engine' && own) {
      void browser.offscreen.closeDocument().catch(() => {});
      return false;
    }
    if (request.data.type === 'ensure-engine' && (own || isAllowedOrigin(sender.origin))) {
      ensureEngine().then(
        () => respond(true),
        () => respond(false),
      );
      return true;
    }
    return false;
  });
});

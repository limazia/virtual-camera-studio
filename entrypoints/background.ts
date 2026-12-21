import { browser } from 'wxt/browser';
import { backgroundRequestSchema, type RevokeSite } from '@/src/messaging/background-client';
import { SITES, siteOf } from '@/src/shared/sites';
import { loadSavedState } from '@/src/storage/saved-state';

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
      // The engine has no access to storage, so it receives the saved state in its address.
      const saved = encodeURIComponent(JSON.stringify(await loadSavedState()));
      await browser.offscreen.createDocument({
        url: `offscreen.html#${saved}`,
        reasons: ['WEB_RTC', 'USER_MEDIA', 'DISPLAY_MEDIA'],
        justification: 'Processa a câmera virtual enquanto o estúdio está fechado.',
      });
    })().finally(() => {
      engineReady = undefined;
    });
    return engineReady;
  };

  /** Site access is read each time, because the user can withdraw it while a page is open. */
  const ensureEngineFor = async (own: boolean, origin: string | undefined) => {
    const site = siteOf(origin);
    const allowed =
      own || (site && (await browser.permissions.contains({ origins: [site.match] })));
    if (!allowed) return false;
    await ensureEngine();
    return true;
  };

  const registerSites = async () => {
    const registered = new Set(
      (await browser.scripting.getRegisteredContentScripts()).map((script) => script.id),
    );
    for (const site of SITES) {
      const allowed = await browser.permissions.contains({ origins: [site.match] });
      const shared = { matches: [site.match], runAt: 'document_start' as const };
      const scripts = [
        { ...shared, id: `${site.id}-bridge`, js: ['page-bridge.js'], world: 'ISOLATED' as const },
        { ...shared, id: `${site.id}-camera`, js: ['page-camera.js'], world: 'MAIN' as const },
      ];
      const missing = scripts.filter(({ id }) => !registered.has(id));
      const present = scripts.filter(({ id }) => registered.has(id));
      if (allowed && missing.length > 0) {
        await browser.scripting.registerContentScripts(missing);
      }
      if (!allowed && present.length > 0) {
        await browser.scripting.unregisterContentScripts({ ids: present.map(({ id }) => id) });
      }
    }
    return true;
  };

  let syncing: Promise<boolean> = Promise.resolve(true);
  /** Runs one at a time. A failed run reports false and does not block the next one. */
  const syncSites = () => {
    syncing = syncing.then(registerSites).catch((error: unknown) => {
      console.error('Could not register site scripts', error);
      return false;
    });
    return syncing;
  };

  const revokeSites = async (matches: string[]) => {
    if (!(await engineExists())) return;
    const access = await Promise.all(
      SITES.map(({ match }) => browser.permissions.contains({ origins: [match] })),
    );
    const othersLeft = access.includes(true);
    for (const match of matches) {
      await browser.runtime
        .sendMessage({
          target: 'engine',
          type: 'revoke-site',
          match,
          othersLeft,
        } satisfies RevokeSite)
        .catch(() => {});
    }
  };

  browser.runtime.onInstalled.addListener(syncSites);
  browser.runtime.onStartup.addListener(syncSites);
  browser.permissions.onAdded.addListener(syncSites);
  browser.permissions.onRemoved.addListener(({ origins }) => {
    void syncSites();
    void revokeSites(origins ?? []);
  });

  void browser.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });

  browser.runtime.onMessage.addListener((message, sender, respond) => {
    const request = backgroundRequestSchema.safeParse(message);
    if (!request.success || sender.id !== browser.runtime.id) return false;
    const own = sender.origin === location.origin;
    if (request.data.type === 'close-engine' && own) {
      void browser.offscreen.closeDocument().catch(() => {});
      return false;
    }
    if (request.data.type === 'sync-sites' && own) {
      syncSites().then(respond);
      return true;
    }
    if (request.data.type === 'ensure-engine') {
      ensureEngineFor(own, sender.origin).then(respond, () => respond(false));
      return true;
    }
    return false;
  });
});

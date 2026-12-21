import { browser } from 'wxt/browser';
import { backgroundRequestSchema, type SetSites } from '@/src/messaging/background-client';
import { isAllowed } from '@/src/shared/sites';
import { loadSavedState } from '@/src/storage/saved-state';

export default defineBackground(() => {
  let engineReady: Promise<void> | undefined;

  const engineExists = async () => {
    const contexts = await browser.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] });
    return contexts.length > 0;
  };

  /** The browser is the only record of which sites the user activated. */
  const activatedSites = async () => (await browser.permissions.getAll()).origins ?? [];

  /** Concurrent callers share one creation: Chrome allows a single offscreen document. */
  const ensureEngine = () => {
    engineReady ??= (async () => {
      if (await engineExists()) return;
      // The engine has no access to storage, so it receives the saved state in its address.
      const seed = { saved: await loadSavedState(), sites: await activatedSites() };
      await browser.offscreen.createDocument({
        url: `offscreen.html#${encodeURIComponent(JSON.stringify(seed))}`,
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
    const allowed = own || isAllowed(await activatedSites(), origin);
    if (!allowed) return false;
    await ensureEngine();
    return true;
  };

  /** Keeps one pair of scripts, which run only in the sites the user activated. */
  const registerSites = async () => {
    const matches = await activatedSites();
    const present = await browser.scripting.getRegisteredContentScripts();
    // Calls often run in a frame inside the site's page.
    const shared = { matches, runAt: 'document_start' as const, allFrames: true };
    const scripts = [
      { ...shared, id: 'bridge', js: ['page-bridge.js'], world: 'ISOLATED' as const },
      { ...shared, id: 'camera', js: ['page-camera.js'], world: 'MAIN' as const },
    ];
    const ids = scripts.map(({ id }) => id);
    // Also clears the scripts registered by earlier versions.
    const stale = present.filter(({ id }) => matches.length === 0 || !ids.includes(id));
    if (stale.length > 0) {
      await browser.scripting.unregisterContentScripts({ ids: stale.map(({ id }) => id) });
    }
    if (matches.length === 0) return true;
    const known = new Set(present.map(({ id }) => id));
    const [current, missing] = [true, false].map((is) =>
      scripts.filter(({ id }) => known.has(id) === is),
    );
    if (current?.length) await browser.scripting.updateContentScripts(current);
    if (missing?.length) await browser.scripting.registerContentScripts(missing);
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

  const informEngine = async () => {
    if (!(await engineExists())) return;
    const origins = await activatedSites();
    await browser.runtime
      .sendMessage({ target: 'engine', type: 'set-sites', origins } satisfies SetSites)
      .catch(() => {});
  };

  const onSitesChanged = () => {
    void syncSites();
    void informEngine();
  };

  browser.runtime.onInstalled.addListener(syncSites);
  browser.runtime.onStartup.addListener(syncSites);
  browser.permissions.onAdded.addListener(onSitesChanged);
  browser.permissions.onRemoved.addListener(onSitesChanged);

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

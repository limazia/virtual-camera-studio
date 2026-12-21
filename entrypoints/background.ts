import { browser } from 'wxt/browser';
import { backgroundRequestSchema, type SetSites } from '@/src/messaging/background-protocol';
import { isAllowed } from '@/src/shared/sites';
import { loadSavedState } from '@/src/storage/saved-state';

export default defineBackground(() => {
  let engineReady: Promise<void> | undefined;

  const engineExists = async () => {
    const contexts = await browser.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] });
    return contexts.length > 0;
  };

  /** Every site, unless the user narrowed the extension's access in the browser. */
  const allowedSites = async () => (await browser.permissions.getAll()).origins ?? [];

  /** Concurrent callers share one creation: Chrome allows a single offscreen document. */
  const ensureEngine = () => {
    engineReady ??= (async () => {
      if (await engineExists()) return;
      // The engine has no access to storage, so it receives the saved state in its address.
      const seed = { saved: await loadSavedState(), sites: await allowedSites() };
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
    const allowed = own || isAllowed(await allowedSites(), origin);
    if (!allowed) return false;
    await ensureEngine();
    return true;
  };

  const informEngine = async () => {
    if (!(await engineExists())) return;
    const origins = await allowedSites();
    await browser.runtime
      .sendMessage({ target: 'engine', type: 'set-sites', origins } satisfies SetSites)
      .catch(() => {});
  };

  browser.permissions.onAdded.addListener(informEngine);
  browser.permissions.onRemoved.addListener(informEngine);

  void browser.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });

  browser.runtime.onMessage.addListener((message, sender, respond) => {
    const request = backgroundRequestSchema.safeParse(message);
    if (!request.success || sender.id !== browser.runtime.id) return false;
    const own = sender.origin === location.origin;
    if (request.data.type === 'close-engine' && own) {
      void browser.offscreen.closeDocument().catch(() => {});
      return false;
    }
    if (request.data.type === 'ensure-engine') {
      ensureEngineFor(own, sender.origin).then(respond, () => respond(false));
      return true;
    }
    return false;
  });
});

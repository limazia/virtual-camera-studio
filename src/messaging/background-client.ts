import { browser } from 'wxt/browser';

// Loaded by the bridge in every page, so it must stay small: no schemas here.
export type BackgroundRequest = 'ensure-engine' | 'close-engine';

const request = (type: BackgroundRequest): Promise<unknown> =>
  browser.runtime.sendMessage({ target: 'background', type });

export const ensureEngine = () => request('ensure-engine');
export const closeEngine = () => request('close-engine');

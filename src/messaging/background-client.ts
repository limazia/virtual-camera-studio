import { browser } from 'wxt/browser';
import { z } from './zod';

export const backgroundRequestSchema = z.object({
  target: z.literal('background'),
  type: z.enum(['ensure-engine', 'close-engine', 'sync-sites']),
});
export type BackgroundRequest = z.infer<typeof backgroundRequestSchema>;

const request = (type: BackgroundRequest['type']): Promise<unknown> =>
  browser.runtime.sendMessage({ target: 'background', type } satisfies BackgroundRequest);

export const ensureEngine = () => request('ensure-engine');
/** Resolves true once the scripts of every activated site are registered. */
export const syncSites = () => request('sync-sites');
export const closeEngine = () => request('close-engine');

/** Tells the engine which sites may use the camera now. */
export const setSitesSchema = z.object({
  target: z.literal('engine'),
  type: z.literal('set-sites'),
  origins: z.array(z.string()),
});
export type SetSites = z.infer<typeof setSitesSchema>;

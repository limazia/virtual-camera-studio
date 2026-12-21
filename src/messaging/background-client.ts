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

export const revokeSiteSchema = z.object({
  target: z.literal('engine'),
  type: z.literal('revoke-site'),
  match: z.string(),
  /** Another site can still use the camera. */
  othersLeft: z.boolean(),
});
export type RevokeSite = z.infer<typeof revokeSiteSchema>;

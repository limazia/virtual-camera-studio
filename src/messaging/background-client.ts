import { browser } from 'wxt/browser';
import { z } from './zod';

export const backgroundRequestSchema = z.object({
  target: z.literal('background'),
  type: z.enum(['ensure-engine', 'close-engine']),
});
export type BackgroundRequest = z.infer<typeof backgroundRequestSchema>;

const request = (type: BackgroundRequest['type']): Promise<unknown> =>
  browser.runtime.sendMessage({ target: 'background', type } satisfies BackgroundRequest);

export const ensureEngine = () => request('ensure-engine');
export const closeEngine = () => request('close-engine');

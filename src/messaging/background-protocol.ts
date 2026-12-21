import type { BackgroundRequest } from './background-client';
import { z } from './zod';

export const backgroundRequestSchema = z.object({
  target: z.literal('background'),
  type: z.enum(['ensure-engine', 'close-engine'] satisfies BackgroundRequest[]),
});

/** Tells the engine which sites may use the camera now. */
export const setSitesSchema = z.object({
  target: z.literal('engine'),
  type: z.literal('set-sites'),
  origins: z.array(z.string()),
});
export type SetSites = z.infer<typeof setSitesSchema>;

import { MAX_DIMENSION, type OutputSettings } from '../shared/constants';
import type { StudioErrorCode } from '../shared/errors';
import { z } from './zod';

const dimension = z.number().finite().positive().max(MAX_DIMENSION).optional();
const requestedSizeSchema = z.object({
  width: dimension,
  height: dimension,
  frameRate: dimension,
});

const candidateSchema = z.object({
  candidate: z.string().max(4096),
  sdpMid: z.string().max(64).nullish(),
  sdpMLineIndex: z.number().int().min(0).max(64).nullish(),
  usernameFragment: z.string().max(256).nullish(),
});

/** Everything a consumer (a site or a preview) may ask. Pages are untrusted. */
export const consumerRequestSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('open'), size: requestedSizeSchema }),
  z.object({ type: z.literal('answer'), sdp: z.string().max(64 * 1024) }),
  z.object({ type: z.literal('candidate'), candidate: candidateSchema }),
  z.object({ type: z.literal('resize'), size: requestedSizeSchema }),
  z.object({ type: z.literal('close') }),
]);

export type RequestedSize = z.infer<typeof requestedSizeSchema>;
export type IceCandidate = z.infer<typeof candidateSchema>;
export type ConsumerRequest = z.infer<typeof consumerRequestSchema>;

export type ConsumerEvent =
  | { type: 'offer'; sdp: string; output: OutputSettings }
  | { type: 'candidate'; candidate: IceCandidate }
  | { type: 'output'; output: OutputSettings }
  | { type: 'error'; code: StudioErrorCode };

export interface ConsumerChannel {
  send(request: ConsumerRequest): void;
  onEvent(listener: (event: ConsumerEvent) => void): void;
  close(): void;
}

export const CONSUMER_PORT = 'consumer';

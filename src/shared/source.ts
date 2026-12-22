import { z } from '../messaging/zod';
import type { StudioErrorCode } from './errors';

export const MAX_TEXT_LENGTH = 120;
export const colorSchema = z.string().regex(/^#[0-9a-f]{6}$/i);

export const sourceSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('webcam'), deviceId: z.string().min(1).max(256) }),
  z.object({ kind: z.literal('screen') }),
  z.object({ kind: z.literal('window') }),
  z.object({
    kind: z.literal('text'),
    text: z.string().max(MAX_TEXT_LENGTH),
    color: colorSchema,
    background: colorSchema,
  }),
  z.object({ kind: z.literal('pattern') }),
]);
/** Sources that fit in a message. */
export type Source = z.infer<typeof sourceSchema>;
export type TextSource = Extract<Source, { kind: 'text' }>;

/** Stands for the picture kept in storage, which a message cannot carry. */
const savedImageSchema = z.object({ kind: z.literal('image'), name: z.string() });
export const savedSourceSchema = z.union([sourceSchema, savedImageSchema]);
export type SavedSource = z.infer<typeof savedSourceSchema>;

/** Sources that carry a file and only exist while the engine runs. */
export interface FileSource {
  kind: 'video' | 'image';
  file: File;
}
export type SourceRequest = Source | FileSource;
export type SourceKind = SourceRequest['kind'];

export interface FailedSwitch {
  kind: SourceKind;
  code: StudioErrorCode;
}

/** What the interface needs to know about the current source. */
export type SourceSummary = Source | { kind: FileSource['kind']; name: string };

export const summarize = (source: SourceRequest): SourceSummary =>
  'file' in source ? { kind: source.kind, name: source.file.name } : source;

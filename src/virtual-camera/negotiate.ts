import type { RequestedSize } from '../messaging/consumer-protocol';
import type { OutputSettings } from '../shared/constants';

export interface NegotiatedOutput extends OutputSettings {
  scaleDownBy: number;
}

/** A page may ask for less than the studio output, never for more. */
export function negotiateOutput(
  output: OutputSettings,
  requested: RequestedSize,
): NegotiatedOutput {
  const scaleDownBy = Math.max(
    1,
    Math.min(
      output.width / (requested.width ?? 1),
      output.height / (requested.height ?? 1),
      // No size requested on either axis: keep the studio size.
      requested.width === undefined && requested.height === undefined
        ? 1
        : Number.POSITIVE_INFINITY,
    ),
  );
  return {
    width: Math.round(output.width / scaleDownBy),
    height: Math.round(output.height / scaleDownBy),
    frameRate: Math.min(output.frameRate, requested.frameRate ?? output.frameRate),
    scaleDownBy,
  };
}

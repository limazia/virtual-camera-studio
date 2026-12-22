import type { Look } from '../shared/settings';

export interface Size {
  width: number;
  height: number;
}

/** The output as seen by the source, before it is rotated into place. */
export const rotatedBox = ({ width, height }: Size, rotation: Look['rotation']): Size =>
  rotation % 180 === 0 ? { width, height } : { width: height, height: width };

/** Cover fills the box and crops the excess. Contain shows everything and leaves bars. */
export function fitSize(source: Size, box: Size, fit: Look['fit']): Size {
  const pick = fit === 'cover' ? Math.max : Math.min;
  const scale = pick(box.width / source.width, box.height / source.height);
  return { width: source.width * scale, height: source.height * scale };
}

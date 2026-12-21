export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Fills the output without distortion, cropping whatever does not fit. */
export function coverRect(
  width: number,
  height: number,
  outWidth: number,
  outHeight: number,
): Rect {
  const scale = Math.max(outWidth / width, outHeight / height);
  const drawn = { width: width * scale, height: height * scale };
  return { x: (outWidth - drawn.width) / 2, y: (outHeight - drawn.height) / 2, ...drawn };
}

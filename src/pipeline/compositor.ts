import type { Look } from '../shared/settings';
import { fitSize, rotatedBox } from './geometry';
import { drawTestPattern, drawText } from './scenes';
import type { StillPicture } from './worker-protocol';

type Context = OffscreenCanvasRenderingContext2D;

function filterOf({ brightness, contrast, saturation }: Look): string {
  if (brightness === 100 && contrast === 100 && saturation === 100) return 'none';
  return `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturation}%)`;
}

/** Draws the source with the user's adjustments. */
export function drawSource(
  ctx: Context,
  picture: StillPicture | VideoFrame,
  look: Look,
  index: number,
): void {
  const output = { width: ctx.canvas.width, height: ctx.canvas.height };
  const box = rotatedBox(output, look.rotation);
  ctx.save();
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, output.width, output.height);
  ctx.filter = filterOf(look);
  ctx.translate(output.width / 2, output.height / 2);
  if (look.mirror) ctx.scale(-1, 1);
  ctx.rotate((look.rotation * Math.PI) / 180);

  if (picture instanceof VideoFrame || picture.kind === 'image') {
    const [image, width, height] =
      picture instanceof VideoFrame
        ? [picture, picture.displayWidth, picture.displayHeight]
        : [picture.bitmap, picture.bitmap.width, picture.bitmap.height];
    const size = fitSize({ width, height }, box, look.fit);
    ctx.drawImage(image, -size.width / 2, -size.height / 2, size.width, size.height);
  } else {
    ctx.translate(-box.width / 2, -box.height / 2);
    if (picture.kind === 'pattern') drawTestPattern(ctx, box, index, new Date());
    else drawText(ctx, box, picture);
  }
  ctx.restore();
}

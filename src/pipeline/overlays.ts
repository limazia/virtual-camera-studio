import type { ImageOverlay, Overlay, TextOverlay } from '../shared/overlay';
import { fitSize, type Size } from './geometry';
import { wrap } from './text';

type Context = OffscreenCanvasRenderingContext2D;
/** Enough of a canvas to measure text, so the interface can place its handles too. */
export type Measurer = Pick<Context, 'font' | 'measureText'>;

/** Letter height of the largest text, as a fraction of the shorter side of the output. */
const LARGEST_LETTER = 0.4;
const LINE_HEIGHT = 1.25;
const PADDING = 0.35;
const MAX_LINE_WIDTH = 0.9;

function layOut(ctx: Measurer, overlay: TextOverlay, output: Size) {
  const letter = (overlay.size / 100) * LARGEST_LETTER * Math.min(output.width, output.height);
  const padding = letter * PADDING;
  const font = `600 ${letter}px system-ui, sans-serif`;
  ctx.font = font;
  const lines = wrap(ctx, overlay.text.trim(), output.width * MAX_LINE_WIDTH - padding * 2);
  const widest = Math.max(...lines.map((line) => ctx.measureText(line).width));
  const lineHeight = letter * LINE_HEIGHT;
  return {
    font,
    lines,
    lineHeight,
    corner: padding / 2,
    width: widest + padding * 2,
    height: lines.length * lineHeight + padding,
  };
}

const imageSize = ({ aspect, size }: ImageOverlay, output: Size): Size =>
  fitSize(
    { width: aspect, height: 1 },
    { width: (output.width * size) / 100, height: (output.height * size) / 100 },
    'contain',
  );

/** Space an overlay takes on the output, in pixels, around its centre. */
export function overlaySize(ctx: Measurer, overlay: Overlay, output: Size): Size {
  if (overlay.kind === 'image') return imageSize(overlay, output);
  const { width, height } = layOut(ctx, overlay, output);
  return { width, height };
}

function drawTextOverlay(ctx: Context, overlay: TextOverlay, output: Size): void {
  if (overlay.text.trim() === '') return;
  const { font, lines, lineHeight, corner, width, height } = layOut(ctx, overlay, output);
  if (overlay.background) {
    ctx.fillStyle = overlay.background;
    ctx.beginPath();
    ctx.roundRect(-width / 2, -height / 2, width, height, corner);
    ctx.fill();
  }
  ctx.font = font;
  ctx.fillStyle = overlay.color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  lines.forEach((line, i) => {
    ctx.fillText(line, 0, (i - (lines.length - 1) / 2) * lineHeight);
  });
}

/** Draws over the finished source, which the user's adjustments no longer reach. */
export function drawOverlays(
  ctx: Context,
  overlays: readonly Overlay[],
  pictureOf: (id: string) => CanvasImageSource | undefined,
): void {
  const output = { width: ctx.canvas.width, height: ctx.canvas.height };
  for (const overlay of overlays) {
    if (!overlay.visible) continue;
    ctx.save();
    ctx.globalAlpha = overlay.opacity / 100;
    ctx.translate(overlay.x * output.width, overlay.y * output.height);
    if (overlay.kind === 'text') drawTextOverlay(ctx, overlay, output);
    else {
      const picture = pictureOf(overlay.id);
      const { width, height } = imageSize(overlay, output);
      if (picture) ctx.drawImage(picture, -width / 2, -height / 2, width, height);
    }
    ctx.restore();
  }
}

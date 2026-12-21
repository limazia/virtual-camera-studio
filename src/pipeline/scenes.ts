import type { TextSource } from '../shared/source';

type Context = OffscreenCanvasRenderingContext2D;

const BARS = ['#c9c9c9', '#c4c12f', '#2fc1c1', '#2fc14a', '#c12fc1', '#c1392f', '#2f43c1'];
const INK = '#16181b';

export function drawTestPattern(
  ctx: Context,
  { width, height }: { width: number; height: number },
  index: number,
  now: Date,
): void {
  const barWidth = width / BARS.length;
  BARS.forEach((color, i) => {
    ctx.fillStyle = color;
    ctx.fillRect(Math.floor(i * barWidth), 0, Math.ceil(barWidth), height);
  });
  const top = Math.round(height * 0.66);
  ctx.fillStyle = INK;
  ctx.fillRect(0, top, width, height - top);
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `600 ${Math.round(height * 0.13)}px ui-monospace, monospace`;
  ctx.fillText(now.toLocaleTimeString('pt-BR'), width / 2, height * 0.8);
  ctx.font = `${Math.round(height * 0.035)}px ui-monospace, monospace`;
  ctx.fillText(`quadro ${index}`, width / 2, height * 0.91);
  const marker = width * 0.05;
  ctx.fillRect((index * width * 0.005) % (width - marker), height * 0.96, marker, height * 0.02);
  drawTimeCode(ctx, width, height, now);
}

/** The time in milliseconds as 16 black or white cells, so the test page can measure delay. */
function drawTimeCode(ctx: Context, width: number, height: number, now: Date): void {
  const cell = width / 16;
  for (let bit = 0; bit < 16; bit++) {
    ctx.fillStyle = (now.getTime() >> bit) & 1 ? '#fff' : '#000';
    ctx.fillRect(Math.floor(bit * cell), 0, Math.ceil(cell), Math.ceil(height * 0.05));
  }
}

export function drawCard(ctx: Context, text: string): void {
  const { width, height } = ctx.canvas;
  ctx.fillStyle = INK;
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#e8e9eb';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `600 ${Math.round(height * 0.07)}px system-ui, sans-serif`;
  ctx.fillText(text, width / 2, height / 2);
}

function wrap(ctx: Context, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    const longer = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(longer).width > maxWidth) {
      lines.push(line);
      line = word;
    } else line = longer;
  }
  return [...lines, line];
}

/** Uses the largest size at which the whole message fits. */
export function drawText(
  ctx: Context,
  { width, height }: { width: number; height: number },
  { text, color, background }: TextSource,
): void {
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const maxWidth = width * 0.86;
  let size = Math.round(Math.min(width, height) * 0.13);
  let lines: string[] = [];
  for (; size > 8; size = Math.floor(size * 0.9)) {
    ctx.font = `600 ${size}px system-ui, sans-serif`;
    lines = wrap(ctx, text, maxWidth);
    const widest = Math.max(...lines.map((line) => ctx.measureText(line).width));
    if (widest <= maxWidth && lines.length * size * 1.25 <= height * 0.86) break;
  }
  const lineHeight = size * 1.25;
  const top = height / 2 - ((lines.length - 1) * lineHeight) / 2;
  lines.forEach((line, i) => {
    ctx.fillText(line, width / 2, top + i * lineHeight);
  });
}

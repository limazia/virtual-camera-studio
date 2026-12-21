type Context = OffscreenCanvasRenderingContext2D;

const BARS = ['#c9c9c9', '#c4c12f', '#2fc1c1', '#2fc14a', '#c12fc1', '#c1392f', '#2f43c1'];
const INK = '#16181b';

export function drawTestPattern(ctx: Context, index: number, now: Date): void {
  const { width, height } = ctx.canvas;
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

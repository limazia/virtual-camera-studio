type Measurer = Pick<OffscreenCanvasRenderingContext2D, 'measureText'>;

/** Breaks a message between words so that each line fits. A single long word stays whole. */
export function wrap(ctx: Measurer, text: string, maxWidth: number): string[] {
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

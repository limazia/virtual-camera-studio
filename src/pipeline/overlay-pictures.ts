import { readBitmap } from '../shared/bitmap';
import { Animation } from './animation';

/** Overlays rarely cover the whole output, so this stays sharp at 1080p. */
const MAX_SIDE = 1920;

export interface OverlayPicture {
  at(nowMs: number): CanvasImageSource | undefined;
  close(): void;
}

type Open = (file: Blob) => Promise<OverlayPicture>;

const report = (error: unknown) => console.error('Overlay failed', error);

async function openAnimation(file: Blob): Promise<OverlayPicture | null> {
  if (!(await ImageDecoder.isTypeSupported(file.type))) return null;
  const decoder = new ImageDecoder({ data: await file.arrayBuffer(), type: file.type });
  try {
    // The number of frames is only known after both.
    await Promise.all([decoder.tracks.ready, decoder.completed]);
    const count = decoder.tracks.selectedTrack?.frameCount ?? 1;
    if (count > 1) {
      const decode = async (frameIndex: number) => (await decoder.decode({ frameIndex })).image;
      const animation = new Animation(decode, count, report);
      return {
        at: (nowMs) => animation.at(nowMs),
        close: () => {
          animation.close();
          decoder.close();
        },
      };
    }
  } catch {
    // The still picture may be readable anyway.
  }
  decoder.close();
  return null;
}

async function openPicture(file: Blob): Promise<OverlayPicture> {
  const animation = await openAnimation(file);
  if (animation) return animation;
  const bitmap = await readBitmap(file, MAX_SIDE);
  return { at: () => bitmap, close: () => bitmap.close() };
}

/** Owns the decoded picture of every overlay in use. */
export class OverlayPictures {
  private readonly pictures = new Map<string, OverlayPicture>();
  private wanted: ReadonlySet<string> = new Set();

  constructor(private readonly open: Open = openPicture) {}

  /** Closes the pictures of overlays that no longer exist. */
  keep(ids: readonly string[]): void {
    this.wanted = new Set(ids);
    for (const [id, picture] of this.pictures) {
      if (this.wanted.has(id)) continue;
      picture.close();
      this.pictures.delete(id);
    }
  }

  async load(id: string, file: Blob): Promise<void> {
    try {
      const picture = await this.open(file);
      if (!this.wanted.has(id)) return picture.close();
      this.pictures.get(id)?.close();
      this.pictures.set(id, picture);
    } catch (error) {
      report(error);
    }
  }

  at(id: string, nowMs: number): CanvasImageSource | undefined {
    return this.pictures.get(id)?.at(nowMs);
  }
}

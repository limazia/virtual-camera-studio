import { StudioError, type StudioErrorCode } from '../shared/errors';

export interface WebcamSource {
  kind: 'webcam';
  deviceId: string;
}

export type SourceStatus =
  | { status: 'idle' }
  | { status: 'opening' }
  | { status: 'live'; track: MediaStreamTrack }
  | { status: 'error'; code: StudioErrorCode };

type Open = (source: WebcamSource) => Promise<MediaStreamTrack>;

/** Keeps at most one webcam on, and only while someone needs it. */
export class SourceManager {
  private wanted: string | null = null;
  private track: MediaStreamTrack | undefined;
  private attempt = 0;

  constructor(
    private readonly open: Open,
    private readonly onChange: (status: SourceStatus) => void,
  ) {}

  /** Null turns the webcam off. Repeating the current choice does nothing, even after an error. */
  update(source: WebcamSource | null): void {
    const wanted = source?.deviceId ?? null;
    if (wanted === this.wanted) return;
    this.wanted = wanted;
    this.release();
    if (source) void this.start(source);
    else this.onChange({ status: 'idle' });
  }

  retry(source: WebcamSource): void {
    this.wanted = null;
    this.update(source);
  }

  private async start(source: WebcamSource): Promise<void> {
    const attempt = this.attempt;
    this.onChange({ status: 'opening' });
    try {
      const track = await this.open(source);
      if (attempt !== this.attempt) return track.stop();
      this.track = track;
      track.addEventListener('ended', () => {
        if (attempt !== this.attempt) return;
        this.release();
        this.onChange({ status: 'error', code: 'source-ended' });
      });
      this.onChange({ status: 'live', track });
    } catch (error) {
      if (attempt !== this.attempt) return;
      const code = error instanceof StudioError ? error.code : 'capture-failed';
      this.onChange({ status: 'error', code });
    }
  }

  private release(): void {
    this.attempt++;
    this.track?.stop();
    this.track = undefined;
  }
}

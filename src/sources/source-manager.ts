import type { Picture } from '../pipeline/worker-protocol';
import { StudioError, type StudioErrorCode } from '../shared/errors';
import type { FailedSwitch, SourceKind, SourceRequest } from '../shared/source';
import type { SourceHandle } from './handle';

export interface Demand {
  /** The picture is going to a preview or a site right now. */
  visible: boolean;
  /** The studio is open or the camera is on. */
  held: boolean;
}

export interface SourceView {
  source: SourceRequest | null;
  opening: SourceKind | null;
  error: StudioErrorCode | null;
  handle: SourceHandle | null;
  /** Another source could not be opened, so the current one stayed. */
  failedSwitch: FailedSwitch | null;
}

type Open = (request: SourceRequest, signal: AbortSignal) => Promise<SourceHandle>;

const isCapture = ({ kind }: SourceRequest) => kind === 'screen' || kind === 'window';
const card = (text: string): Picture => ({ kind: 'card', text });

/** Closes a source that was replaced before the pipeline took its picture. */
function discard({ picture, close }: SourceHandle): void {
  close();
  if (picture.kind === 'image') picture.bitmap.close();
}

/**
 * Keeps one source open. The current one stays until its replacement is ready, so the output
 * never goes blank, and nothing keeps recording once its picture is not needed.
 */
export class SourceManager {
  private view: SourceView = {
    source: null,
    opening: null,
    error: null,
    handle: null,
    failedSwitch: null,
  };
  private demand: Demand = { visible: false, held: false };
  private pending: { request: SourceRequest; life: AbortController } | null = null;

  constructor(
    private readonly open: Open,
    private readonly onPicture: (picture: Picture) => void,
    private readonly onChange: (view: SourceView) => void,
  ) {}

  /** Also used to try again: choosing the same source always opens it anew. */
  select(request: SourceRequest): void {
    if (this.wanted(request)) void this.start(request);
    else {
      this.cancelPending();
      this.rest(request);
    }
  }

  /** Ends a screen or window capture. Resuming it needs the browser's picker again. */
  releaseCapture(): void {
    const { source, handle } = this.view;
    if (!handle || !source || !isCapture(source)) return;
    this.replace(null, null, null);
    this.onPicture(card('Escolha uma fonte'));
  }

  retry(): void {
    if (this.view.source) this.select(this.view.source);
  }

  setDemand(demand: Demand): void {
    this.demand = demand;
    if (this.pending && !this.wanted(this.pending.request)) {
      const { request } = this.pending;
      this.cancelPending();
      // A webcam is still the user's choice. It opens once somebody can see it.
      if (!isCapture(request)) this.rest(request);
    }
    const { source, handle, error } = this.view;
    if (!source) return;
    if (handle && !this.wanted(source)) {
      if (isCapture(source)) this.releaseCapture();
      else this.rest(source);
    } else if (!handle && !error && !this.pending && this.wanted(source)) void this.start(source);
  }

  /** Files and drawings use no device, so they stay open while the engine lives. */
  private wanted(request: SourceRequest): boolean {
    if (request.kind === 'webcam') return this.demand.visible;
    return isCapture(request) ? this.demand.held : true;
  }

  private async start(request: SourceRequest): Promise<void> {
    this.pending?.life.abort();
    const life = new AbortController();
    this.pending = { request, life };
    this.publish({ opening: request.kind, failedSwitch: null });
    try {
      const handle = await this.open(request, life.signal);
      if (life.signal.aborted) return discard(handle);
      this.pending = null;
      this.replace(request, handle, null);
      this.onPicture(handle.picture);
      handle.track?.addEventListener('ended', () => {
        if (this.view.handle === handle) this.fail(request, 'source-ended');
      });
      if (handle.player) handle.player.onChange = () => this.publish({});
    } catch (cause) {
      if (life.signal.aborted) return;
      this.pending = null;
      const code = cause instanceof StudioError ? cause.code : 'capture-failed';
      if (code === 'cancelled') {
        this.publish({ opening: null });
        // The current source may have been waiting for the picker to close.
        this.setDemand(this.demand);
      } else if (this.view.handle) {
        this.publish({ opening: null, failedSwitch: { kind: request.kind, code } });
      } else this.fail(request, code);
    }
  }

  /** Selects a source without opening it. */
  private rest(request: SourceRequest): void {
    this.replace(request, null, null);
    this.onPicture(card('Abrindo câmera'));
  }

  private fail(request: SourceRequest, code: StudioErrorCode): void {
    this.replace(request, null, code);
    this.onPicture(card('Fonte interrompida'));
  }

  private cancelPending(): void {
    this.pending?.life.abort();
    this.pending = null;
    this.publish({ opening: null });
  }

  private replace(
    source: SourceRequest | null,
    handle: SourceHandle | null,
    error: StudioErrorCode | null,
  ): void {
    this.view.handle?.close();
    const opening = this.pending?.request.kind ?? null;
    this.publish({ source, handle, error, opening, failedSwitch: null });
  }

  private publish(change: Partial<SourceView>): void {
    this.view = { ...this.view, ...change };
    this.onChange(this.view);
  }
}

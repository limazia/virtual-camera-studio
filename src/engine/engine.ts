import type { Browser } from 'wxt/browser';
import { closeEngine } from '../messaging/background-client';
import { type ConsumerEvent, consumerRequestSchema } from '../messaging/consumer-protocol';
import { CONSUMER_PORT } from '../messaging/page-link';
import {
  type EngineState,
  STUDIO_PORT,
  type StudioCommand,
  type StudioEvent,
  studioCommandSchema,
} from '../messaging/studio-protocol';
import type { PipelineReport, PipelineState } from '../pipeline/worker-protocol';
import { MAX_CONSUMERS } from '../shared/constants';
import { GESTURE_KINDS } from '../shared/gestures';
import type { Overlay } from '../shared/overlay';
import type { SavedState } from '../shared/saved-state';
import { framingOf, type StudioSettings, toOutput } from '../shared/settings';
import { isAllowed } from '../shared/sites';
import { type FileSource, type Source, summarize } from '../shared/source';
import type { SourceHandle } from '../sources/handle';
import { openSource } from '../sources/open';
import { SourceManager, type SourceView } from '../sources/source-manager';
import { deleteOverlayFile, keepOverlayFiles, readOverlayFile } from '../storage/overlay-files';
import {
  deleteSourceImage,
  MAX_SAVED_IMAGE_BYTES,
  putSourceImage,
  readSourceImage,
} from '../storage/source-image';
import { CameraSender } from '../transport/sender';
import { Pipeline } from './pipeline';
import { playSound } from './sounds';

type Port = Browser.runtime.Port;
interface Consumer {
  kind: 'site' | 'preview';
  origin: string;
  sender?: CameraSender;
}

const IDLE_CLOSE_MS = 5000;

/** Owns the pipeline and every connection. The only source of truth for camera state. */
export class Engine {
  private readonly consumers = new Map<Port, Consumer>();
  private readonly studios = new Set<Port>();
  private readonly pipeline: Pipeline;
  private readonly sources: SourceManager;
  private handle: SourceHandle | null = null;
  /** The file on screen, to notice when another one takes its place. */
  private file: FileSource | null = null;
  /** The picture that came from storage, which needs no saving. */
  private restored: File | null = null;
  /** The picture of the last session is still being read, and nothing else was chosen yet. */
  private resuming = false;
  private idleTimer: ReturnType<typeof setTimeout> | undefined;
  private state: EngineState;

  constructor(
    private readonly extensionOrigin: string,
    { settings, source, overlays, gestures }: SavedState,
    /** Match patterns of the sites the browser lets this extension reach. */
    private allowed: readonly string[],
  ) {
    this.state = {
      running: false,
      source: null,
      opening: source?.kind === 'image' ? 'image' : null,
      sourceError: null,
      failedSwitch: null,
      sites: [],
      lostSite: null,
      settings,
      output: toOutput(settings),
      playback: null,
      sourceSize: null,
      savedImage: null,
      overlays,
      missingOverlays: [],
      gestures,
      gestureStatus: 'off',
      lastGesture: null,
      stats: { frameRate: 0, processingMs: 0, dropped: 0 },
    };
    this.pipeline = new Pipeline(this.pipelineState(), (report) => this.onReport(report));
    this.sources = new SourceManager(
      (request, signal) => openSource(request, this.state.output, signal),
      (picture) => this.pipeline.show(picture),
      (view) => this.onSource(view),
    );
    this.resuming = source?.kind === 'image';
    if (source && source.kind !== 'image') this.sources.select(source);
    void this.restoreImage(source?.kind === 'image' ? source.name : null);
    for (const overlay of overlays) void this.loadOverlay(overlay);
    this.scheduleIdleClose();
  }

  connect(port: Port): void {
    const own = port.sender?.origin === this.extensionOrigin;
    if (port.name === STUDIO_PORT && own) this.connectStudio(port);
    else if (port.name === CONSUMER_PORT && (own || isAllowed(this.allowed, port.sender?.origin))) {
      this.connectConsumer(port, own ? 'preview' : 'site');
    } else port.disconnect();
  }

  /** Stops feeding pages the user took away in the browser. No site left stops the camera. */
  setSites(allowed: readonly string[]): void {
    this.allowed = allowed;
    for (const [port, consumer] of this.consumers) {
      if (consumer.kind !== 'site' || isAllowed(allowed, consumer.origin)) continue;
      this.consumers.delete(port);
      consumer.sender?.close();
      port.disconnect();
    }
    if (allowed.length > 0) this.refresh();
    else this.stop();
  }

  openFile(source: FileSource): void {
    this.select(source);
  }

  private select(source: Source | FileSource): void {
    this.resuming = false;
    this.sources.select(source);
  }

  private onReport(report: PipelineReport): void {
    switch (report.type) {
      case 'stats':
        this.state = { ...this.state, stats: report.stats };
        break;
      case 'source-size':
        this.state = { ...this.state, sourceSize: report.size };
        break;
      case 'gesture-status':
        this.state = { ...this.state, gestureStatus: report.status };
        break;
      case 'gesture': {
        const { gestures, lastGesture } = this.state;
        const { gesture } = report;
        playSound(gestures.reactions[gesture].sound, gestures.volume);
        const count = (lastGesture?.count ?? 0) + 1;
        this.state = { ...this.state, lastGesture: { gesture, count } };
      }
    }
    this.broadcast();
  }

  private onSource(view: SourceView): void {
    this.handle = view.handle;
    this.state = {
      ...this.state,
      source: view.source && summarize(view.source),
      opening: view.opening ?? (this.resuming ? 'image' : null),
      sourceError: view.error,
      failedSwitch: view.failedSwitch,
      playback: view.handle?.player?.state ?? null,
    };
    const { source } = view;
    if (source && 'file' in source && view.handle && source.file !== this.file?.file) {
      this.file = source;
      if (source.file !== this.restored) {
        // The framing of the previous file means nothing for this one.
        const { [source.kind]: _previous, ...framing } = this.state.settings.framing;
        this.state = { ...this.state, settings: { ...this.state.settings, framing } };
        if (source.kind === 'image') void this.saveImage(source.file);
      }
    }
    // The pipeline frames each kind of source in its own way.
    this.pipeline.update(this.pipelineState());
    this.broadcast();
  }

  private setSavedImage(savedImage: string | null): void {
    this.state = { ...this.state, savedImage };
    this.broadcast();
  }

  /** Opens the picture of the last session, if it was in use, and offers it otherwise. */
  private async restoreImage(inUse: string | null): Promise<void> {
    const file = await readSourceImage().catch(() => undefined);
    // Another picture was chosen meanwhile, and took its place in storage.
    if (this.file?.kind === 'image') return;
    if (file) {
      this.restored = file;
      this.setSavedImage(file.name);
    }
    if (!this.resuming) return;
    if (file && file.name === inUse) this.select({ kind: 'image', file });
    else {
      this.resuming = false;
      this.state = { ...this.state, opening: null };
      this.broadcast();
    }
  }

  private async saveImage(file: File): Promise<void> {
    this.restored = null;
    this.setSavedImage(null);
    try {
      if (file.size > MAX_SAVED_IMAGE_BYTES) await deleteSourceImage();
      else {
        await putSourceImage(file);
        if (this.file?.kind !== 'image' || this.file.file === file) {
          this.restored = file;
          this.setSavedImage(file.name);
        }
      }
    } catch {
      // Without storage the picture still works until the engine closes.
    }
  }

  private forgetImage(): void {
    this.restored = null;
    this.setSavedImage(null);
    void deleteSourceImage().catch(() => {});
  }

  private connectStudio(port: Port): void {
    this.studios.add(port);
    port.onDisconnect.addListener(() => {
      this.studios.delete(port);
      this.refresh();
    });
    port.onMessage.addListener((message: unknown) => {
      const command = studioCommandSchema.safeParse(message);
      if (command.success) this.run(command.data);
    });
    port.postMessage({ type: 'state', state: this.state } satisfies StudioEvent);
    this.refresh();
  }

  private run(command: StudioCommand): void {
    switch (command.type) {
      case 'start':
        this.state = { ...this.state, running: true };
        this.refresh();
        break;
      case 'stop':
        this.stop();
        break;
      case 'set-source':
        this.select(command.source);
        break;
      case 'retry-source':
        this.sources.retry();
        break;
      case 'reopen-image':
        if (this.restored) this.select({ kind: 'image', file: this.restored });
        break;
      case 'forget-image':
        this.forgetImage();
        break;
      case 'set-settings':
        this.applySettings(command.settings);
        break;
      case 'set-overlays':
        this.setOverlays(command.overlays);
        break;
      case 'set-gestures':
        this.state = { ...this.state, gestures: command.gestures };
        this.refresh();
        break;
      case 'try-gesture':
        this.pipeline.tryGesture(command.gesture);
        break;
      case 'playback':
        this.handle?.player?.control(command.action);
    }
  }

  /** A webcam may stay on for an open preview. A capture always ends here. */
  private stop(): void {
    this.state = { ...this.state, running: false };
    this.sources.releaseCapture();
    this.refresh();
  }

  private applySettings(settings: StudioSettings): void {
    const output = toOutput(settings);
    const previous = this.state.output;
    this.state = { ...this.state, settings, output };
    if (Object.entries(output).some(([key, value]) => previous[key as 'width'] !== value)) {
      for (const { sender } of this.consumers.values()) sender?.setOutput(output);
      this.handle?.adapt?.(output);
    }
    this.refresh();
  }

  private setOverlays(overlays: Overlay[]): void {
    const previous = this.state.overlays;
    const without = (list: Overlay[]) => (overlay: Overlay) =>
      list.every(({ id }) => id !== overlay.id);
    const removed = previous.filter(without(overlays));
    const missingOverlays = this.state.missingOverlays.filter((id) =>
      overlays.some((overlay) => overlay.id === id),
    );
    this.state = { ...this.state, overlays, missingOverlays };
    this.refresh();
    for (const overlay of overlays.filter(without(previous))) void this.loadOverlay(overlay);
    for (const { kind, id } of removed) {
      if (kind === 'image') void deleteOverlayFile(id).catch(() => {});
    }
  }

  private async loadOverlay({ kind, id }: Overlay): Promise<void> {
    if (kind !== 'image') return;
    const file = await readOverlayFile(id).catch(() => undefined);
    if (file) return this.pipeline.loadOverlay(id, file);
    if (this.state.overlays.every((overlay) => overlay.id !== id)) return;
    this.state = { ...this.state, missingOverlays: [...this.state.missingOverlays, id] };
    this.broadcast();
  }

  private connectConsumer(port: Port, kind: Consumer['kind']): void {
    const emit = (event: ConsumerEvent) => {
      if (this.consumers.has(port)) port.postMessage(event);
    };
    if (this.consumers.size >= MAX_CONSUMERS) {
      port.postMessage({ type: 'error', code: 'too-many-consumers' } satisfies ConsumerEvent);
      port.disconnect();
      return;
    }
    const origin = port.sender?.origin ?? '';
    const consumer: Consumer = { kind, origin };
    this.consumers.set(port, consumer);

    const remove = () => {
      if (!this.consumers.delete(port)) return;
      consumer.sender?.close();
      this.refresh();
    };
    const fail = () => {
      emit({ type: 'error', code: 'connection-failed' });
      if (kind === 'site') this.state = { ...this.state, lostSite: origin };
      remove();
      port.disconnect();
    };
    port.onDisconnect.addListener(remove);
    port.onMessage.addListener((message: unknown) => {
      const request = consumerRequestSchema.safeParse(message);
      if (!request.success) return emit({ type: 'error', code: 'invalid-request' });
      if (request.data.type === 'close') {
        remove();
        port.disconnect();
      } else if (request.data.type !== 'open') consumer.sender?.handle(request.data);
      else if (!consumer.sender) {
        const track = kind === 'preview' ? this.pipeline.previewTrack : this.pipeline.programTrack;
        consumer.sender = new CameraSender(track, this.state.output, request.data.size, emit, fail);
        if (kind === 'site') this.state = { ...this.state, lostSite: null };
        this.refresh();
      }
    });
  }

  private refresh(): void {
    const sites = this.connected('site').map(({ origin }) => origin);
    this.state = { ...this.state, sites };
    const { running } = this.state;
    this.sources.setDemand({
      visible: this.count('preview') > 0 || (running && this.count('site') > 0),
      held: running || this.studios.size > 0,
    });
    this.pipeline.update(this.pipelineState());
    this.broadcast();
    this.scheduleIdleClose();
  }

  private pipelineState(): PipelineState {
    const { gestures, source } = this.state;
    const visible = source !== null && GESTURE_KINDS.includes(source.kind);
    return {
      output: this.state.output,
      look: {
        ...this.state.settings,
        framing: framingOf(this.state.settings, this.state.source?.kind),
      },
      overlays: this.state.overlays,
      gestures: gestures.enabled && visible ? gestures : null,
      running: this.state.running,
      previewActive: this.count('preview') > 0,
      programActive: this.count('site') > 0,
    };
  }

  private count(kind: Consumer['kind']): number {
    return this.connected(kind).length;
  }

  private connected(kind: Consumer['kind']): Consumer[] {
    return [...this.consumers.values()].filter((c) => c.kind === kind && c.sender);
  }

  private broadcast(): void {
    for (const port of this.studios) {
      port.postMessage({ type: 'state', state: this.state } satisfies StudioEvent);
    }
  }

  private scheduleIdleClose(): void {
    clearTimeout(this.idleTimer);
    const idle = () => !this.state.running && this.consumers.size === 0 && this.studios.size === 0;
    if (!idle()) return;
    this.idleTimer = setTimeout(async () => {
      if (!idle()) return;
      // An open studio stores a file before its overlay is known here, and would lose it.
      await keepOverlayFiles(this.state.overlays.map(({ id }) => id)).catch(() => {});
      if (idle()) void closeEngine();
    }, IDLE_CLOSE_MS);
  }
}

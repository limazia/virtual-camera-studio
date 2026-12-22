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
import { MAX_CONSUMERS } from '../shared/constants';
import type { Overlay } from '../shared/overlay';
import type { SavedState } from '../shared/saved-state';
import { type StudioSettings, toOutput } from '../shared/settings';
import { isAllowed } from '../shared/sites';
import { type FileSource, summarize } from '../shared/source';
import type { SourceHandle } from '../sources/handle';
import { openSource } from '../sources/open';
import { SourceManager } from '../sources/source-manager';
import { deleteOverlayFile, keepOverlayFiles, readOverlayFile } from '../storage/overlay-files';
import { CameraSender } from '../transport/sender';
import { Pipeline } from './pipeline';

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
  private idleTimer: ReturnType<typeof setTimeout> | undefined;
  private state: EngineState;

  constructor(
    private readonly extensionOrigin: string,
    { settings, source, overlays }: SavedState,
    /** Match patterns of the sites the browser lets this extension reach. */
    private allowed: readonly string[],
  ) {
    this.state = {
      running: false,
      source: null,
      opening: null,
      sourceError: null,
      failedSwitch: null,
      sites: [],
      lostSite: null,
      settings,
      output: toOutput(settings),
      playback: null,
      overlays,
      missingOverlays: [],
      stats: { frameRate: 0, processingMs: 0, dropped: 0 },
    };
    this.pipeline = new Pipeline(this.pipelineState(), (stats) => {
      this.state = { ...this.state, stats };
      this.broadcast();
    });
    this.sources = new SourceManager(
      (request, signal) => openSource(request, this.state.output, signal),
      (picture) => this.pipeline.show(picture),
      (view) => {
        this.handle = view.handle;
        this.state = {
          ...this.state,
          source: view.source && summarize(view.source),
          opening: view.opening,
          sourceError: view.error,
          failedSwitch: view.failedSwitch,
          playback: view.handle?.player?.state ?? null,
        };
        this.broadcast();
      },
    );
    if (source) this.sources.select(source);
    void keepOverlayFiles(overlays.map(({ id }) => id)).catch(() => {});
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
    this.sources.select(source);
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
        this.sources.select(command.source);
        break;
      case 'retry-source':
        this.sources.retry();
        break;
      case 'set-settings':
        this.applySettings(command.settings);
        break;
      case 'set-overlays':
        this.setOverlays(command.overlays);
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

  private pipelineState() {
    return {
      output: this.state.output,
      look: this.state.settings,
      overlays: this.state.overlays,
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
    this.idleTimer = setTimeout(() => {
      if (idle()) void closeEngine();
    }, IDLE_CLOSE_MS);
  }
}

import type { Browser } from 'wxt/browser';
import { closeEngine } from '../messaging/background-client';
import {
  CONSUMER_PORT,
  type ConsumerEvent,
  consumerRequestSchema,
} from '../messaging/consumer-protocol';
import {
  type EngineState,
  type Source,
  STUDIO_PORT,
  type StudioEvent,
  studioCommandSchema,
} from '../messaging/studio-protocol';
import { DEFAULT_OUTPUT, MAX_CONSUMERS } from '../shared/constants';
import { isAllowedOrigin, SITES } from '../shared/sites';
import { SourceManager, type SourceStatus } from '../sources/source-manager';
import { openWebcam } from '../sources/webcam';
import { CameraSender } from '../transport/sender';
import { Pipeline } from './pipeline';
import { checkScreenCapture } from './screen-check';

type Port = Browser.runtime.Port;
interface Consumer {
  kind: 'site' | 'preview';
  sender?: CameraSender;
}

const IDLE_CLOSE_MS = 5000;

/** Owns the pipeline and every connection. The only source of truth for camera state. */
export class Engine {
  private readonly consumers = new Map<Port, Consumer>();
  private readonly studios = new Set<Port>();
  private readonly pipeline: Pipeline;
  private readonly webcam: SourceManager;
  private idleTimer: ReturnType<typeof setTimeout> | undefined;
  private state: EngineState = {
    running: false,
    source: null,
    sourceError: null,
    siteConsumers: 0,
    siteLost: false,
    output: DEFAULT_OUTPUT,
    stats: { frameRate: 0, processingMs: 0, dropped: 0 },
  };

  constructor(private readonly extensionOrigin: string) {
    this.pipeline = new Pipeline(this.pipelineState(), (stats) => {
      this.state = { ...this.state, stats };
      this.broadcast();
    });
    this.webcam = new SourceManager(
      (source) => openWebcam(source, this.state.output),
      (status) => this.showWebcam(status),
    );
    this.scheduleIdleClose();
  }

  connect(port: Port): void {
    const own = port.sender?.origin === this.extensionOrigin;
    if (port.name === STUDIO_PORT && own) this.connectStudio(port);
    else if (port.name === CONSUMER_PORT && (own || isAllowedOrigin(port.sender?.origin))) {
      this.connectConsumer(port, own ? 'preview' : 'site');
    } else port.disconnect();
  }

  /** Stops feeding pages of a site the user has just deactivated. */
  revoke(match: string): void {
    const site = SITES.find((candidate) => candidate.match === match);
    if (!site) return;
    for (const [port, consumer] of this.consumers) {
      if (consumer.kind !== 'site' || !site.accepts(port.sender?.origin ?? '')) continue;
      this.consumers.delete(port);
      consumer.sender?.close();
      port.disconnect();
    }
    this.refresh();
  }

  private connectStudio(port: Port): void {
    this.studios.add(port);
    port.onDisconnect.addListener(() => {
      this.studios.delete(port);
      this.scheduleIdleClose();
    });
    port.onMessage.addListener(async (message: unknown) => {
      const command = studioCommandSchema.safeParse(message);
      if (!command.success) return;
      if (command.data.type === 'check-screen-capture') {
        const result = await checkScreenCapture();
        port.postMessage({ type: 'screen-capture-result', ...result } satisfies StudioEvent);
        return;
      }
      if (command.data.type === 'set-source') this.setSource(command.data.source);
      else this.state = { ...this.state, running: command.data.type === 'start' };
      this.refresh();
    });
    port.postMessage({ type: 'state', state: this.state } satisfies StudioEvent);
  }

  private setSource(source: Source): void {
    this.state = { ...this.state, source, sourceError: null };
    if (source.kind === 'pattern') this.pipeline.show({ kind: 'pattern' });
    else if (this.sourceNeeded()) this.webcam.retry(source);
  }

  /** The webcam light must be off unless its picture is going somewhere. */
  private sourceNeeded(): boolean {
    return this.count('preview') > 0 || (this.state.running && this.count('site') > 0);
  }

  private showWebcam(status: SourceStatus): void {
    if (this.state.source?.kind !== 'webcam') return;
    const code = status.status === 'error' ? status.code : null;
    if (status.status === 'live') {
      const { readable } = new MediaStreamTrackProcessor({ track: status.track });
      this.pipeline.show({ kind: 'frames', frames: readable });
    }
    if (status.status === 'error') this.pipeline.show({ kind: 'card', text: 'Fonte interrompida' });
    // Drops the last picture, so an old one never reappears when the webcam comes back.
    if (status.status === 'idle') this.pipeline.show({ kind: 'card', text: 'Abrindo câmera' });
    this.state = { ...this.state, sourceError: code };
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
    const consumer: Consumer = { kind };
    this.consumers.set(port, consumer);

    const remove = () => {
      if (!this.consumers.delete(port)) return;
      consumer.sender?.close();
      this.refresh();
    };
    const fail = () => {
      emit({ type: 'error', code: 'connection-failed' });
      if (kind === 'site') this.state = { ...this.state, siteLost: true };
      remove();
      port.disconnect();
    };
    port.onDisconnect.addListener(remove);
    port.onMessage.addListener((message: unknown) => {
      const request = consumerRequestSchema.safeParse(message);
      if (!request.success) return;
      if (request.data.type === 'close') {
        remove();
        port.disconnect();
      } else if (request.data.type !== 'open') consumer.sender?.handle(request.data);
      else if (!consumer.sender) {
        const track = kind === 'preview' ? this.pipeline.previewTrack : this.pipeline.programTrack;
        consumer.sender = new CameraSender(track, this.state.output, request.data.size, emit, fail);
        if (kind === 'site') this.state = { ...this.state, siteLost: false };
        this.refresh();
      }
    });
  }

  private refresh(): void {
    this.state = { ...this.state, siteConsumers: this.count('site') };
    const { source } = this.state;
    this.webcam.update(source?.kind === 'webcam' && this.sourceNeeded() ? source : null);
    this.pipeline.update(this.pipelineState());
    this.broadcast();
    this.scheduleIdleClose();
  }

  private pipelineState() {
    return {
      output: this.state.output,
      running: this.state.running,
      previewActive: this.count('preview') > 0,
      programActive: this.count('site') > 0,
    };
  }

  private count(kind: Consumer['kind']): number {
    return [...this.consumers.values()].filter((c) => c.kind === kind && c.sender).length;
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

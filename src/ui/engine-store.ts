import { browser } from 'wxt/browser';
import { ensureEngine } from '../messaging/background-client';
import {
  type EngineState,
  FILE_CHANNEL,
  STUDIO_PORT,
  type StudioCommand,
  type StudioEvent,
} from '../messaging/studio-protocol';
import type { GestureSettings } from '../shared/gestures';
import type { Overlay } from '../shared/overlay';
import type { SavedState } from '../shared/saved-state';
import type { StudioSettings } from '../shared/settings';
import type { FileSource, SavedSource, Source, SourceSummary } from '../shared/source';
import { loadSavedState, saveState } from '../storage/saved-state';

const SAVE_DELAY_MS = 300;
const RECONNECT_DELAY_MS = 500;
const MAX_FAST_FAILURES = 3;

export interface EngineView {
  /** Null until the engine answers. */
  state: EngineState | null;
  /** Number of engines used so far. A higher one means the preview must connect again. */
  generation: number;
  failed: boolean;
  /** Origin of a site that was cut off and shows a frozen picture until it opens the camera again. */
  lostSite: string | null;
}

/** The engine keeps the last picture. No other file can be opened again later. */
function resumable(source: SourceSummary | null, savedImage: string | null): SavedSource | null {
  if (!source || !('name' in source)) return source;
  const { kind, name } = source;
  return kind === 'image' && name === savedImage ? { kind, name } : null;
}

/** One live link to the engine, shared by the whole page. */
class EngineStore {
  private view: EngineView = { state: null, generation: 0, failed: false, lostSite: null };
  private port: ReturnType<typeof browser.runtime.connect> | undefined;
  private readonly files = new BroadcastChannel(FILE_CHANNEL);
  private readonly listeners = new Set<() => void>();
  private saveTimer: ReturnType<typeof setTimeout> | undefined;
  private saved: Omit<SavedState, 'version'> | undefined;
  private failures = 0;

  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  readonly getView = () => this.view;

  /** The webcam used last, even if another source is active now. */
  get lastWebcam(): string | null {
    return this.saved?.webcam ?? null;
  }

  async connect(): Promise<void> {
    try {
      const { settings, source, webcam, overlays, gestures } = await loadSavedState();
      this.saved = { settings, source, webcam, overlays, gestures };
      if ((await ensureEngine()) !== true) throw new Error('The engine did not start');
      const port = browser.runtime.connect({ name: STUDIO_PORT });
      this.port = port;
      port.onMessage.addListener(({ state }: StudioEvent) => {
        this.failures = 0;
        const first = this.view.state === null;
        const generation = this.view.generation + (first ? 1 : 0);
        // A new engine knows nothing about the sites the previous one was feeding.
        const lostSite = state.lostSite ?? (state.sites.length === 0 ? this.view.lostSite : null);
        this.publish({ state, generation, failed: false, lostSite });
        this.save(state);
      });
      port.onDisconnect.addListener(() => this.recover());
    } catch {
      this.recover();
    }
  }

  retry(): void {
    this.failures = 0;
    this.publish({ failed: false });
    void this.connect();
  }

  send(command: StudioCommand): void {
    this.port?.postMessage(command);
  }

  setSettings(change: Partial<StudioSettings>): void {
    const { state } = this.view;
    if (!state) return;
    const settings = { ...state.settings, ...change };
    this.publish({ state: { ...state, settings } });
    this.send({ type: 'set-settings', settings });
  }

  setOverlays(change: (overlays: Overlay[]) => Overlay[]): void {
    const { state } = this.view;
    if (!state) return;
    const overlays = change(state.overlays);
    this.publish({ state: { ...state, overlays } });
    this.send({ type: 'set-overlays', overlays });
  }

  setGestures(change: Partial<GestureSettings>): void {
    const { state } = this.view;
    if (!state) return;
    const gestures = { ...state.gestures, ...change };
    this.publish({ state: { ...state, gestures } });
    this.send({ type: 'set-gestures', gestures });
  }

  setSource(source: Source): void {
    this.send({ type: 'set-source', source });
  }

  openFile(source: FileSource): void {
    this.files.postMessage(source);
  }

  private recover(): void {
    this.port = undefined;
    this.failures++;
    const failed = this.failures > MAX_FAST_FAILURES;
    const lostSite = this.view.state?.sites[0] ?? this.view.lostSite;
    this.publish({ state: null, failed, lostSite });
    if (!failed) setTimeout(() => void this.connect(), RECONNECT_DELAY_MS);
  }

  /**
   * The engine cannot reach storage, so its pages save what it reports. Saving the engine's
   * state, not this page's last click, keeps two open pages from undoing each other.
   */
  private save({ settings, source, opening, overlays, gestures, savedImage }: EngineState): void {
    const waiting = opening !== null && source === null;
    const next = {
      settings,
      source: waiting ? (this.saved?.source ?? null) : resumable(source, savedImage),
      webcam: source?.kind === 'webcam' ? source.deviceId : this.lastWebcam,
      overlays,
      gestures,
    };
    if (JSON.stringify(next) === JSON.stringify(this.saved)) return;
    this.saved = next;
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => void saveState(next), SAVE_DELAY_MS);
  }

  private publish(change: Partial<EngineView>): void {
    this.view = { ...this.view, ...change };
    for (const listener of this.listeners) listener();
  }
}

export const engine = new EngineStore();

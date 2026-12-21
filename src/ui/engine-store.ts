import { browser } from 'wxt/browser';
import { ensureEngine } from '../messaging/background-client';
import {
  type EngineState,
  FILE_CHANNEL,
  STUDIO_PORT,
  type StudioCommand,
  type StudioEvent,
} from '../messaging/studio-protocol';
import type { StudioSettings } from '../shared/settings';
import type { FileSource, Source } from '../shared/source';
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
}

/** One live link to the engine, shared by the whole page. */
class EngineStore {
  private view: EngineView = { state: null, generation: 0, failed: false };
  private port: ReturnType<typeof browser.runtime.connect> | undefined;
  private readonly files = new BroadcastChannel(FILE_CHANNEL);
  private readonly listeners = new Set<() => void>();
  private saveTimer: ReturnType<typeof setTimeout> | undefined;
  private savedSource: Source | null = null;
  private failures = 0;

  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  readonly getView = () => this.view;

  async connect(): Promise<void> {
    try {
      this.savedSource = (await loadSavedState()).source;
      if ((await ensureEngine()) !== true) throw new Error('The engine did not start');
      const port = browser.runtime.connect({ name: STUDIO_PORT });
      this.port = port;
      port.onMessage.addListener(({ state }: StudioEvent) => {
        this.failures = 0;
        const first = this.view.state === null;
        const generation = this.view.generation + (first ? 1 : 0);
        this.publish({ state, generation, failed: false });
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
    this.save();
  }

  setSource(source: Source): void {
    this.savedSource = source;
    this.send({ type: 'set-source', source });
    this.save();
  }

  openFile(source: FileSource): void {
    this.files.postMessage(source);
  }

  private recover(): void {
    this.port = undefined;
    this.failures++;
    const failed = this.failures > MAX_FAST_FAILURES;
    this.publish({ state: null, failed });
    if (!failed) setTimeout(() => void this.connect(), RECONNECT_DELAY_MS);
  }

  /** The engine cannot reach storage, so whoever makes the change saves it. */
  private save(): void {
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      const settings = this.view.state?.settings;
      if (settings) void saveState({ settings, source: this.savedSource });
    }, SAVE_DELAY_MS);
  }

  private publish(change: Partial<EngineView>): void {
    this.view = { ...this.view, ...change };
    for (const listener of this.listeners) listener();
  }
}

export const engine = new EngineStore();

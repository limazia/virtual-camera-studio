import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { browser } from 'wxt/browser';
import { syncSites } from '../messaging/background-client';
import { openEngineChannel } from '../messaging/engine-channel';
import type { EngineState } from '../messaging/studio-protocol';
import { MEET, SITES } from '../shared/sites';
import { receiveCamera } from '../transport/receiver';
import { engine } from './engine-store';

export const useEngine = () => useSyncExternalStore(engine.subscribe, engine.getView);

function usePageVisible(): boolean {
  return useSyncExternalStore(
    (notify) => {
      document.addEventListener('visibilitychange', notify);
      return () => document.removeEventListener('visibilitychange', notify);
    },
    () => document.visibilityState === 'visible',
  );
}

/** The part of the address after "#", where another page leaves a request. */
export function useHash(): string {
  return useSyncExternalStore(
    (notify) => {
      window.addEventListener('hashchange', notify);
      return () => window.removeEventListener('hashchange', notify);
    },
    () => location.hash,
  );
}

export type PreviewStatus = 'connecting' | 'live' | 'failed';

/** Shows the engine's picture while the page is visible. A hidden page costs nothing. */
export function usePreview(generation: number, width: number) {
  const ref = useRef<HTMLVideoElement>(null);
  const [status, setStatus] = useState<PreviewStatus>('connecting');
  const [attempt, setAttempt] = useState(0);
  const visible = usePageVisible();

  // biome-ignore lint/correctness/useExhaustiveDependencies: a new attempt opens a new connection.
  useEffect(() => {
    if (generation === 0 || !visible) return;
    let release: (() => void) | undefined;
    let current = true;
    setStatus('connecting');
    const onLost = () => {
      release?.();
      if (current) setStatus('failed');
    };
    receiveCamera(openEngineChannel(), { width }, { onLost })
      .then((session) => {
        release = session.release;
        if (!current) return release();
        if (ref.current) ref.current.srcObject = new MediaStream([session.track]);
        setStatus('live');
      })
      .catch(() => {
        if (current) setStatus('failed');
      });
    return () => {
      current = false;
      release?.();
    };
  }, [generation, visible, width, attempt]);

  return { ref, status, retry: () => setAttempt((count) => count + 1) };
}

const MEET_ORIGIN = { origins: [MEET.match] };

export interface SiteAccess {
  /** Null while unknown. */
  meet: boolean | null;
  /** At least one site can use the camera. */
  any: boolean | null;
  notice: string | null;
  change: (activate: boolean) => Promise<void>;
}

export function useSiteAccess(): SiteAccess {
  const [allowed, setAllowed] = useState<string[] | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const read = useCallback(async () => {
    const matches = SITES.map(({ match }) => match);
    const answers = await Promise.all(
      matches.map((match) => browser.permissions.contains({ origins: [match] })),
    );
    setAllowed(matches.filter((_, i) => answers[i]));
  }, []);

  useEffect(() => {
    const update = () => void read();
    update();
    browser.permissions.onAdded.addListener(update);
    browser.permissions.onRemoved.addListener(update);
    return () => {
      browser.permissions.onAdded.removeListener(update);
      browser.permissions.onRemoved.removeListener(update);
    };
  }, [read]);

  const change = async (activate: boolean) => {
    // The request must be the first await, or Chrome drops the user gesture.
    const changed = activate
      ? await browser.permissions.request(MEET_ORIGIN)
      : await browser.permissions.remove(MEET_ORIGIN);
    if (!changed) return;
    if (!(await syncSites())) {
      setNotice('O Chrome não aplicou a mudança. Recarregue a extensão e tente de novo.');
    } else {
      setNotice(
        activate
          ? 'Meet ativado. Recarregue as abas do Meet que já estavam abertas.'
          : 'Meet desativado. Recarregue as abas do Meet. Ele pode voltar a usar sua webcam.',
      );
    }
    await read();
  };

  return {
    meet: allowed?.includes(MEET.match) ?? null,
    any: allowed && allowed.length > 0,
    notice,
    change,
  };
}

/** Webcams this extension may already use. Empty until the user allows access. */
export function useWebcams() {
  const [webcams, setWebcams] = useState<MediaDeviceInfo[]>([]);

  const list = useCallback(async () => {
    const devices = await navigator.mediaDevices.enumerateDevices();
    const found = devices.filter(({ kind, label }) => kind === 'videoinput' && label !== '');
    setWebcams(found);
    return found;
  }, []);

  useEffect(() => {
    const update = () => void list();
    update();
    navigator.mediaDevices.addEventListener('devicechange', update);
    return () => navigator.mediaDevices.removeEventListener('devicechange', update);
  }, [list]);

  /** Shows Chrome's prompt and returns the webcam the user chose there. */
  const request = useCallback(async (): Promise<string | undefined> => {
    const stream = await navigator.mediaDevices.getUserMedia({ video: true });
    const chosen = stream.getVideoTracks()[0]?.getSettings().deviceId;
    for (const track of stream.getTracks()) track.stop();
    const found = await list();
    return (found.find(({ deviceId }) => deviceId === chosen) ?? found[0])?.deviceId;
  }, [list]);

  return { webcams, request };
}

const SLOW_REPORTS = 5;

/** True once the output has stayed clearly below the chosen rate for about five seconds. */
export function useStruggling(state: EngineState | null): boolean {
  const slow = useRef(0);
  const last = useRef<EngineState['stats'] | null>(null);
  const [struggling, setStruggling] = useState(false);
  const stats = state?.stats ?? null;
  const target = state?.output.frameRate ?? 0;

  useEffect(() => {
    // Every report is a new object once it crosses the port; compare its contents.
    if (!stats || JSON.stringify(stats) === JSON.stringify(last.current)) return;
    last.current = stats;
    slow.current = stats.frameRate < target * 0.9 ? slow.current + 1 : 0;
    setStruggling(slow.current >= SLOW_REPORTS);
  }, [stats, target]);

  return struggling;
}

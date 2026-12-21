import { browser } from 'wxt/browser';
import { ensureEngine } from './background-client';
import type { ConsumerChannel, ConsumerEvent, ConsumerRequest } from './consumer-protocol';
import { CONSUMER_PORT } from './page-link';

/**
 * Consumer channel straight to the engine. If the engine was closing as we connected,
 * nothing has been answered yet, so the requests are replayed once on a new connection.
 */
export function openEngineChannel(): ConsumerChannel {
  const sent: ConsumerRequest[] = [];
  let listener: (event: ConsumerEvent) => void = () => {};
  let port: ReturnType<typeof browser.runtime.connect> | undefined;
  let answered = false;
  let closed = false;

  const unavailable = () => {
    if (!closed) listener({ type: 'error', code: 'engine-unavailable' });
  };

  const connect = async (attemptsLeft: number): Promise<void> => {
    if ((await ensureEngine()) !== true) return unavailable();
    if (closed) return;
    port = browser.runtime.connect({ name: CONSUMER_PORT });
    port.onMessage.addListener((event: ConsumerEvent) => {
      answered = true;
      listener(event);
    });
    port.onDisconnect.addListener(() => {
      port = undefined;
      if (closed) return;
      if (answered || attemptsLeft === 0) unavailable();
      else void connect(attemptsLeft - 1).catch(unavailable);
    });
    for (const request of sent) port.postMessage(request);
  };
  void connect(1).catch(unavailable);

  return {
    send(request) {
      if (!answered) sent.push(request);
      port?.postMessage(request);
    },
    onEvent(next) {
      listener = next;
    },
    close() {
      closed = true;
      port?.disconnect();
    },
  };
}

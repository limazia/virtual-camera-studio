import { browser } from 'wxt/browser';
import { Engine } from '@/src/engine/engine';
import { revokeSiteSchema } from '@/src/messaging/background-client';
import { FILE_CHANNEL } from '@/src/messaging/studio-protocol';
import { parseSavedState } from '@/src/shared/saved-state';
import type { FileSource } from '@/src/shared/source';

const readSavedState = () => {
  try {
    return parseSavedState(JSON.parse(decodeURIComponent(location.hash.slice(1))));
  } catch {
    return parseSavedState(undefined);
  }
};

const engine = new Engine(location.origin, readSavedState());
new BroadcastChannel(FILE_CHANNEL).onmessage = ({ data }: MessageEvent<FileSource>) => {
  if (data.file instanceof File) engine.openFile(data);
};
browser.runtime.onMessage.addListener((message, sender) => {
  const request = revokeSiteSchema.safeParse(message);
  if (request.success && sender.id === browser.runtime.id && !sender.tab) {
    engine.revoke(request.data.match, request.data.othersLeft);
  }
});
browser.runtime.onConnect.addListener((port) => engine.connect(port));

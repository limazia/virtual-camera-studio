import { browser } from 'wxt/browser';
import { Engine } from '@/src/engine/engine';
import { setSitesSchema } from '@/src/messaging/background-protocol';
import { FILE_CHANNEL } from '@/src/messaging/studio-protocol';
import { parseSavedState } from '@/src/shared/saved-state';
import type { FileSource } from '@/src/shared/source';

interface EngineSeed {
  saved: unknown;
  sites: string[];
}

const readSeed = (): EngineSeed => {
  try {
    return JSON.parse(decodeURIComponent(location.hash.slice(1)));
  } catch {
    return { saved: undefined, sites: [] };
  }
};

const { saved, sites } = readSeed();
const engine = new Engine(location.origin, parseSavedState(saved), sites);
new BroadcastChannel(FILE_CHANNEL).onmessage = ({ data }: MessageEvent<FileSource>) => {
  if (data.file instanceof File) engine.openFile(data);
};
browser.runtime.onMessage.addListener((message, sender) => {
  const request = setSitesSchema.safeParse(message);
  if (request.success && sender.id === browser.runtime.id && !sender.tab) {
    engine.setSites(request.data.origins);
  }
});
browser.runtime.onConnect.addListener((port) => engine.connect(port));

/** First message of each link between the page script and the bridge. Carries a MessagePort. */
export const PAGE_LINK = 'virtual-camera-studio';

export interface PageLinkMessage {
  source: typeof PAGE_LINK;
  kind: 'describe' | 'consume';
}

export const isPageLink = (data: unknown): data is PageLinkMessage =>
  typeof data === 'object' &&
  data !== null &&
  'source' in data &&
  data.source === PAGE_LINK &&
  'kind' in data &&
  (data.kind === 'describe' || data.kind === 'consume');

/** Name of the bridge's connection to the engine. */
export const CONSUMER_PORT = 'consumer';

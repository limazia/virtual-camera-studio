/** Names people know. Every other site is shown by its address. */
const NAMES: [pattern: string, name: string][] = [
  ['https://meet.google.com/*', 'Google Meet'],
  ['https://teams.microsoft.com/*', 'Microsoft Teams'],
  ['https://teams.cloud.microsoft/*', 'Microsoft Teams'],
  ['https://teams.live.com/*', 'Microsoft Teams'],
  ['https://*.zoom.us/*', 'Zoom'],
  ['https://discord.com/*', 'Discord'],
  ['https://app.slack.com/*', 'Slack'],
  ['https://web.whatsapp.com/*', 'WhatsApp'],
];

const PATTERN = /^(https?|\*):\/\/(\*|(?:\*\.)?[^/*]+)\/\*$/;

/** Follows the browser's rules for match patterns, for the web addresses this extension can hold. */
export function matches(pattern: string, origin: string): boolean {
  if (pattern === '<all_urls>') return /^https?:/.test(origin);
  const [, scheme, host] = PATTERN.exec(pattern) ?? [];
  if (!scheme || !host || !URL.canParse(origin)) return false;
  const { protocol, hostname } = new URL(origin);
  if (scheme === '*' ? !/^https?:$/.test(protocol) : protocol !== `${scheme}:`) return false;
  if (host === '*') return true;
  if (!host.startsWith('*.')) return hostname === host;
  return hostname === host.slice(2) || hostname.endsWith(host.slice(1));
}

export const isAllowed = (patterns: readonly string[], origin: string | undefined): boolean =>
  origin !== undefined && patterns.some((pattern) => matches(pattern, origin));

export const siteName = (origin: string): string =>
  NAMES.find(([pattern]) => matches(pattern, origin))?.[1] ?? origin.replace(/^\w+:\/\//, '');

/** Short text for one or more origins, without repeating a name. */
export function siteNames(origins: readonly string[]): string {
  const names = [...new Set(origins.map(siteName))];
  return names.length === 1 ? (names[0] ?? '') : `${names.length} sites`;
}

export interface KnownSite {
  name: string;
  /** Match patterns, as the browser asks the user for them. */
  origins: string[];
}

/** Shortcuts in the interface. Any other site works too, once the user activates it. */
export const KNOWN_SITES: KnownSite[] = [
  { name: 'Google Meet', origins: ['https://meet.google.com/*'] },
  {
    name: 'Microsoft Teams',
    origins: [
      'https://teams.microsoft.com/*',
      'https://teams.cloud.microsoft/*',
      'https://teams.live.com/*',
    ],
  },
  { name: 'Zoom', origins: ['https://*.zoom.us/*'] },
  { name: 'Discord', origins: ['https://discord.com/*'] },
  { name: 'Slack', origins: ['https://app.slack.com/*'] },
  { name: 'WhatsApp', origins: ['https://web.whatsapp.com/*'] },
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

const hostOf = (address: string) => address.replace(/^[^/]*\/\/(\*\.)?/, '').replace(/\/.*$/, '');

/** Accepts an origin or a match pattern. */
export function siteName(address: string): string {
  const known = KNOWN_SITES.find(
    ({ origins }) => origins.includes(address) || isAllowed(origins, address),
  );
  if (known) return known.name;
  const host = hostOf(address);
  return host === '*' || host === '<all_urls>' ? 'Todos os sites' : host;
}

/** The match pattern of an address typed or pasted by the user. Null when it is not a safe site. */
export function toPattern(address: string): string | null {
  const text = address.trim();
  const url =
    /^[a-z][a-z0-9+.-]*:/i.test(text) && !/^[^/]+:\d+(\/|$)/.test(text) ? text : `https://${text}`;
  if (!URL.canParse(url)) return null;
  const { protocol, hostname } = new URL(url);
  return protocol === 'https:' && hostname.includes('.') && !hostname.includes('*')
    ? `https://${hostname}/*`
    : null;
}

/** Short text for one or more origins, without repeating a name. */
export function siteNames(origins: readonly string[]): string {
  const names = [...new Set(origins.map(siteName))];
  return names.length === 1 ? (names[0] ?? '') : `${names.length} sites`;
}

export interface ActiveSite {
  name: string;
  origins: string[];
}

/** Groups what the browser granted by the name the user sees. */
export function activeSites(patterns: readonly string[]): ActiveSite[] {
  const groups = new Map<string, string[]>();
  for (const pattern of patterns) {
    const name = siteName(pattern);
    groups.set(name, [...(groups.get(name) ?? []), pattern]);
  }
  return [...groups].map(([name, origins]) => ({ name, origins }));
}

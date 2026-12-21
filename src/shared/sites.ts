export interface Site {
  id: string;
  name: string;
  match: string;
  accepts(origin: string): boolean;
}

export const MEET: Site = {
  id: 'meet',
  name: 'Google Meet',
  match: 'https://meet.google.com/*',
  accepts: (origin) => origin === 'https://meet.google.com',
};

const LOCAL_TEST_PAGE: Site = {
  id: 'local-test-page',
  name: 'Página de testes',
  match: 'http://localhost/*',
  accepts: (origin) => new URL(origin).hostname === 'localhost',
};

export const SITES: Site[] =
  import.meta.env.MODE === 'production' ? [MEET] : [MEET, LOCAL_TEST_PAGE];

export const siteOf = (origin: string | undefined): Site | undefined =>
  origin !== undefined && URL.canParse(origin)
    ? SITES.find((site) => site.accepts(origin))
    : undefined;

export const isAllowedOrigin = (origin: string | undefined): boolean =>
  siteOf(origin) !== undefined;

import { describe, expect, it } from 'vitest';
import { isAllowed, matches, siteName, siteNames } from './sites';

describe('matches', () => {
  it.each([
    ['https://meet.google.com/*', 'https://meet.google.com', true],
    ['https://meet.google.com/*', 'http://meet.google.com', false],
    ['https://meet.google.com/*', 'https://meet.google.com.evil.com', false],
    ['https://*.zoom.us/*', 'https://app.zoom.us', true],
    ['https://*.zoom.us/*', 'https://zoom.us', true],
    ['https://*.zoom.us/*', 'https://evilzoom.us', false],
    ['https://*/*', 'https://example.com', true],
    ['https://*/*', 'http://example.com', false],
    ['*://*/*', 'http://example.com', true],
    ['http://localhost/*', 'http://localhost:4599', true],
    ['https://meet.google.com/*', 'null', false],
    ['nonsense', 'https://meet.google.com', false],
  ])('%s covers %s: %s', (pattern, origin, expected) => {
    expect(matches(pattern, origin)).toBe(expected);
  });

  it('refuses everybody when nothing is allowed, and callers without an origin', () => {
    expect(isAllowed([], 'https://meet.google.com')).toBe(false);
    expect(isAllowed(['https://*/*'], undefined)).toBe(false);
  });
});

it('names sites the way people know them', () => {
  expect(siteName('https://teams.live.com')).toBe('Microsoft Teams');
  expect(siteName('https://us05web.zoom.us')).toBe('Zoom');
  expect(siteName('https://whereby.com')).toBe('whereby.com');
  expect(siteNames(['https://teams.live.com', 'https://teams.microsoft.com'])).toBe(
    'Microsoft Teams',
  );
  expect(siteNames(['https://teams.live.com', 'https://whereby.com'])).toBe('2 sites');
});

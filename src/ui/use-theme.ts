import { useEffect, useState } from 'react';
import { browser } from 'wxt/browser';

export type Theme = 'system' | 'light' | 'dark';
const KEY = 'theme';
const isTheme = (value: unknown): value is Theme =>
  value === 'system' || value === 'light' || value === 'dark';

/** Applies the saved theme to the page and follows changes made in other pages. */
export function useTheme() {
  const [theme, setTheme] = useState<Theme>('system');
  const [systemDark, setSystemDark] = useState(
    () => matchMedia('(prefers-color-scheme: dark)').matches,
  );
  const dark = theme === 'dark' || (theme === 'system' && systemDark);

  useEffect(() => {
    void browser.storage.local.get(KEY).then((saved) => {
      if (isTheme(saved[KEY])) setTheme(saved[KEY]);
    });
    const onSaved = (changes: Record<string, { newValue?: unknown }>) => {
      if (isTheme(changes[KEY]?.newValue)) setTheme(changes[KEY].newValue);
    };
    const query = matchMedia('(prefers-color-scheme: dark)');
    const onSystem = () => setSystemDark(query.matches);
    browser.storage.local.onChanged.addListener(onSaved);
    query.addEventListener('change', onSystem);
    return () => {
      browser.storage.local.onChanged.removeListener(onSaved);
      query.removeEventListener('change', onSystem);
    };
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  }, [dark]);

  const choose = (next: Theme) => {
    setTheme(next);
    void browser.storage.local.set({ [KEY]: next });
  };
  return { theme, choose };
}

import { browser } from 'wxt/browser';
import { parseSavedState, type SavedState } from '../shared/saved-state';

const KEY = 'studio';

export const loadSavedState = async (): Promise<SavedState> =>
  parseSavedState((await browser.storage.local.get(KEY))[KEY]);

export const saveState = (state: Omit<SavedState, 'version'>): Promise<void> =>
  browser.storage.local.set({ [KEY]: { version: 1, ...state } satisfies SavedState });

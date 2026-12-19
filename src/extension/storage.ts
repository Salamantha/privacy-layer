import { normalizeSettings } from '../core/settings';
import type { Settings } from '../core/types';

// storage.local: settings never leave the device. (Cross-device sync is on the roadmap.)
const KEY = 'settings';

export async function loadSettings(): Promise<Settings> {
  const stored = await chrome.storage.local.get(KEY);
  return normalizeSettings(stored[KEY]);
}

export async function saveSettings(settings: Settings): Promise<void> {
  await chrome.storage.local.set({ [KEY]: settings });
}

export function onSettingsChanged(callback: (settings: Settings) => void): void {
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes[KEY]) callback(normalizeSettings(changes[KEY].newValue));
  });
}

/** The content script answers `get-page-summary` with a `ScanSummary` (see core/dom). */
export type Message = { type: 'filtered-count'; count: number } | { type: 'get-page-summary' };

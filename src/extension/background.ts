import { actionIconState } from '../core/action-icon';
import { loadSettings, onSettingsChanged, saveSettings, type Message } from './storage';

/** Greys out the toolbar icon while filtering is paused. */
async function updateActionIcon(paused: boolean): Promise<void> {
  const { path, title } = actionIconState(paused);
  await chrome.action.setIcon({ path });
  await chrome.action.setTitle({ title });
}

chrome.runtime.onInstalled.addListener(async () => {
  // Writes defaults on first install, and normalizes older stored settings on update.
  await saveSettings(await loadSettings());
});

// The icon set with setIcon doesn't survive a browser restart, so sync it every
// time the service worker starts, and again whenever settings change.
loadSettings().then((settings) => updateActionIcon(settings.paused));
onSettingsChanged((settings) => void updateActionIcon(settings.paused));

chrome.runtime.onMessage.addListener((message: Message, sender) => {
  if (message?.type !== 'filtered-count' || sender.tab?.id === undefined) return;
  chrome.action.setBadgeText({ tabId: sender.tab.id, text: message.count > 0 ? String(message.count) : '' });
  chrome.action.setBadgeBackgroundColor({ color: '#555' });
});

// Keyboard shortcut (default Alt+Shift+P): pause or resume all filtering.
chrome.commands.onCommand.addListener(async (command) => {
  if (command !== 'toggle-pause') return;
  const settings = await loadSettings();
  await saveSettings({ ...settings, paused: !settings.paused });
});

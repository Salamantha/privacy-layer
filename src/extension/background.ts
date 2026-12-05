import { loadSettings, saveSettings, type Message } from './storage';

chrome.runtime.onInstalled.addListener(async () => {
  // Writes defaults on first install, and normalizes older stored settings on update.
  await saveSettings(await loadSettings());
});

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

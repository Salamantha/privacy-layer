import type { ScanSummary } from '../core/dom';
import type { Settings } from '../core/types';
import { loadSettings, saveSettings, type Message } from './storage';

const pausedInput = document.getElementById('paused') as HTMLInputElement;
const list = document.getElementById('profiles') as HTMLUListElement;
const count = document.getElementById('count') as HTMLElement;
const matches = document.getElementById('matches') as HTMLUListElement;

let settings: Settings;

function render(): void {
  pausedInput.checked = settings.paused;
  list.replaceChildren(
    ...settings.profiles.map((profile, index) => {
      const item = document.createElement('li');
      const label = document.createElement('label');
      const toggle = document.createElement('input');
      toggle.type = 'checkbox';
      toggle.checked = profile.enabled;
      toggle.addEventListener('change', async () => {
        settings.profiles[index] = { ...profile, enabled: toggle.checked };
        await saveSettings(settings);
      });
      const name = document.createElement('span');
      name.textContent = `${profile.name} (${profile.action})`;
      label.append(toggle, name);
      item.append(label);
      return item;
    }),
  );
}

pausedInput.addEventListener('change', async () => {
  settings.paused = pausedInput.checked;
  await saveSettings(settings);
});

document.getElementById('options')!.addEventListener('click', () => chrome.runtime.openOptionsPage());

const items = (n: number) => `${n} item${n === 1 ? '' : 's'}`;

async function showCount(): Promise<void> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id === undefined) return;
  try {
    const message: Message = { type: 'get-page-summary' };
    const summary = (await chrome.tabs.sendMessage(tab.id, message)) as ScanSummary;
    count.textContent = `${items(summary.total)} filtered on this page`;
    matches.replaceChildren(
      ...summary.profiles.map((entry) => {
        const item = document.createElement('li');
        item.textContent = `${entry.profileName}: ${items(entry.count)}`;
        return item;
      }),
    );
  } catch {
    count.textContent = 'Not active on this page';
  }
}

loadSettings().then((loaded) => {
  settings = loaded;
  render();
});
showCount();

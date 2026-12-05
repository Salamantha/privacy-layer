import { compileProfiles } from '../core/matcher';
import { formatRuleLines, normalizeHost, parseRuleLines } from '../core/settings';
import type { FilterAction, Profile, Settings } from '../core/types';
import { loadSettings, saveSettings } from './storage';

const container = document.getElementById('profiles') as HTMLDivElement;
const genericInput = document.getElementById('generic') as HTMLInputElement;
const status = document.getElementById('status') as HTMLElement;
const template = document.getElementById('profile-template') as HTMLTemplateElement;

let settings: Settings;

function field<T extends HTMLElement>(root: ParentNode, name: string): T {
  return root.querySelector(`[data-field="${name}"]`) as T;
}

function renderProfile(profile: Profile): HTMLElement {
  const node = template.content.firstElementChild!.cloneNode(true) as HTMLElement;
  node.dataset.id = profile.id;
  field<HTMLInputElement>(node, 'name').value = profile.name;
  field<HTMLInputElement>(node, 'enabled').checked = profile.enabled;
  field<HTMLSelectElement>(node, 'action').value = profile.action;
  field<HTMLTextAreaElement>(node, 'sites').value = profile.sites.join('\n');
  field<HTMLTextAreaElement>(node, 'rules').value = formatRuleLines(profile.rules);
  field<HTMLButtonElement>(node, 'delete').addEventListener('click', () => node.remove());
  return node;
}

function render(): void {
  genericInput.checked = settings.genericSites;
  container.replaceChildren(...settings.profiles.map(renderProfile));
}

function readForm(): Settings {
  const profiles: Profile[] = [...container.children].map((node) => {
    const el = node as HTMLElement;
    return {
      id: el.dataset.id!,
      name: field<HTMLInputElement>(el, 'name').value.trim() || 'Untitled',
      enabled: field<HTMLInputElement>(el, 'enabled').checked,
      action: field<HTMLSelectElement>(el, 'action').value as FilterAction,
      sites: field<HTMLTextAreaElement>(el, 'sites')
        .value.split(/\s+/)
        .map(normalizeHost)
        .filter(Boolean),
      rules: parseRuleLines(field<HTMLTextAreaElement>(el, 'rules').value),
    };
  });
  return { ...settings, genericSites: genericInput.checked, profiles };
}

document.getElementById('add')!.addEventListener('click', () => {
  const profile: Profile = {
    id: `profile-${Date.now()}`,
    name: 'New profile',
    action: 'collapse',
    sites: [],
    enabled: true,
    rules: [],
  };
  container.append(renderProfile(profile));
});

document.getElementById('save')!.addEventListener('click', async () => {
  const next = readForm();
  const { errors } = compileProfiles(next.profiles);
  if (errors.length) {
    status.textContent = `Invalid rule: ${errors.map((e) => e.message).join('; ')}`;
    return;
  }
  settings = next;
  await saveSettings(settings);
  status.textContent = 'Saved.';
  setTimeout(() => (status.textContent = ''), 2000);
});

loadSettings().then((loaded) => {
  settings = loaded;
  render();
});

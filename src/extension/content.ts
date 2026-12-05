import { clearAll, scan, STYLE_CSS } from '../core/dom';
import { compileProfiles, type Matcher } from '../core/matcher';
import { profilesForHost } from '../core/settings';
import { adapterForHost, type SiteAdapter } from '../core/sites';
import type { Settings } from '../core/types';
import { loadSettings, onSettingsChanged, type Message } from './storage';

const host = location.hostname;
let adapter: SiteAdapter | null = null;
let matcher: Matcher | null = null;
let filteredCount = 0;
let scheduled = false;

function injectStyle(): void {
  if (document.getElementById('privacy-layer-style')) return;
  const style = document.createElement('style');
  style.id = 'privacy-layer-style';
  style.textContent = STYLE_CSS;
  (document.head ?? document.documentElement).append(style);
}

function report(count: number): void {
  if (count === filteredCount) return;
  filteredCount = count;
  const message: Message = { type: 'filtered-count', count };
  chrome.runtime.sendMessage(message).catch(() => {
    /* background may be asleep; the popup asks again when opened */
  });
}

function run(): void {
  scheduled = false;
  if (!adapter || !matcher || matcher.size === 0) {
    clearAll(document);
    report(0);
    return;
  }
  report(scan(document, adapter, matcher));
}

function schedule(): void {
  if (scheduled) return;
  scheduled = true;
  setTimeout(run, 150);
}

function apply(settings: Settings): void {
  adapter = adapterForHost(host, settings.genericSites);
  const { matcher: compiled, errors } = compileProfiles(profilesForHost(settings, host));
  if (errors.length) console.warn('[Privacy Layer] skipped invalid rules', errors);
  matcher = compiled;
  if (adapter && matcher.size > 0) injectStyle();
  run();
}

chrome.runtime.onMessage.addListener((message: Message, _sender, sendResponse) => {
  if (message?.type === 'get-filtered-count') sendResponse(filteredCount);
});

new MutationObserver(schedule).observe(document.documentElement, { childList: true, subtree: true });
onSettingsChanged(apply);
loadSettings().then(apply);

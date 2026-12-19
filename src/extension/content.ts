import { clearAll, EMPTY_SUMMARY, sameSummary, scan, STYLE_CSS, type ScanSummary } from '../core/dom';
import { compileProfiles, type Matcher } from '../core/matcher';
import { profilesForHost } from '../core/settings';
import { adapterForHost, type SiteAdapter } from '../core/sites';
import type { Settings } from '../core/types';
import { loadSettings, onSettingsChanged, type Message } from './storage';

const host = location.hostname;
let adapter: SiteAdapter | null = null;
let matcher: Matcher | null = null;
let summary: ScanSummary = EMPTY_SUMMARY;
let scheduled = false;

function injectStyle(): void {
  if (document.getElementById('privacy-layer-style')) return;
  const style = document.createElement('style');
  style.id = 'privacy-layer-style';
  style.textContent = STYLE_CSS;
  (document.head ?? document.documentElement).append(style);
}

function report(next: ScanSummary): void {
  if (sameSummary(next, summary)) return;
  const totalChanged = next.total !== summary.total;
  summary = next;
  if (!totalChanged) return; // the badge only shows the total
  const message: Message = { type: 'filtered-count', count: next.total };
  chrome.runtime.sendMessage(message).catch(() => {
    /* background may be asleep; the popup asks again when opened */
  });
}

function run(): void {
  scheduled = false;
  if (!adapter || !matcher || matcher.size === 0) {
    clearAll(document);
    report(EMPTY_SUMMARY);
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
  if (message?.type === 'get-page-summary') sendResponse(summary);
});

new MutationObserver(schedule).observe(document.documentElement, { childList: true, subtree: true });
onSettingsChanged(apply);
loadSettings().then(apply);

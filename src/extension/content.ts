import {
  clearAll,
  EMPTY_SUMMARY,
  observedAttributes,
  sameSummary,
  scan,
  scanMutations,
  STYLE_CSS,
  type ScanSummary,
} from '../core/dom';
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
/** Mutations seen since the last scan; only the items they touch are rescanned. */
let pending: MutationRecord[] = [];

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

/** Rescans every item, e.g. after the settings changed. */
function run(): void {
  pending = []; // covered by the full scan; a pending incremental run then only recounts
  if (!adapter || !matcher || matcher.size === 0) {
    clearAll(document);
    report(EMPTY_SUMMARY);
    return;
  }
  report(scan(document, adapter, matcher));
}

/** Rescans only the items touched since the last scan. */
function runIncremental(): void {
  scheduled = false;
  const records = pending;
  pending = [];
  if (!adapter || !matcher || matcher.size === 0) return;
  report(scanMutations(document, records, adapter, matcher));
}

function onMutations(records: MutationRecord[]): void {
  pending.push(...records);
  if (scheduled) return;
  scheduled = true;
  setTimeout(runIncremental, 150);
}

const observer = new MutationObserver(onMutations);
let observedSelector: string | null = null;

/** (Re)starts observing when the item selector changes, since the attribute filter depends on it. */
function observe(itemSelector: string | null): void {
  if (itemSelector === observedSelector) return;
  observer.disconnect(); // records not yet delivered are dropped; run() rescans everything anyway
  observedSelector = itemSelector;
  if (itemSelector === null) return;
  // characterData catches text edited in place (e.g. a post whose text is filled in later);
  // attributes catch lazy-loaded alt text and elements that become items late.
  observer.observe(document.documentElement, {
    childList: true,
    characterData: true,
    subtree: true,
    attributeFilter: observedAttributes(itemSelector),
  });
}

function apply(settings: Settings): void {
  adapter = adapterForHost(host, settings.genericSites);
  observe(adapter?.itemSelector ?? null);
  const { matcher: compiled, errors } = compileProfiles(profilesForHost(settings, host));
  if (errors.length) console.warn('[Privacy Layer] skipped invalid rules', errors);
  matcher = compiled;
  if (adapter && matcher.size > 0) injectStyle();
  run();
}

chrome.runtime.onMessage.addListener((message: Message, _sender, sendResponse) => {
  if (message?.type === 'get-page-summary') sendResponse(summary);
});

onSettingsChanged(apply);
loadSettings().then(apply);

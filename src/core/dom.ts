import type { Matcher } from './matcher';
import type { SiteAdapter } from './sites';
import type { MatchResult } from './types';

export const ATTR = 'data-privacy-layer';
const REVEALED = 'data-privacy-layer-revealed';
const PLACEHOLDER_CLASS = 'privacy-layer-placeholder';

export const STYLE_CSS = `
[${ATTR}="hide"], [${ATTR}="collapse"] { display: none !important; }
[${ATTR}="blur"] { filter: blur(16px) !important; cursor: pointer !important; }
.${PLACEHOLDER_CLASS} {
  display: flex; align-items: center; gap: 8px; margin: 6px 0; padding: 6px 12px;
  font: 13px/1.4 system-ui, sans-serif; color: #555; background: #f2f2f2; border-radius: 8px;
}
.${PLACEHOLDER_CLASS} button {
  margin-left: auto; font: inherit; color: inherit; background: none; border: 1px solid #bbb;
  border-radius: 6px; padding: 2px 8px; cursor: pointer;
}
`;

/** Text used for matching: visible text plus image alt text and aria labels. */
export function itemText(el: Element): string {
  const parts = [el.textContent ?? ''];
  el.querySelectorAll('img[alt], [aria-label]').forEach((node) => {
    const extra = node.getAttribute('alt') ?? node.getAttribute('aria-label');
    if (extra) parts.push(extra);
  });
  return parts.join(' ').replace(/\s+/g, ' ');
}

function removePlaceholder(el: Element): void {
  const prev = el.previousElementSibling;
  if (prev?.classList.contains(PLACEHOLDER_CLASS)) prev.remove();
}

function reveal(el: Element): void {
  el.setAttribute(REVEALED, '');
  clearAction(el);
}

export function clearAction(el: Element): void {
  el.removeAttribute(ATTR);
  removePlaceholder(el);
}

export function applyAction(el: Element, match: MatchResult): void {
  if (el.getAttribute(ATTR) === match.action) return;
  clearAction(el);
  el.setAttribute(ATTR, match.action);

  if (match.action === 'collapse') {
    const doc = el.ownerDocument;
    const bar = doc.createElement('div');
    bar.className = PLACEHOLDER_CLASS;
    const label = doc.createElement('span');
    label.textContent = `Hidden by Privacy Layer · ${match.profileName}`;
    const button = doc.createElement('button');
    button.type = 'button';
    button.textContent = 'Show';
    button.addEventListener('click', () => reveal(el));
    bar.append(label, button);
    el.before(bar);
  } else if (match.action === 'blur') {
    const onClick = (event: Event) => {
      if (el.getAttribute(ATTR) !== 'blur') return;
      event.preventDefault();
      event.stopPropagation();
      el.removeEventListener('click', onClick, true);
      reveal(el);
    };
    el.addEventListener('click', onClick, true);
  }
}

/** How many items one profile filtered on the page. */
export interface ProfileCount {
  profileId: string;
  profileName: string;
  count: number;
}

/** What a scan filtered: the total and a per-profile breakdown, largest count first. */
export interface ScanSummary {
  total: number;
  profiles: ProfileCount[];
}

export const EMPTY_SUMMARY: ScanSummary = { total: 0, profiles: [] };

/**
 * Applies the matcher to every item on the page. Items the user revealed stay revealed;
 * items whose text no longer matches (or rules that were removed) are restored.
 * Returns how many items are currently filtered, in total and per profile. Each item
 * counts once, towards the profile whose action was applied (the strongest match).
 */
export function scan(root: ParentNode, adapter: SiteAdapter, matcher: Matcher): ScanSummary {
  const byProfile = new Map<string, ProfileCount>();
  let total = 0;
  root.querySelectorAll(adapter.itemSelector).forEach((el) => {
    if (el.hasAttribute(REVEALED)) return;
    const match = matcher.size > 0 ? matcher.match(itemText(el)) : null;
    if (match) {
      applyAction(el, match);
      total++;
      const entry = byProfile.get(match.profileId);
      if (entry) entry.count++;
      else byProfile.set(match.profileId, { profileId: match.profileId, profileName: match.profileName, count: 1 });
    } else if (el.hasAttribute(ATTR)) {
      clearAction(el);
    }
  });
  const profiles = [...byProfile.values()].sort(
    (a, b) => b.count - a.count || a.profileName.localeCompare(b.profileName),
  );
  return { total, profiles };
}

/** True when two summaries report the same counts, so a repeat report can be skipped. */
export function sameSummary(a: ScanSummary, b: ScanSummary): boolean {
  return (
    a.total === b.total &&
    a.profiles.length === b.profiles.length &&
    a.profiles.every((p, i) => {
      const q = b.profiles[i];
      return q !== undefined && p.profileId === q.profileId && p.profileName === q.profileName && p.count === q.count;
    })
  );
}

/** Removes every effect from the page, e.g. when filtering is paused. */
export function clearAll(root: ParentNode): void {
  root.querySelectorAll(`[${ATTR}]`).forEach(clearAction);
  root.querySelectorAll(`.${PLACEHOLDER_CLASS}`).forEach((el) => el.remove());
}

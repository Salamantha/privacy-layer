import type { Matcher } from './matcher';
import type { SiteAdapter } from './sites';
import type { MatchResult } from './types';

export const ATTR = 'data-privacy-layer';
/** Id of the profile whose action is applied, used to count matches per profile. */
export const PROFILE_ATTR = 'data-privacy-layer-profile';
const REVEALED = 'data-privacy-layer-revealed';
const PLACEHOLDER_CLASS = 'privacy-layer-placeholder';
/** Extra class on the label shown above a blurred item. */
const BLUR_LABEL_CLASS = 'privacy-layer-blur-label';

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
.${BLUR_LABEL_CLASS} { margin: 6px 0 2px; padding: 4px 12px; font-size: 12px; cursor: pointer; }
`;

/**
 * Elements whose text is a separate line or block when rendered. Their text is set apart
 * with spaces, so `<p>Thread</p><p>Election</p>` reads "Thread Election", not
 * "ThreadElection". A fixed tag list rather than computed styles keeps this cheap and pure;
 * sites that lay out `<span>`s as blocks are not covered.
 */
const BLOCK_TAGS: readonly string[] = [
  'address', 'article', 'aside', 'blockquote', 'br', 'dd', 'details', 'div', 'dl', 'dt',
  'figcaption', 'figure', 'footer', 'form', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header',
  'hr', 'li', 'main', 'nav', 'ol', 'p', 'pre', 'section', 'summary', 'table', 'td', 'th',
  'tr', 'ul',
];
const BLOCK_TAG_SET = new Set(BLOCK_TAGS);
const SLOW_PATH_SELECTOR = [...BLOCK_TAGS, `.${PLACEHOLDER_CLASS}`].join(', ');

/**
 * Text of `el` with block elements set apart by spaces, and without the text of our own
 * placeholders (collapse and blur labels) inside it.
 */
function visibleText(el: Element): string {
  // Fast path: items with only inline content and no placeholder; `textContent` is native.
  if (!el.querySelector(SLOW_PATH_SELECTOR)) return el.textContent ?? '';
  let text = '';
  // Iterative walk, so deeply nested markup can't overflow the stack. A string entry is a
  // separator to emit once an element's children are done.
  const stack: (Node | string)[] = [...el.childNodes].reverse();
  while (stack.length) {
    const node = stack.pop()!;
    if (typeof node === 'string') {
      text += node;
    } else if (node.nodeType === Node.TEXT_NODE) {
      text += node.nodeValue ?? '';
    } else if (node.nodeType === Node.ELEMENT_NODE) {
      const child = node as Element;
      if (child.classList.contains(PLACEHOLDER_CLASS)) continue;
      const block = BLOCK_TAG_SET.has(child.localName);
      if (block) {
        text += ' ';
        stack.push(' ');
      }
      for (let i = child.childNodes.length - 1; i >= 0; i--) stack.push(child.childNodes[i]!);
    }
  }
  return text;
}

/**
 * Text used for matching: visible text plus image alt text and aria labels. Our own
 * placeholders are left out, so an enclosing item (nested item selectors) doesn't match
 * on a label such as "Hidden by Privacy Layer · Politics".
 */
export function itemText(el: Element): string {
  const parts = [visibleText(el)];
  el.querySelectorAll('img[alt], [aria-label]').forEach((node) => {
    if (node.closest(`.${PLACEHOLDER_CLASS}`)) return;
    const extra = node.getAttribute('alt') ?? node.getAttribute('aria-label');
    if (extra) parts.push(extra);
  });
  return parts.join(' ').replace(/\s+/g, ' ').trim();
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
  el.removeAttribute(PROFILE_ATTR);
  removePlaceholder(el);
}

type LabelledAction = 'collapse' | 'blur';

function placeholderLabel(action: LabelledAction, profileName: string): string {
  return action === 'collapse'
    ? `Hidden by Privacy Layer · ${profileName}`
    : `Blurred by Privacy Layer · ${profileName} · click to show`;
}

/**
 * Inserts the bar shown before a collapsed or blurred item. It is a sibling rather than a
 * child: a child of a blurred item would be blurred too, and site-owned subtrees are best
 * left alone. "Show" reveals the item; for a blur label, a click anywhere on it does.
 */
function insertPlaceholder(el: Element, action: LabelledAction, profileName: string): void {
  const doc = el.ownerDocument;
  const bar = doc.createElement('div');
  bar.className = action === 'blur' ? `${PLACEHOLDER_CLASS} ${BLUR_LABEL_CLASS}` : PLACEHOLDER_CLASS;
  const label = doc.createElement('span');
  label.textContent = placeholderLabel(action, profileName);
  const button = doc.createElement('button');
  button.type = 'button';
  button.textContent = 'Show';
  (action === 'blur' ? bar : button).addEventListener('click', () => reveal(el));
  bar.append(label, button);
  el.before(bar);
}

export function applyAction(el: Element, match: MatchResult): void {
  if (el.getAttribute(PROFILE_ATTR) !== match.profileId) el.setAttribute(PROFILE_ATTR, match.profileId);
  if (el.getAttribute(ATTR) === match.action) {
    // Same action, but maybe another (or a renamed) profile: keep the placeholder, update its name.
    if (match.action !== 'hide') {
      const prev = el.previousElementSibling;
      const label = prev?.classList.contains(PLACEHOLDER_CLASS) ? prev.querySelector('span') : null;
      const text = placeholderLabel(match.action, match.profileName);
      if (label && label.textContent !== text) label.textContent = text;
    }
    return;
  }
  removePlaceholder(el);
  el.setAttribute(ATTR, match.action);

  if (match.action === 'hide') return;
  insertPlaceholder(el, match.action, match.profileName);
  if (match.action === 'blur') {
    const onClick = (event: Event) => {
      el.removeEventListener('click', onClick, true);
      // Already revealed (e.g. through the label) or switched to another action: let the click through.
      if (el.getAttribute(ATTR) !== 'blur') return;
      event.preventDefault();
      event.stopPropagation();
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
 * Applies the matcher to the given items. Items the user revealed stay revealed;
 * items whose text no longer matches (or rules that were removed) are restored.
 */
export function scanItems(items: Iterable<Element>, matcher: Matcher): void {
  for (const el of items) {
    if (el.hasAttribute(REVEALED)) continue;
    const match = matcher.size > 0 ? matcher.match(itemText(el)) : null;
    if (match) applyAction(el, match);
    else if (el.hasAttribute(ATTR)) clearAction(el);
  }
}

/**
 * Counts the items currently filtered under `root`, in total and per profile. Each item
 * counts once, towards the profile whose action was applied (the strongest match).
 * This only reads attributes, so it is cheap compared to matching.
 */
export function summarize(root: ParentNode, profileNames: ReadonlyMap<string, string>): ScanSummary {
  const byProfile = new Map<string, ProfileCount>();
  let total = 0;
  root.querySelectorAll(`[${ATTR}][${PROFILE_ATTR}]`).forEach((el) => {
    const profileId = el.getAttribute(PROFILE_ATTR)!;
    total++;
    const entry = byProfile.get(profileId);
    if (entry) entry.count++;
    else byProfile.set(profileId, { profileId, profileName: profileNames.get(profileId) ?? profileId, count: 1 });
  });
  const profiles = [...byProfile.values()].sort(
    (a, b) => b.count - a.count || a.profileName.localeCompare(b.profileName),
  );
  return { total, profiles };
}

/**
 * Restores elements that carry an effect but no longer match the item selector, e.g. after
 * the site changed an attribute the selector depends on. Like `summarize`, this only queries
 * marked elements, so it is cheap.
 */
export function clearNonItems(root: ParentNode, itemSelector: string): void {
  root.querySelectorAll(`[${ATTR}]`).forEach((el) => {
    if (!el.matches(itemSelector)) clearAction(el);
  });
}

/** Applies the matcher to every item on the page and returns what is filtered. */
export function scan(root: ParentNode, adapter: SiteAdapter, matcher: Matcher): ScanSummary {
  clearNonItems(root, adapter.itemSelector);
  scanItems(root.querySelectorAll(adapter.itemSelector), matcher);
  return summarize(root, matcher.profileNames);
}

/** Attributes whose values `itemText` reads. */
export const TEXT_ATTRIBUTES: readonly string[] = ['alt', 'aria-label'];

/**
 * Attributes an element's match against `itemSelector` depends on: names in `[attr]`
 * selectors, plus `class` and `id` when the selector uses `.class` or `#id`.
 */
export function selectorAttributes(itemSelector: string): string[] {
  // Drop quoted attribute values first, so `[href="a.com"]` doesn't look like a class selector.
  const bare = itemSelector.replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/g, '""');
  const names = new Set<string>();
  for (const [, name] of bare.matchAll(/\[\s*([\w-]+)/g)) if (name) names.add(name.toLowerCase());
  const outsideBrackets = bare.replace(/\[[^\]]*\]/g, '');
  if (/\.[\w-]/.test(outsideBrackets)) names.add('class');
  if (/#[\w-]/.test(outsideBrackets)) names.add('id');
  return [...names];
}

/**
 * The `attributeFilter` for the page's MutationObserver: attributes that change an item's
 * text or whether an element is an item. Our own marker attributes are never included,
 * so applying an action doesn't trigger another scan.
 */
export function observedAttributes(itemSelector: string): string[] {
  const names = new Set([...TEXT_ATTRIBUTES, ...selectorAttributes(itemSelector)]);
  names.delete(ATTR);
  names.delete(PROFILE_ATTR);
  names.delete(REVEALED);
  return [...names].sort();
}

/**
 * The items whose content may have changed according to MutationObserver records:
 * - childList / characterData: items that were added, items inside added subtrees,
 *   and items (including enclosing items) whose descendants changed;
 * - attributes in `TEXT_ATTRIBUTES` (e.g. a lazy-loaded image's `alt`): the enclosing items;
 * - other attributes (those the item selector depends on): the element and the items inside
 *   it, which may have started matching the selector (e.g. `data-testid` set late).
 * Removed items are not returned; they simply drop out of the next `summarize`.
 */
export function itemsAffectedBy(records: Iterable<MutationRecord>, itemSelector: string): Set<Element> {
  const items = new Set<Element>();
  // nodeType instead of instanceof, so nodes from other realms (frames) work too.
  const isElement = (node: Node): node is Element => node.nodeType === Node.ELEMENT_NODE;
  const addEnclosing = (node: Node) => {
    let el = (isElement(node) ? node : node.parentElement)?.closest(itemSelector) ?? null;
    while (el) {
      items.add(el);
      el = el.parentElement?.closest(itemSelector) ?? null;
    }
  };
  const addWithin = (node: Node) => {
    if (!isElement(node)) return;
    if (node.matches(itemSelector)) items.add(node);
    node.querySelectorAll(itemSelector).forEach((el) => items.add(el));
  };
  for (const record of records) {
    if (record.type === 'attributes') {
      const name = record.attributeName ?? '';
      if (TEXT_ATTRIBUTES.includes(name)) addEnclosing(record.target);
      else addWithin(record.target);
      continue;
    }
    addEnclosing(record.target);
    record.addedNodes.forEach((node) => {
      if (node.isConnected) addWithin(node);
    });
  }
  // Items detached since the mutation don't need work.
  for (const el of items) if (!el.isConnected) items.delete(el);
  return items;
}

/** Rescans only the items touched by the given mutations and returns what is filtered. */
export function scanMutations(
  root: ParentNode,
  records: Iterable<MutationRecord>,
  adapter: SiteAdapter,
  matcher: Matcher,
): ScanSummary {
  clearNonItems(root, adapter.itemSelector);
  scanItems(itemsAffectedBy(records, adapter.itemSelector), matcher);
  return summarize(root, matcher.profileNames);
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

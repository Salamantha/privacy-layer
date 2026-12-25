// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ATTR,
  clearAll,
  EMPTY_SUMMARY,
  itemsAffectedBy,
  itemText,
  observedAttributes,
  sameSummary,
  scan,
  scanMutations,
} from '../src/core/dom';
import { compileProfiles } from '../src/core/matcher';
import { parseRuleLines } from '../src/core/settings';
import type { FilterAction } from '../src/core/types';

const adapter = { id: 'test', hosts: [], itemSelector: 'article' };
/** The observer in these tests uses X's attribute filter, so `data-testid` changes are recorded. */
const xAdapter = { id: 'x', hosts: [], itemSelector: 'article[data-testid="tweet"], [data-testid="results-list"] > div' };

function matcherFor(action: FilterAction, rules: string) {
  return compileProfiles([
    { id: 'p', name: 'Dune', action, sites: [], enabled: true, rules: parseRuleLines(rules) },
  ]).matcher;
}

beforeEach(() => {
  document.body.innerHTML = `
    <article id="a">The new Dune trailer is out</article>
    <article id="b">Cat pictures</article>
    <article id="c"><img alt="Arrakis desert" src="x.png" /></article>`;
});

const el = (id: string) => document.getElementById(id)!;

describe('scan', () => {
  it('marks matching items, including by image alt text', () => {
    expect(scan(document, adapter, matcherFor('hide', 'dune\narrakis')).total).toBe(2);
    expect(el('a').getAttribute(ATTR)).toBe('hide');
    expect(el('b').hasAttribute(ATTR)).toBe(false);
    expect(el('c').getAttribute(ATTR)).toBe('hide');
  });

  it('collapse inserts a placeholder that reveals the item', () => {
    scan(document, adapter, matcherFor('collapse', 'dune'));
    const bar = el('a').previousElementSibling!;
    expect(bar.textContent).toContain('Hidden by Privacy Layer');
    (bar.querySelector('button') as HTMLButtonElement).click();
    expect(el('a').hasAttribute(ATTR)).toBe(false);
    // Revealed items stay revealed on later scans.
    scan(document, adapter, matcherFor('collapse', 'dune'));
    expect(el('a').hasAttribute(ATTR)).toBe(false);
  });

  it('updates the placeholder label when another profile with the same action takes over', () => {
    // "The new Dune trailer" matches both profiles; only one is enabled at a time.
    const profiles = (active: 'dune' | 'trailers', trailersName = 'Trailers') =>
      compileProfiles([
        { id: 'dune', name: 'Dune', action: 'collapse', sites: [], enabled: active === 'dune', rules: parseRuleLines('dune') },
        {
          id: 'trailers',
          name: trailersName,
          action: 'collapse',
          sites: [],
          enabled: active === 'trailers',
          rules: parseRuleLines('trailer'),
        },
      ]).matcher;
    const label = () => el('a').previousElementSibling!.textContent;
    scan(document, adapter, profiles('dune'));
    expect(label()).toContain('Hidden by Privacy Layer · Dune');
    const bar = el('a').previousElementSibling;

    scan(document, adapter, profiles('trailers'));
    expect(label()).toContain('Hidden by Privacy Layer · Trailers');
    expect(el('a').previousElementSibling).toBe(bar); // same placeholder, no flicker

    // Renaming the profile updates the label too.
    scan(document, adapter, profiles('trailers', 'Movie trailers'));
    expect(label()).toContain('Hidden by Privacy Layer · Movie trailers');
    expect(document.querySelectorAll('.privacy-layer-placeholder')).toHaveLength(1);
  });

  it('blur shows a label above the item that reveals it when clicked', () => {
    scan(document, adapter, matcherFor('blur', 'dune'));
    expect(el('a').getAttribute(ATTR)).toBe('blur');
    const bar = el('a').previousElementSibling as HTMLElement;
    expect(bar.classList.contains('privacy-layer-placeholder')).toBe(true);
    expect(bar.textContent).toContain('Blurred by Privacy Layer · Dune · click to show');
    bar.click();
    expect(el('a').hasAttribute(ATTR)).toBe(false);
    expect(document.querySelectorAll('.privacy-layer-placeholder')).toHaveLength(0);
    scan(document, adapter, matcherFor('blur', 'dune'));
    expect(el('a').hasAttribute(ATTR)).toBe(false);
  });

  it('clicking a blurred item reveals it and removes its label', () => {
    scan(document, adapter, matcherFor('blur', 'dune'));
    const click = new MouseEvent('click', { bubbles: true, cancelable: true });
    el('a').dispatchEvent(click);
    expect(click.defaultPrevented).toBe(true);
    expect(el('a').hasAttribute(ATTR)).toBe(false);
    expect(document.querySelectorAll('.privacy-layer-placeholder')).toHaveLength(0);
    // Later clicks go through to the page as usual.
    const next = new MouseEvent('click', { bubbles: true, cancelable: true });
    el('a').dispatchEvent(next);
    expect(next.defaultPrevented).toBe(false);
  });

  it('swaps the label when an item changes between blur and collapse', () => {
    scan(document, adapter, matcherFor('blur', 'dune'));
    scan(document, adapter, matcherFor('collapse', 'dune'));
    expect(document.querySelectorAll('.privacy-layer-placeholder')).toHaveLength(1);
    expect(el('a').previousElementSibling!.textContent).toContain('Hidden by Privacy Layer · Dune');
    scan(document, adapter, matcherFor('hide', 'dune'));
    expect(document.querySelectorAll('.privacy-layer-placeholder')).toHaveLength(0);
  });

  it('updates the blur label when the profile is renamed', () => {
    const named = (name: string) =>
      compileProfiles([{ id: 'p', name, action: 'blur', sites: [], enabled: true, rules: parseRuleLines('dune') }])
        .matcher;
    scan(document, adapter, named('Dune'));
    const bar = el('a').previousElementSibling;
    scan(document, adapter, named('Spoilers'));
    expect(el('a').previousElementSibling).toBe(bar);
    expect(bar!.textContent).toContain('Blurred by Privacy Layer · Spoilers');
  });

  it('restores items when rules no longer match', () => {
    scan(document, adapter, matcherFor('collapse', 'dune'));
    scan(document, adapter, matcherFor('collapse', 'cat'));
    expect(el('a').hasAttribute(ATTR)).toBe(false);
    expect(el('a').previousElementSibling?.tagName).not.toBe('DIV');
    expect(el('b').getAttribute(ATTR)).toBe('collapse');
  });

  it('counts filtered items per profile, largest first, each item once', () => {
    document.body.innerHTML += '<article id="d">Dune cats</article>';
    const { matcher } = compileProfiles([
      { id: 'cats', name: 'Cats', action: 'blur', sites: [], enabled: true, rules: parseRuleLines('cat') },
      { id: 'dune', name: 'Dune', action: 'hide', sites: [], enabled: true, rules: parseRuleLines('dune\narrakis') },
    ]);
    // "Dune cats" matches both profiles; it counts towards Dune, whose stronger action wins.
    expect(scan(document, adapter, matcher)).toEqual({
      total: 4,
      profiles: [
        { profileId: 'dune', profileName: 'Dune', count: 3 },
        { profileId: 'cats', profileName: 'Cats', count: 1 },
      ],
    });
  });

  it('does not count revealed items', () => {
    scan(document, adapter, matcherFor('collapse', 'dune'));
    (el('a').previousElementSibling!.querySelector('button') as HTMLButtonElement).click();
    expect(scan(document, adapter, matcherFor('collapse', 'dune'))).toEqual(EMPTY_SUMMARY);
  });

  it('does not match an enclosing item on our own placeholder labels', () => {
    document.body.innerHTML = `
      <article id="outer"><p>Thread</p><div><article id="inner">Election results</article></div></article>`;
    const profiles = (innerAction: FilterAction) =>
      compileProfiles([
        { id: 'pol', name: 'Politics', action: innerAction, sites: [], enabled: true, rules: parseRuleLines('election') },
        // Matches "Hidden by Privacy Layer · Politics", but no text the site wrote.
        { id: 'word', name: 'Word', action: 'hide', sites: [], enabled: true, rules: parseRuleLines('politics') },
      ]).matcher;
    for (const action of ['collapse', 'blur'] as const) {
      // The second scan sees the label inserted by the first, like the rescan its mutation triggers.
      scan(document, adapter, profiles(action));
      scan(document, adapter, profiles(action));
      expect(el('inner').getAttribute(ATTR)).toBe(action);
      expect(el('inner').previousElementSibling!.textContent).toContain('Privacy Layer · Politics');
      // The outer item matches on "Election" only, so the Politics profile applies, not Word.
      expect(el('outer').getAttribute(ATTR)).toBe(action);
      expect(el('outer').getAttribute('data-privacy-layer-profile')).toBe('pol');
    }
  });

  it('itemText leaves out placeholder text and labels', () => {
    document.body.innerHTML = `
      <article id="x">Before
        <div class="privacy-layer-placeholder"><span aria-label="Politics">Hidden · Politics</span><img alt="Politics" /></div>
        <img alt="Desert" /> After</article>`;
    expect(itemText(el('x'))).toBe('Before After Desert');
    document.body.innerHTML = '<article id="y">Plain <b>text</b></article>';
    expect(itemText(el('y'))).toBe('Plain text');
  });

  it('itemText sets block elements apart but keeps inline markup inside words', () => {
    document.body.innerHTML = `
      <article id="x"><h2>Thread</h2><p>Election<br>night</p><div><span>Du</span><b>ne</b></div>tail<ul><li>a</li><li>b</li></ul></article>`;
    expect(itemText(el('x'))).toBe('Thread Election night Dune tail a b');
  });

  it('matches whole words at block boundaries', () => {
    document.body.innerHTML = '<article id="x"><p>Thread</p><p>Dune</p></article>';
    expect(scan(document, adapter, matcherFor('hide', 'dune\nthread')).total).toBe(1);
    expect(el('x').getAttribute(ATTR)).toBe('hide');
  });

  it('clearAll removes every effect', () => {
    scan(document, adapter, matcherFor('collapse', 'dune\ncat'));
    clearAll(document);
    expect(document.querySelectorAll(`[${ATTR}]`)).toHaveLength(0);
    expect(document.querySelectorAll('.privacy-layer-placeholder')).toHaveLength(0);
  });
});

/** Runs `mutate` and returns the MutationObserver records it produced. */
async function recordsOf(mutate: () => void): Promise<MutationRecord[]> {
  const records: MutationRecord[] = [];
  const observer = new MutationObserver((batch) => records.push(...batch));
  observer.observe(document.body, {
    childList: true,
    characterData: true,
    subtree: true,
    attributeFilter: observedAttributes(xAdapter.itemSelector),
  });
  mutate();
  await new Promise((resolve) => setTimeout(resolve, 0));
  observer.disconnect();
  return records;
}

describe('incremental scanning', () => {
  it('finds added items, items inside added subtrees and items whose content changed', async () => {
    const records = await recordsOf(() => {
      const wrapper = document.createElement('div');
      wrapper.innerHTML = '<article id="w1">One</article><article id="w2">Two</article>';
      document.body.append(wrapper);
      const added = document.createElement('article');
      added.id = 'e';
      document.body.append(added);
      el('b').append(' more text');
      (el('a').firstChild as Text).data = 'Edited text';
    });
    const ids = [...itemsAffectedBy(records, 'article')].map((item) => item.id).sort();
    expect(ids).toEqual(['a', 'b', 'e', 'w1', 'w2']);
  });

  it('includes enclosing items and skips items removed again', async () => {
    document.body.innerHTML = '<article id="outer"><div><article id="inner"><p id="p">x</p></article></div></article>';
    const records = await recordsOf(() => {
      el('p').append(' y');
      const gone = document.createElement('article');
      document.body.append(gone);
      gone.remove();
    });
    expect([...itemsAffectedBy(records, 'article')].map((item) => item.id).sort()).toEqual(['inner', 'outer']);
  });

  it('only matches the touched items but counts everything that is filtered', async () => {
    const matcher = matcherFor('hide', 'dune\ncat');
    expect(scan(document, adapter, matcher).total).toBe(2);

    const spy = vi.spyOn(matcher, 'match');
    const records = await recordsOf(() => {
      const added = document.createElement('article');
      added.id = 'd';
      added.textContent = 'Dune: Part Three';
      document.body.append(added);
    });
    const summary = scanMutations(document, records, adapter, matcher);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(el('d').getAttribute(ATTR)).toBe('hide');
    expect(summary).toEqual({ total: 3, profiles: [{ profileId: 'p', profileName: 'Dune', count: 3 }] });
  });

  it('restores an item whose text no longer matches and drops removed items from the count', async () => {
    const matcher = matcherFor('hide', 'dune\ncat');
    scan(document, adapter, matcher);
    const records = await recordsOf(() => {
      el('a').textContent = 'Nothing to see';
      el('b').remove();
    });
    expect(scanMutations(document, records, adapter, matcher)).toEqual(EMPTY_SUMMARY);
    expect(el('a').hasAttribute(ATTR)).toBe(false);
  });

  it('rescans an item when a lazy-loaded image gets its alt text or an aria-label changes', async () => {
    document.body.innerHTML = `
      <article id="img"><img id="lazy" src="x.png" /></article>
      <article id="lbl"><span id="s" aria-label="Cats"></span></article>
      <article id="other">Other</article>`;
    const matcher = matcherFor('hide', 'arrakis\ndune');
    expect(scan(document, adapter, matcher)).toEqual(EMPTY_SUMMARY);
    const records = await recordsOf(() => {
      el('lazy').setAttribute('alt', 'Arrakis at dawn');
      el('s').setAttribute('aria-label', 'Dune');
    });
    expect([...itemsAffectedBy(records, 'article')].map((item) => item.id).sort()).toEqual(['img', 'lbl']);
    expect(scanMutations(document, records, adapter, matcher).total).toBe(2);
    expect(el('img').getAttribute(ATTR)).toBe('hide');
    expect(el('lbl').getAttribute(ATTR)).toBe('hide');
  });

  it('picks up elements that start matching the item selector through an attribute change', async () => {
    document.body.innerHTML = `
      <article id="late">Dune spoilers</article>
      <div id="list"><article id="nested">Dune again</article></div>`;
    const matcher = matcherFor('hide', 'dune');
    expect(scan(document, xAdapter, matcher)).toEqual(EMPTY_SUMMARY);
    const records = await recordsOf(() => {
      el('late').setAttribute('data-testid', 'tweet');
      el('nested').setAttribute('data-testid', 'tweet');
      el('list').className = 'unrelated'; // not observed for this selector
    });
    expect(records.every((r) => r.attributeName !== 'class')).toBe(true);
    expect(scanMutations(document, records, xAdapter, matcher).total).toBe(2);
    expect(el('late').getAttribute(ATTR)).toBe('hide');
  });

  it('restores elements that stop matching the item selector through an attribute change', async () => {
    document.body.innerHTML = `
      <article id="t" data-testid="tweet">Dune spoilers</article>
      <article id="u" data-testid="tweet">Dune again</article>`;
    const matcher = matcherFor('collapse', 'dune');
    expect(scan(document, xAdapter, matcher).total).toBe(2);
    const records = await recordsOf(() => el('t').setAttribute('data-testid', 'placeholder'));
    expect(scanMutations(document, records, xAdapter, matcher)).toEqual({
      total: 1,
      profiles: [{ profileId: 'p', profileName: 'Dune', count: 1 }],
    });
    expect(el('t').hasAttribute(ATTR)).toBe(false);
    expect(el('t').previousElementSibling).toBeNull(); // placeholder removed
    expect(el('u').getAttribute(ATTR)).toBe('collapse');

    // A full scan restores them too, e.g. after the settings changed.
    el('u').removeAttribute('data-testid');
    expect(scan(document, xAdapter, matcher)).toEqual(EMPTY_SUMMARY);
    expect(document.querySelectorAll('.privacy-layer-placeholder')).toHaveLength(0);
  });

  it('includes items inside an element whose selector attribute changed', async () => {
    document.body.innerHTML = '<div id="list"><div id="row">Dune</div></div>';
    const selector = '[data-testid="results-list"] > div';
    const records = await recordsOf(() => el('list').setAttribute('data-testid', 'results-list'));
    expect([...itemsAffectedBy(records, selector)].map((item) => item.id)).toEqual(['row']);
  });

  it('does not react to its own marker attributes', async () => {
    const records = await recordsOf(() => scan(document, adapter, matcherFor('hide', 'dune')));
    expect(records.filter((r) => r.type === 'attributes')).toHaveLength(0);
  });
});

describe('observedAttributes', () => {
  it('watches text attributes plus the attributes, classes and ids the selector uses', () => {
    expect(observedAttributes('article')).toEqual(['alt', 'aria-label']);
    expect(observedAttributes('article[data-testid="tweet"]')).toEqual(['alt', 'aria-label', 'data-testid']);
    expect(observedAttributes('shreddit-post, div[data-testid="post-container"], .thing.link')).toEqual([
      'alt',
      'aria-label',
      'class',
      'data-testid',
    ]);
    expect(observedAttributes('#user-repositories-list li, [role="article"]')).toEqual([
      'alt',
      'aria-label',
      'id',
      'role',
    ]);
  });

  it('ignores dots and hashes inside quoted attribute values and never watches its own markers', () => {
    expect(observedAttributes('a[href="example.com/#top"]')).toEqual(['alt', 'aria-label', 'href']);
    expect(observedAttributes(`[${ATTR}]`)).toEqual(['alt', 'aria-label']);
  });
});

describe('sameSummary', () => {
  const dune = { profileId: 'p', profileName: 'Dune', count: 3 };
  const summary = { total: 3, profiles: [dune] };

  it('compares totals and per-profile counts', () => {
    expect(sameSummary(summary, { total: 3, profiles: [{ ...dune }] })).toBe(true);
    expect(sameSummary(summary, EMPTY_SUMMARY)).toBe(false);
    expect(sameSummary(summary, { total: 3, profiles: [{ ...dune, profileId: 'q' }] })).toBe(false);
    expect(sameSummary(summary, { total: 3, profiles: [{ ...dune, profileName: 'Dune spoilers' }] })).toBe(false);
  });
});

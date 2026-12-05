// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import { ATTR, clearAll, scan } from '../src/core/dom';
import { compileProfiles } from '../src/core/matcher';
import { parseRuleLines } from '../src/core/settings';
import type { FilterAction } from '../src/core/types';

const adapter = { id: 'test', hosts: [], itemSelector: 'article' };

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
    expect(scan(document, adapter, matcherFor('hide', 'dune\narrakis'))).toBe(2);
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

  it('restores items when rules no longer match', () => {
    scan(document, adapter, matcherFor('collapse', 'dune'));
    scan(document, adapter, matcherFor('collapse', 'cat'));
    expect(el('a').hasAttribute(ATTR)).toBe(false);
    expect(el('a').previousElementSibling?.tagName).not.toBe('DIV');
    expect(el('b').getAttribute(ATTR)).toBe('collapse');
  });

  it('clearAll removes every effect', () => {
    scan(document, adapter, matcherFor('collapse', 'dune\ncat'));
    clearAll(document);
    expect(document.querySelectorAll(`[${ATTR}]`)).toHaveLength(0);
    expect(document.querySelectorAll('.privacy-layer-placeholder')).toHaveLength(0);
  });
});

import { describe, expect, it } from 'vitest';
import {
  defaultSettings,
  formatRuleLines,
  normalizeHost,
  normalizeSettings,
  parseRuleLines,
  profilesForHost,
} from '../src/core/settings';
import { ruleToRegExp } from '../src/core/matcher';
import { adapterForHost } from '../src/core/sites';

describe('normalizeSettings', () => {
  it('falls back to defaults for garbage', () => {
    expect(normalizeSettings(undefined)).toEqual(defaultSettings());
    expect(normalizeSettings('nope')).toEqual(defaultSettings());
  });

  it('repairs partial data', () => {
    const s = normalizeSettings({ profiles: [{ name: 'X', action: 'explode', rules: [{ pattern: 'a' }, 42] }] });
    expect(s.profiles[0]?.action).toBe('hide');
    expect(s.profiles[0]?.rules).toHaveLength(1);
    expect(s.profiles[0]?.rules[0]?.mode).toBe('keyword');
  });
});

describe('hosts', () => {
  it('normalizes hosts', () => {
    expect(normalizeHost('https://www.Instagram.com/explore')).toBe('instagram.com');
    expect(normalizeHost('localhost:3000')).toBe('localhost');
  });

  it('selects profiles by site, including subdomains', () => {
    const settings = normalizeSettings({
      profiles: [
        { id: 'all', rules: [], sites: [] },
        { id: 'gh', rules: [], sites: ['github.com'] },
      ],
    });
    expect(profilesForHost(settings, 'gist.github.com').map((p) => p.id)).toEqual(['all', 'gh']);
    expect(profilesForHost(settings, 'notgithub.com').map((p) => p.id)).toEqual(['all']);
    expect(profilesForHost({ ...settings, paused: true }, 'github.com')).toEqual([]);
  });

  it('only uses the generic adapter when enabled', () => {
    expect(adapterForHost('www.youtube.com', false)?.id).toBe('youtube');
    expect(adapterForHost('example.com', false)).toBeNull();
    expect(adapterForHost('example.com', true)?.id).toBe('generic');
  });
});

describe('rule lines', () => {
  it('round-trips keywords and regexes and skips comments', () => {
    const rules = parseRuleLines('# comment\ndune\n\n/^personal-/\n');
    expect(rules.map((r) => r.mode)).toEqual(['keyword', 'regex']);
    expect(formatRuleLines(rules)).toBe('dune\n/^personal-/');
  });

  it('parses !cs and !partial suffixes in any order and case', () => {
    const rules = parseRuleLines('Dune !cs\ndune !partial\nDune !partial !CS\n/^Personal-/ !cs\n/x/ !partial');
    expect(rules.map(({ pattern, mode, caseSensitive, wholeWord }) => ({ pattern, mode, caseSensitive, wholeWord }))).toEqual([
      { pattern: 'Dune', mode: 'keyword', caseSensitive: true, wholeWord: undefined },
      { pattern: 'dune', mode: 'keyword', caseSensitive: undefined, wholeWord: false },
      { pattern: 'Dune', mode: 'keyword', caseSensitive: true, wholeWord: false },
      { pattern: '^Personal-', mode: 'regex', caseSensitive: true, wholeWord: undefined },
      { pattern: 'x', mode: 'regex', caseSensitive: undefined, wholeWord: undefined },
    ]);
  });

  it('keeps flag-like text that is not a whitespace-separated suffix', () => {
    const rules = parseRuleLines('!cs\nwow!cs\nhello !csx');
    expect(rules.map((r) => [r.pattern, r.caseSensitive])).toEqual([
      ['!cs', undefined],
      ['wow!cs', undefined],
      ['hello !csx', undefined],
    ]);
  });

  it('applies the parsed options when matching', () => {
    const [cs, partial] = parseRuleLines('Dune !cs\ndune !partial');
    expect(ruleToRegExp(cs!).test('Dune part two')).toBe(true);
    expect(ruleToRegExp(cs!).test('dune part two')).toBe(false);
    expect(ruleToRegExp(partial!).test('Dunebuggy')).toBe(true);
    expect(ruleToRegExp(parseRuleLines('dune')[0]!).test('Dunebuggy')).toBe(false);
  });

  it('parses !off as a disabled rule and keeps it through a save', () => {
    const rules = parseRuleLines('dune !off\nArrakis !OFF !cs\n/^x/ !off\nplain\n!off');
    expect(rules.map((r) => [r.pattern, r.enabled, r.caseSensitive])).toEqual([
      ['dune', false, undefined],
      ['Arrakis', false, true],
      ['^x', false, undefined],
      ['plain', true, undefined],
      ['!off', true, undefined],
    ]);
    expect(formatRuleLines(rules)).toBe('dune !off\nArrakis !cs !off\n/^x/ !off\nplain\n!off');
    expect(formatRuleLines([{ id: 'a', pattern: 'dune', mode: 'keyword', wholeWord: false, enabled: false }])).toBe(
      'dune !partial !off',
    );
  });

  it('round-trips rule options through the line format', () => {
    const text = 'Dune !cs\narrakis !partial\nAtreides !cs !partial\n/^Personal-/ !cs\nplain';
    expect(formatRuleLines(parseRuleLines(text))).toBe(text);
    // Rules from storage carry explicit defaults; those produce no suffix.
    expect(
      formatRuleLines([
        { id: 'a', pattern: 'x', mode: 'keyword', caseSensitive: false, wholeWord: true, enabled: true },
        { id: 'b', pattern: 'y', mode: 'regex', caseSensitive: false, wholeWord: false, enabled: true },
      ]),
    ).toBe('x\n/y/');
  });
});

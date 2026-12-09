import { describe, expect, it } from 'vitest';
import { compileProfiles, ruleToRegExp, validateProfiles } from '../src/core/matcher';
import type { FilterRule, Profile } from '../src/core/types';

const rule = (pattern: string, extra: Partial<FilterRule> = {}): FilterRule => ({
  id: pattern,
  pattern,
  mode: 'keyword',
  enabled: true,
  ...extra,
});

const profile = (rules: FilterRule[], extra: Partial<Profile> = {}): Profile => ({
  id: 'p',
  name: 'Test',
  action: 'hide',
  sites: [],
  enabled: true,
  rules,
  ...extra,
});

describe('ruleToRegExp', () => {
  it('matches whole words case-insensitively by default', () => {
    const re = ruleToRegExp(rule('dune'));
    expect(re.test('New DUNE trailer!')).toBe(true);
    expect(re.test('sand dunes at sunset')).toBe(false);
  });

  it('treats unicode letters as word characters', () => {
    expect(ruleToRegExp(rule('café')).test('le café noir')).toBe(true);
    expect(ruleToRegExp(rule('caf')).test('le café noir')).toBe(false);
  });

  it('matches phrases across any whitespace', () => {
    expect(ruleToRegExp(rule('paul atreides')).test('Paul\n  Atreides returns')).toBe(true);
  });

  it('escapes regex characters in keywords', () => {
    expect(ruleToRegExp(rule('c++', { wholeWord: false })).test('learning c++ today')).toBe(true);
    expect(ruleToRegExp(rule('a.b')).test('axb')).toBe(false);
  });

  it('supports substring and case-sensitive keywords', () => {
    expect(ruleToRegExp(rule('dune', { wholeWord: false })).test('dunes')).toBe(true);
    expect(ruleToRegExp(rule('Dune', { caseSensitive: true })).test('dune')).toBe(false);
  });

  it('supports regex rules', () => {
    expect(ruleToRegExp(rule('^personal-', { mode: 'regex' })).test('personal-site')).toBe(true);
  });

  it('rejects empty patterns', () => {
    expect(() => ruleToRegExp(rule('   '))).toThrow();
  });
});

describe('compileProfiles', () => {
  it('skips disabled profiles and rules', () => {
    const { matcher } = compileProfiles([
      profile([rule('dune')], { enabled: false }),
      profile([rule('arrakis', { enabled: false })]),
    ]);
    expect(matcher.size).toBe(0);
    expect(matcher.match('dune arrakis')).toBeNull();
  });

  it('reports invalid rules without failing the rest', () => {
    const { matcher, errors } = compileProfiles([profile([rule('(', { mode: 'regex' }), rule('dune')])]);
    expect(errors).toHaveLength(1);
    expect(matcher.match('dune')?.ruleId).toBe('dune');
  });

  it('prefers the strongest action when several profiles match', () => {
    const { matcher } = compileProfiles([
      profile([rule('dune')], { id: 'soft', action: 'blur' }),
      profile([rule('arrakis')], { id: 'hard', action: 'hide' }),
    ]);
    expect(matcher.match('dune on arrakis')?.profileId).toBe('hard');
    expect(matcher.match('only dune')?.action).toBe('blur');
  });
});

describe('validateProfiles', () => {
  it('returns errors aligned with the profiles, including disabled ones', () => {
    const errors = validateProfiles([
      profile([rule('dune')], { id: 'ok' }),
      profile([rule('(', { mode: 'regex' }), rule('arrakis'), rule('[', { mode: 'regex' })], { id: 'bad', enabled: false }),
      profile([], { id: 'empty' }),
    ]);
    expect(errors).toHaveLength(3);
    expect(errors[0]).toEqual([]);
    expect(errors[1]?.map((e) => e.pattern)).toEqual(['(', '[']);
    expect(errors[1]?.[0]?.profileId).toBe('bad');
    expect(errors[1]?.[0]?.message).toBeTruthy();
    expect(errors[2]).toEqual([]);
  });
});

import { describe, expect, it } from 'vitest';
import {
  defaultSettings,
  formatRuleLines,
  normalizeHost,
  normalizeSettings,
  parseRuleLines,
  profilesForHost,
} from '../src/core/settings';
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
});

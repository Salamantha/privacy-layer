import type { FilterAction, FilterRule, Profile, Settings } from './types';

const ACTIONS: readonly FilterAction[] = ['hide', 'collapse', 'blur'];

export function defaultSettings(): Settings {
  return {
    version: 1,
    paused: false,
    genericSites: false,
    profiles: [
      {
        id: 'example-topic',
        name: 'Not interested: Dune',
        action: 'collapse',
        sites: [],
        enabled: false,
        rules: parseRuleLines(['dune', 'arrakis', 'atreides', 'shai-hulud', 'villeneuve'].join('\n')),
      },
      {
        id: 'work-mode',
        name: 'Work mode',
        action: 'hide',
        sites: ['github.com'],
        enabled: false,
        rules: parseRuleLines(
          ['# One rule per line. Wrap a line in /slashes/ for a regular expression.', 'my-side-project', '/^personal-/'].join('\n'),
        ),
      },
    ],
  };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asString(value: unknown, fallback: string): string {
  return typeof value === 'string' ? value : fallback;
}

function asBool(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function normalizeRule(raw: unknown, index: number): FilterRule | null {
  if (!isObject(raw) || typeof raw.pattern !== 'string') return null;
  return {
    id: asString(raw.id, `rule-${index}`),
    pattern: raw.pattern,
    mode: raw.mode === 'regex' ? 'regex' : 'keyword',
    caseSensitive: asBool(raw.caseSensitive, false),
    wholeWord: asBool(raw.wholeWord, true),
    enabled: asBool(raw.enabled, true),
  };
}

function normalizeProfile(raw: unknown, index: number): Profile | null {
  if (!isObject(raw)) return null;
  const rules = Array.isArray(raw.rules) ? raw.rules : [];
  const sites = Array.isArray(raw.sites) ? raw.sites : [];
  return {
    id: asString(raw.id, `profile-${index}`),
    name: asString(raw.name, `Profile ${index + 1}`),
    action: ACTIONS.includes(raw.action as FilterAction) ? (raw.action as FilterAction) : 'hide',
    sites: sites.filter((s): s is string => typeof s === 'string').map(normalizeHost).filter(Boolean),
    enabled: asBool(raw.enabled, true),
    rules: rules.map(normalizeRule).filter((r): r is FilterRule => r !== null),
  };
}

/** Turns anything read from storage into valid Settings, falling back to defaults. */
export function normalizeSettings(raw: unknown): Settings {
  if (!isObject(raw)) return defaultSettings();
  const profiles = Array.isArray(raw.profiles) ? raw.profiles : [];
  return {
    version: 1,
    paused: asBool(raw.paused, false),
    genericSites: asBool(raw.genericSites, false),
    profiles: profiles.map(normalizeProfile).filter((p): p is Profile => p !== null),
  };
}

/** "https://www.Example.com/path" -> "example.com" */
export function normalizeHost(input: string): string {
  let host = input.trim().toLowerCase();
  host = host.replace(/^[a-z]+:\/\//, '').split(/[/?#]/)[0] ?? '';
  host = host.replace(/:\d+$/, '').replace(/^www\./, '');
  return host;
}

export function hostMatches(hostname: string, site: string): boolean {
  const host = normalizeHost(hostname);
  return host === site || host.endsWith(`.${site}`);
}

/** The profiles that should run on a page with this hostname. */
export function profilesForHost(settings: Settings, hostname: string): Profile[] {
  if (settings.paused) return [];
  return settings.profiles.filter(
    (p) => p.enabled && (p.sites.length === 0 || p.sites.some((site) => hostMatches(hostname, site))),
  );
}

/** A whitespace-separated option suffix at the end of a rule line: `!cs`, `!partial` or `!off`. */
const TRAILING_FLAG = /\s+!(cs|partial|off)$/i;

/**
 * Parses the one-rule-per-line text format used by the options page.
 * Blank lines and lines starting with # are ignored; /pattern/ is a regex rule.
 * Optional suffixes, separated by whitespace and in any order:
 * - `!cs`: case sensitive
 * - `!partial`: keywords also match inside longer words (ignored for regexes)
 * - `!off`: the rule is kept but disabled (`enabled: false`)
 * A line that is only a flag (e.g. `!cs`) is a plain keyword.
 */
export function parseRuleLines(text: string): FilterRule[] {
  const rules: FilterRule[] = [];
  for (const rawLine of text.split(/\r?\n/)) {
    let line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;

    let caseSensitive = false;
    let partial = false;
    let enabled = true;
    for (let flag = TRAILING_FLAG.exec(line); flag; flag = TRAILING_FLAG.exec(line)) {
      const name = flag[1]!.toLowerCase();
      if (name === 'cs') caseSensitive = true;
      else if (name === 'partial') partial = true;
      else enabled = false;
      line = line.slice(0, flag.index);
    }

    const regex = /^\/(.+)\/$/.exec(line);
    const rule: FilterRule = {
      id: `rule-${rules.length}`,
      pattern: regex ? regex[1]! : line,
      mode: regex ? 'regex' : 'keyword',
      enabled,
    };
    if (caseSensitive) rule.caseSensitive = true;
    if (partial && !regex) rule.wholeWord = false;
    rules.push(rule);
  }
  return rules;
}

/** Inverse of parseRuleLines: one line per rule, with `!cs` / `!partial` / `!off` suffixes where they apply. */
export function formatRuleLines(rules: readonly FilterRule[]): string {
  return rules
    .map((r) => {
      let line = r.mode === 'regex' ? `/${r.pattern}/` : r.pattern;
      if (r.caseSensitive) line += ' !cs';
      if (r.mode === 'keyword' && r.wholeWord === false) line += ' !partial';
      if (!r.enabled) line += ' !off';
      return line;
    })
    .join('\n');
}

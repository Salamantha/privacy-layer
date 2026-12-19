import type { FilterAction, FilterRule, MatchResult, Profile } from './types';

const WORD_CHAR = '[\\p{L}\\p{N}_]';

/** Stronger actions win when several profiles match the same item. */
const ACTION_STRENGTH: Record<FilterAction, number> = { blur: 1, collapse: 2, hide: 3 };

export interface RuleError {
  profileId: string;
  ruleId: string;
  message: string;
}

interface CompiledRule {
  regex: RegExp;
  result: MatchResult;
}

export function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Builds the RegExp for a rule. Throws on empty or invalid patterns. */
export function ruleToRegExp(rule: FilterRule): RegExp {
  const flags = rule.caseSensitive ? 'u' : 'iu';
  const pattern = rule.pattern.trim();
  if (!pattern) throw new Error('Pattern is empty');

  if (rule.mode === 'regex') return new RegExp(pattern, flags);

  // Keywords: any run of whitespace in the phrase matches any run of whitespace in the text.
  const body = pattern.split(/\s+/).map(escapeRegExp).join('\\s+');
  const source = rule.wholeWord === false ? body : `(?<!${WORD_CHAR})${body}(?!${WORD_CHAR})`;
  return new RegExp(source, flags);
}

export class Matcher {
  /** Profile id → name for every profile that has at least one compiled rule. */
  readonly profileNames: ReadonlyMap<string, string>;

  constructor(private readonly rules: readonly CompiledRule[]) {
    this.profileNames = new Map(rules.map(({ result }) => [result.profileId, result.profileName]));
  }

  get size(): number {
    return this.rules.length;
  }

  /** Returns the strongest matching rule for the text, or null. */
  match(text: string): MatchResult | null {
    if (!text) return null;
    let best: MatchResult | null = null;
    for (const { regex, result } of this.rules) {
      if (best && ACTION_STRENGTH[result.action] <= ACTION_STRENGTH[best.action]) continue;
      if (regex.test(text)) {
        best = result;
        if (best.action === 'hide') break;
      }
    }
    return best;
  }
}

/** Compiles the enabled rules of the enabled profiles. Invalid rules are skipped and reported. */
export function compileProfiles(profiles: readonly Profile[]): { matcher: Matcher; errors: RuleError[] } {
  const compiled: CompiledRule[] = [];
  const errors: RuleError[] = [];

  for (const profile of profiles) {
    if (!profile.enabled) continue;
    for (const rule of profile.rules) {
      if (!rule.enabled) continue;
      try {
        compiled.push({
          regex: ruleToRegExp(rule),
          result: {
            profileId: profile.id,
            profileName: profile.name,
            ruleId: rule.id,
            pattern: rule.pattern,
            action: profile.action,
          },
        });
      } catch (err) {
        errors.push({ profileId: profile.id, ruleId: rule.id, message: (err as Error).message });
      }
    }
  }

  return { matcher: new Matcher(compiled), errors };
}

export interface ProfileRuleError extends RuleError {
  pattern: string;
}

/**
 * Validates every rule of every profile, including disabled ones, so a profile
 * can't be saved with a rule that would silently be skipped once it is enabled.
 * The result is aligned with `profiles`: entry i holds the errors of profiles[i].
 */
export function validateProfiles(profiles: readonly Profile[]): ProfileRuleError[][] {
  return profiles.map((profile) =>
    profile.rules.flatMap((rule) => {
      try {
        ruleToRegExp(rule);
        return [];
      } catch (err) {
        return [{ profileId: profile.id, ruleId: rule.id, pattern: rule.pattern, message: (err as Error).message }];
      }
    }),
  );
}

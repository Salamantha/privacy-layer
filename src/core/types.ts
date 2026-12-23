/** How a rule's pattern is interpreted. */
export type MatchMode = 'keyword' | 'regex';

/**
 * What happens to a matching item.
 * - hide: removed from view entirely
 * - collapse: replaced by a small "hidden" bar the user can expand
 * - blur: stays in place but blurred, with a "Blurred by Privacy Layer" label above it, until clicked
 */
export type FilterAction = 'hide' | 'collapse' | 'blur';

export interface FilterRule {
  id: string;
  /** Raw pattern: a keyword/phrase, or a regular expression source when mode is 'regex'. */
  pattern: string;
  mode: MatchMode;
  caseSensitive?: boolean;
  /** Keywords only: require word boundaries around the keyword (default true). */
  wholeWord?: boolean;
  enabled: boolean;
}

/** A named group of rules, e.g. "Dune spoilers" or "Work mode". */
export interface Profile {
  id: string;
  name: string;
  action: FilterAction;
  rules: FilterRule[];
  /** Hostnames this profile applies to (subdomains included). Empty = every supported site. */
  sites: string[];
  enabled: boolean;
}

export interface Settings {
  version: 1;
  /** Global kill switch: nothing is filtered while paused. */
  paused: boolean;
  /** Also filter generic <article> elements on sites without a dedicated adapter. */
  genericSites: boolean;
  profiles: Profile[];
}

export interface MatchResult {
  profileId: string;
  profileName: string;
  ruleId: string;
  pattern: string;
  action: FilterAction;
}

import { hostMatches } from './settings';

/**
 * Tells the scanner which elements on a site are one "item" (a post, a video tile, a repo row).
 * Sites change their markup often: keep selectors here, small and easy to update.
 */
export interface SiteAdapter {
  id: string;
  hosts: string[];
  itemSelector: string;
}

export const SITE_ADAPTERS: readonly SiteAdapter[] = [
  { id: 'instagram', hosts: ['instagram.com'], itemSelector: 'article' },
  { id: 'x', hosts: ['x.com', 'twitter.com'], itemSelector: 'article[data-testid="tweet"]' },
  {
    id: 'reddit',
    hosts: ['reddit.com'],
    itemSelector: 'shreddit-post, div[data-testid="post-container"], .thing.link',
  },
  {
    id: 'youtube',
    hosts: ['youtube.com'],
    itemSelector:
      'ytd-rich-item-renderer, ytd-video-renderer, ytd-compact-video-renderer, ytd-reel-item-renderer, ytd-grid-video-renderer',
  },
  {
    id: 'github',
    hosts: ['github.com'],
    itemSelector: '#user-repositories-list li, [data-testid="results-list"] > div, .dashboard-sidebar li, .pinned-item-list-item',
  },
  { id: 'linkedin', hosts: ['linkedin.com'], itemSelector: '.feed-shared-update-v2' },
];

/** Used on other sites only when Settings.genericSites is on. */
export const GENERIC_ADAPTER: SiteAdapter = {
  id: 'generic',
  hosts: [],
  itemSelector: 'article, [role="article"]',
};

export function adapterForHost(hostname: string, genericSites: boolean): SiteAdapter | null {
  const adapter = SITE_ADAPTERS.find((a) => a.hosts.some((h) => hostMatches(hostname, h)));
  if (adapter) return adapter;
  return genericSites ? GENERIC_ADAPTER : null;
}

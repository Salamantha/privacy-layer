import { describe, expect, it } from 'vitest';
import { actionIconState } from '../src/core/action-icon';
import manifest from '../static/manifest.json';

describe('actionIconState', () => {
  it('uses the normal icon while active', () => {
    const state = actionIconState(false);
    expect(state.path).toEqual({ '16': 'icons/icon-16.png', '32': 'icons/icon-32.png' });
    expect(state.title).toBe('Privacy Layer');
  });

  it('uses the grey icon and a paused title while paused', () => {
    const state = actionIconState(true);
    expect(state.path).toEqual({ '16': 'icons/icon-paused-16.png', '32': 'icons/icon-paused-32.png' });
    expect(state.title).toContain('paused');
  });

  it('matches the manifest default icon and title when active', () => {
    expect(manifest.action.default_icon).toEqual(actionIconState(false).path);
    expect(manifest.action.default_title).toBe(actionIconState(false).title);
  });
});

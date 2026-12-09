/** Toolbar icon state: paths are relative to the extension root (see static/icons/). */
export interface ActionIconState {
  path: Record<'16' | '32', string>;
  title: string;
}

/** The toolbar icon and tooltip to show for the global paused flag. */
export function actionIconState(paused: boolean): ActionIconState {
  const prefix = paused ? 'icons/icon-paused' : 'icons/icon';
  return {
    path: { '16': `${prefix}-16.png`, '32': `${prefix}-32.png` },
    title: paused ? 'Privacy Layer (paused)' : 'Privacy Layer',
  };
}

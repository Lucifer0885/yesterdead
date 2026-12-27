/** The panel shows one of these at a time. */
const VIEWS = ['panel-main', 'board', 'journal', 'upgrades', 'save', 'save-confirm'] as const;
export type View = (typeof VIEWS)[number];

export function showView(view: View): void {
  for (const id of VIEWS) (document.getElementById(id) as HTMLElement).hidden = id !== view;
}

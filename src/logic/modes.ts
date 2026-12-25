/** Story keeps what you learn when you die. In Fresh Grave every run starts from nothing. */
export const MODES = ['story', 'grave'] as const;
export type Mode = (typeof MODES)[number];
export const MODE_NAMES: Record<Mode, string> = { story: 'Story', grave: 'Fresh Grave' };

export const isMode = (value: unknown): value is Mode => (MODES as readonly unknown[]).includes(value);

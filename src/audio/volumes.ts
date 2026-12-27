/** How loud the player wants things, from 0 to 1. Remembered in this browser. */
export type Channel = 'music' | 'effects';

const KEY = 'yesterdead.volume.v1';
const volumes: Record<Channel, number> = { music: 0.7, effects: 0.8 };

try {
  const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null');
  if (saved && typeof saved === 'object') {
    for (const channel of ['music', 'effects'] as const) {
      const value = (saved as Record<string, unknown>)[channel];
      if (typeof value === 'number' && value >= 0 && value <= 1) volumes[channel] = value;
    }
  }
} catch {
  // Private modes and damaged data both get the usual volumes.
}

export const volumeOf = (channel: Channel): number => volumes[channel];

export function saveVolume(channel: Channel, value: number): void {
  volumes[channel] = Math.min(1, Math.max(0, value));
  try {
    localStorage.setItem(KEY, JSON.stringify(volumes));
  } catch {
    // It still holds until the page closes.
  }
}

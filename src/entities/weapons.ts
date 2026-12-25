interface WeaponBase {
  name: string;
  damage: number;
  /** Milliseconds: before the hit, while it can hit, and after it. */
  windup: number;
  strike: number;
  recovery: number;
  knockback: number;
}

export interface MeleeWeapon extends WeaponBase {
  kind: 'melee';
  reach: number;
  /** Width of the swing in radians. Narrow ones are drawn as a thrust. */
  arc: number;
  /** Speed of the small step forward that goes with a swing. */
  lunge: number;
}

export interface RangedWeapon extends WeaponBase {
  kind: 'ranged';
  shotSpeed: number;
}

export type Weapon = MeleeWeapon | RangedWeapon;

const degrees = Math.PI / 180;

export const WEAPONS = {
  sword: {
    kind: 'melee', name: 'Sword', damage: 2, windup: 60, strike: 90, recovery: 160,
    knockback: 150, reach: 25, arc: 115 * degrees, lunge: 70,
  },
  spear: {
    kind: 'melee', name: 'Spear', damage: 3, windup: 120, strike: 90, recovery: 240,
    knockback: 210, reach: 39, arc: 24 * degrees, lunge: 120,
  },
  hammer: {
    kind: 'melee', name: 'Hammer', damage: 6, windup: 300, strike: 100, recovery: 320,
    knockback: 330, reach: 28, arc: 200 * degrees, lunge: 40,
  },
  bow: {
    kind: 'ranged', name: 'Bow', damage: 2, windup: 210, strike: 40, recovery: 200,
    knockback: 90, shotSpeed: 290,
  },
} satisfies Record<string, Weapon>;

export type WeaponId = keyof typeof WEAPONS;
export const WEAPON_IDS = Object.keys(WEAPONS) as WeaponId[];

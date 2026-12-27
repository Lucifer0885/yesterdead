import type { FoeKind } from '../../logic/foes';
import type { Foe, Stage } from '../foe';
import { Chorister, Mourner } from './chapel';
import { Husk, Ram, Spitter } from './common';
import { Gravedigger, Pallbearer } from './crypt';
import { Bellows, Cinder, Slag } from './foundry';
import { HiredKnife, Hound } from './garden';
import { Forge } from './forge';
import { Lake } from './lake';
import { Organ } from './organ';
import { PaidMan } from './paid-man';
import { Sexton } from './sexton';
import { Dancer, Dragger } from './winter';

const KINDS: Record<FoeKind, new (arena: Stage, x: number, y: number, kind: FoeKind, texture?: string) => Foe> = {
  husk: Husk, spitter: Spitter, ram: Ram,
  gravedigger: Gravedigger, pallbearer: Pallbearer,
  mourner: Mourner, chorister: Chorister,
  hound: Hound, hired: HiredKnife,
  slag: Slag, cinder: Cinder, bellows: Bellows,
  dancer: Dancer, dragger: Dragger,
  sexton: Sexton, organ: Organ, paid: PaidMan, forge: Forge, lake: Lake,
};

/** Husks are the local dead, so they look the part in each place. */
export const createFoe = (arena: Stage, x: number, y: number, kind: FoeKind, place: string): Foe =>
  new KINDS[kind](arena, x, y, kind, kind === 'husk' ? `husk-${place}` : kind);

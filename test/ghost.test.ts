import { describe, expect, it } from 'vitest';
import { GhostBrain, type GhostView } from '../src/logic/ghost-brain';
import { Graveyard, type GhostRecord } from '../src/logic/graveyard';
import { type Habits, HabitRecorder } from '../src/logic/habits';

const habits: Habits = { range: 50, pace: 1, dodge: 0.5, rolls: { toward: 0, side: 1, away: 0 }, strafe: 0.5 };
const view: GhostView = {
  now: 0, distance: 50, toHero: 0, path: 0, sees: true, threatened: false, threatMs: 100,
  canRoll: true, canAttack: true, blocked: false,
};

function fakeStorage(initial?: string) {
  let saved: string | null = initial ?? null;
  return {
    getItem: () => saved,
    setItem: (_: string, value: string) => {
      saved = value;
    },
  };
}

describe('habits', () => {
  it('tells a careful archer from a brawler', () => {
    const archer = new HabitRecorder();
    const brawler = new HabitRecorder();
    for (let i = 0; i < 1800; i++) {
      archer.fight(16, 110, 0, Math.PI);
      brawler.fight(16, 22, 0, Math.PI / 2);
      if (i % 90 === 0) archer.attack();
      if (i % 25 === 0) brawler.attack();
    }
    for (let i = 0; i < 12; i++) {
      archer.threat(true);
      archer.roll(Math.PI, 0);
      brawler.threat(false);
      brawler.roll(0.1, 0);
    }
    const a = archer.summary();
    const b = brawler.summary();
    expect(a.range).toBeGreaterThan(95);
    expect(b.range).toBeLessThan(30);
    expect(b.pace).toBeGreaterThan(a.pace * 2);
    expect(a.dodge).toBeGreaterThan(0.7);
    expect(b.dodge).toBeLessThan(0.2);
    expect(a.rolls.away).toBeGreaterThan(0.7);
    expect(b.rolls.toward).toBeGreaterThan(0.7);
    expect(b.strafe).toBeGreaterThan(0.8);
    expect(a.strafe).toBeLessThan(0.2);
  });
});

describe('ghost brain', () => {
  const dodges = (dodge: number) => {
    let count = 0;
    for (let i = 0; i < 1000; i++) {
      const brain = new GhostBrain({ ...habits, dodge }, 25);
      brain.decide({ ...view, threatened: true });
      if (brain.decide({ ...view, now: 100, threatened: true }).roll) count++;
    }
    return count;
  };

  it('dodges about as often as the player did', () => {
    expect(dodges(0.2)).toBeGreaterThan(140);
    expect(dodges(0.2)).toBeLessThan(260);
    expect(dodges(0.6)).toBeGreaterThan(530);
  });

  it('closes in, then attacks once it is in reach', () => {
    const brain = new GhostBrain(habits, 25);
    brain.decide(view);
    const chase = brain.decide({ ...view, now: 5000 });
    expect(chase.attack).toBe(false);
    expect(chase.moveX).toBeCloseTo(1);
    expect(brain.decide({ ...view, now: 5100, distance: 20 }).attack).toBe(true);
    expect(brain.decide({ ...view, now: 5116, distance: 20 }).attack).toBe(false);
  });

  it('keeps the usual distance between attacks', () => {
    expect(new GhostBrain(habits, 25).decide({ ...view, distance: 100 }).moveX).toBeGreaterThan(0);
    expect(new GhostBrain(habits, 25).decide({ ...view, distance: 20 }).moveX).toBeLessThan(0);
  });

  it('follows the path when it cannot see the hero', () => {
    const intent = new GhostBrain(habits, 25).decide({ ...view, now: 9000, sees: false, path: Math.PI / 2 });
    expect(intent.moveY).toBeCloseTo(1);
    expect(intent.attack).toBe(false);
  });
});

describe('graveyard', () => {
  const ghost: GhostRecord = { arms: { id: 'spear', level: 1 }, upgrades: ['second'], habits, kills: 9, killer: 'ram', diedAt: 1, xp: 5 };

  it('keeps one ghost per floor until it is put to rest', () => {
    const yard = new Graveyard(fakeStorage(), 'test');
    yard.bury(2, ghost);
    yard.bury(4, { ...ghost, kills: 20 });
    yard.bury(2, { ...ghost, kills: 11 });
    expect(yard.ghostOn(2)?.kills).toBe(11);
    expect(yard.ghostOn(3)).toBeNull();
    yard.putToRest(2);
    expect(yard.ghostOn(2)).toBeNull();
    expect(yard.ghostOn(4)?.kills).toBe(20);
  });

  it('still reads ghosts from before there were upgrades', () => {
    const { upgrades: _, xp: __, ...old } = ghost;
    expect(new Graveyard(fakeStorage(JSON.stringify({ 1: old })), 'test').ghostOn(1)).toEqual({ ...ghost, upgrades: [], xp: 0 });
  });

  it('ignores damaged or edited saves', () => {
    const bad = [
      'not json', 'null', '[]', '{"1":null}', '{"1":{}}',
      JSON.stringify({ 1: { ...ghost, arms: { id: 'cannon', level: 0 } } }),
      JSON.stringify({ 1: { ...ghost, arms: { id: 'bow', level: 99 } } }),
      JSON.stringify({ 1: { ...ghost, upgrades: ['laser'] } }),
      JSON.stringify({ 1: { ...ghost, xp: -4 } }),
      JSON.stringify({ 1: { ...ghost, habits: { ...habits, range: 'far' } } }),
    ];
    for (const save of bad) expect(new Graveyard(fakeStorage(save), 'test').ghostOn(1), save).toBeNull();
  });

  it('survives storage that throws', () => {
    const broken = {
      getItem: () => { throw new Error('blocked'); },
      setItem: () => { throw new Error('blocked'); },
    };
    const yard = new Graveyard(broken, 'test');
    yard.bury(1, ghost);
    expect(yard.ghostOn(1)).toBeNull();
  });
});

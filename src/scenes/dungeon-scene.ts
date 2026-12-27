import * as Phaser from 'phaser';
import type { Actor, Arena, Shot, Swing } from '../entities/actor';
import { Fighter, PLAYER_STYLE } from '../entities/fighter';
import { Foe } from '../entities/foe';
import { createFoe } from '../entities/foes';
import { Boss } from '../entities/foes/boss';
import { Ghost } from '../entities/ghost';
import { type Arms, armsName, MAX_LEVEL, WEAPON_IDS, type WeaponId, WEAPONS } from '../entities/weapons';
import { hud } from '../hud';
import { type Mark, minimap } from '../minimap';
import { setKnown, showUpgrades } from '../upgrades-view';
import { centre, doorways, type Dungeon, generateDungeon, type Room } from '../logic/dungeon';
import { BOSSES, crowd, type FoeKind, fillRoom, HEAVY_LAP, lapOf, statsOf } from '../logic/foes';
import type { GhostRecord } from '../logic/graveyard';
import { type Mode, MODE_NAMES } from '../logic/modes';
import type { Armory } from '../logic/progress';
import { AT_REST, KILLS_FOR_GHOST, type SharedGhost, WALKED_AWAY } from '../logic/shared';
import { Explored } from '../logic/explored';
import { distanceField, type Grid, lineOfSight, type Point } from '../logic/grid';
import { HabitRecorder } from '../logic/habits';
import { inSwing } from '../logic/hit';
import type { Intent } from '../logic/intent';
import { Rng } from '../logic/rng';
import { describe, gain, ghostKnows, type Growth, inSentence, kindOf, listUpgrades, mostOf, offer, openUpgrades, timesTaken, UPGRADES, type UpgradeId, GHOST_XP, xpFor } from '../logic/upgrades';
import { fetchGhosts, newId, sendRun, takeGhosts } from '../online';
import { enterPlace, muffleMusic, play, setMood, type SoundName, toggleMute, unlockSound } from '../sound';
import { whenStoryChanges } from '../save-view';
import { graveyards, journal, met, storySave } from '../saves';
import { bossWordsFor, chapterFor, ENDING, ENDING_PLACE, NOBODY_COMES, type Note, NOTES, WREN_COMES } from '../story';
import { createTextures } from '../textures';
import { type Theme, themeFor, THEMES } from '../themes';
import { createPlace, TILE, Tiles } from '../tiles';
import { type Host, Keepsakes } from './keepsakes';
import { type ShardHost, Shards } from './shards';

/** What carries over from one floor to the next. */
interface Run {
  id: string;
  mode: Mode;
  floor: number;
  hp: number;
  arms: Arms;
  kills: number;
  habits: HabitRecorder;
  growth: Growth;
  upgrades: UpgradeId[];
  /** Story only: every weapon carried so far, at its best level. */
  armory: Armory;
  /** What is on offer for each weapon, kept until something is chosen so that looking away changes nothing. */
  offers: Partial<Record<WeaponId, UpgradeId[]>>;
  /** Choices the player put off. Only a new level opens the panel by itself again. */
  postponed: number;
  /** Time spent on the floors above. */
  seconds: number;
}

interface Projectile {
  image: Phaser.GameObjects.Image;
  owner: Actor;
  shot: Shot;
  bornAt: number;
  struck: Set<Actor>;
}

interface Fire {
  x: number;
  y: number;
  radius: number;
  litAt: number;
  until: number;
  owner: Actor;
}

interface Pickup {
  image: Phaser.GameObjects.Image;
  item: Arms | Note | Keepsake | 'heart';
}

/** What a boss leaves behind. */
interface Keepsake { keepsake: UpgradeId }

const isNote = (item: Pickup['item']): item is Note => typeof item === 'object' && 'text' in item;
const isKeep = (item: Pickup['item']): item is Keepsake => typeof item === 'object' && 'keepsake' in item;
const isArms = (item: Pickup['item']): item is Arms => typeof item === 'object' && 'level' in item;

/** Each piece of XP in a row sounds one note higher, in semitones. */
const XP_NOTES = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];

const MAX_HP = 6;
const HEART_CHANCE = 0.16;
/** One room in this many has nobody in it, only a heart to come back for. Fewer each time the days start over. */
const QUIET_ROOMS = 4;
const USE_RANGE = 20;
/** A press slightly too early still counts for this long. */
const BUFFER_MS = 140;
const WORLD_VIEW = { width: 330, height: 210 };

/** An enemy this close counts as being in a fight. */
const FIGHT_RANGE = 150;
/** A roll this recent counts as dodging an attack. */
const DODGE_MS = 400;
/** How long the title of a floor stays up. */
const ARRIVAL_MS = 5500;
/** Nothing can hurt the hero for this long after choosing an upgrade. */
const BACK_MS = 500;
/** Awake enemies this close make it a fight, as far as the music is concerned. */
const BATTLE_RANGE = 190;
/** What the ground of each place sounds like underfoot. */
const STEPS: Record<string, SoundName> = { crypt: 'step', chapel: 'stepWet', garden: 'stepSoft', foundry: 'stepMetal', winter: 'stepSnow' };

const SPITE_KNOCKBACK = 280;
const STUN_MS = 1000;
/** How far behind an enemy a wall may be for Pin. */
const PIN_RANGE = 20;
/** New flames are seen before they are felt. */
const KINDLE_MS = 300;
/** The hero must be this far into a boss's room before it closes. */
const DOORSTEP = 22;
/** Shorter than on arrival, because the fight has started. */
const BOSS_TITLE_MS = 3200;
/** How long a message stays up. */
const MESSAGE_MS = 5000;

const newRun = (): Run => ({
  id: newId(), mode: 'grave', floor: 1, hp: MAX_HP, armory: {}, arms: { id: 'sword', level: 0 }, kills: 0, habits: new HabitRecorder(), seconds: 0,
  growth: { level: 1, xp: 0, picks: 0 }, upgrades: [], offers: {}, postponed: 0,
});

/** A Story run starts with everything learned so far. */
function storyRun(weapon: WeaponId): Run {
  const { growth, upgrades, armory } = storySave.load();
  return {
    ...newRun(), mode: 'story', growth, upgrades, armory, arms: { id: weapon, level: armory[weapon] ?? 0 },
    hp: MAX_HP + timesTaken(upgrades, 'heart'),
  };
}

/** Asked for before they are needed, so starting never waits for the network. */
function fetchFirstFloors(): void {
  void fetchGhosts('grave', 1, 0);
  void fetchGhosts('story', 1, storySave.load().upgrades.length);
}

const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

fetchFirstFloors();

export class DungeonScene extends Phaser.Scene implements Arena {
  now = 0;
  grid!: Grid;
  hero!: Fighter;
  pathToHero!: Int16Array;
  private run!: Run;
  private theme!: Theme;
  private dungeon!: Dungeon;
  private explored!: Explored;
  private foes: Foe[] = [];
  private ghosts: Ghost[] = [];
  private ghostRecord: GhostRecord | null = null;
  private strangers: SharedGhost[] = [];
  private lastRollAt = -Infinity;
  private projectiles: Projectile[] = [];
  private pickups: Pickup[] = [];
  private fires: Fire[] = [];
  private walls!: Phaser.Tilemaps.TilemapLayer;
  /** Introductions wait until then, so they do not cut another message short. */
  private quietUntil = 0;
  private stairs!: Phaser.GameObjects.Image;
  /** Comes to the stairs of the last place once the lake is beaten and every note is found. */
  private wren: Phaser.GameObjects.Image | null = null;
  /** Holds the stairs until it is beaten. */
  private boss: Boss | null = null;
  private lock: Phaser.GameObjects.Image | null = null;
  /** Doorways that closed behind the hero, and the tiles they had. */
  private sealed: (Point & { tile: number })[] = [];
  private keepsakes!: Keepsakes;
  private shards!: Shards;
  /** Waits for the next frame, because others in the room may be part of the same blow. */
  private bossBeaten = false;
  private ground!: Phaser.GameObjects.Graphics;
  private trails!: Phaser.GameObjects.Graphics;
  private darkness!: Phaser.GameObjects.Image;
  private specks!: Phaser.GameObjects.Particles.ParticleEmitter;
  private keys!: Record<'W' | 'A' | 'S' | 'D' | 'UP' | 'LEFT' | 'DOWN' | 'RIGHT', Phaser.Input.Keyboard.Key>;
  private hitStopMs = 0;
  /** Waits for the next frame, because an actor must not die in the middle of its own move. */
  private spiteful = false;
  private tumbled = new Set<Actor>();
  private heroTile = -1;
  private attackWantedUntil = 0;
  private rollWantedUntil = 0;
  private stopped = false;
  private over = false;
  /** Behind the title screen there is a floor, but no run. */
  private backdrop = false;
  private choosingMode = false;
  /** The upgrades page is open, straight from the game. */
  private listing = false;
  /** Choices left over from before this floor. They wait until its title has been read. */
  private leftOver = 0;

  constructor() {
    super('dungeon');
  }

  init(data: Partial<Run>): void {
    this.backdrop = data.id === undefined;
    this.choosingMode = false;
    this.listing = false;
    this.run = { ...newRun(), ...data };
    const { mode, floor, upgrades } = this.run;
    this.leftOver = this.run.growth.picks;
    this.theme = themeFor(this.run.floor);
    this.now = 0;
    this.foes = [];
    this.wren = null;
    this.boss = null;
    this.lock = null;
    this.sealed = [];
    this.bossBeaten = false;
    this.keepsakes = new Keepsakes(this.keepsakeHost());
    this.shards = new Shards(this.shardHost());
    this.ghosts = [];
    this.ghostRecord = this.backdrop ? null : graveyards[mode].ghostOn(floor);
    this.strangers = this.backdrop ? [] : takeGhosts(mode, floor).slice(0, floor < 3 ? 1 : 2);
    if (!this.backdrop) void fetchGhosts(mode, floor + 1, upgrades.length);
    this.lastRollAt = -Infinity;
    this.projectiles = [];
    this.pickups = [];
    this.fires = [];
    this.quietUntil = 0;
    this.hitStopMs = 0;
    this.spiteful = false;
    this.tumbled.clear();
    this.heroTile = -1;
    this.attackWantedUntil = 0;
    this.rollWantedUntil = 0;
    this.stopped = false;
    this.over = false;
  }

  create(): void {
    if (!this.textures.exists('player')) createTextures(this);
    const rng = new Rng(Math.floor(Math.random() * 2 ** 32));
    this.dungeon = generateDungeon(rng, this.theme.layout, BOSSES[this.theme.id].room);
    this.grid = this.dungeon.grid;
    this.explored = new Explored(this.grid, this.dungeon.rooms);
    minimap.start(this.grid, this.theme, !this.backdrop);
    const place = createPlace(this, this.theme);
    this.walls = this.buildMap(rng, place.tiles);

    const start = this.toWorld(centre(this.dungeon.rooms[this.dungeon.startRoom]));
    this.hero = new Fighter(this, start.x, start.y, {
      texture: 'player', side: 'player', name: 'You', maxHp: MAX_HP + timesTaken(this.run.upgrades, 'heart'), arms: this.run.arms,
      upgrades: this.run.upgrades, style: PLAYER_STYLE, alpha: 1,
    });
    this.hero.hp = this.run.hp;
    this.updatePath();

    const exit = this.toWorld(centre(this.dungeon.rooms[this.dungeon.exitRoom]));
    this.stairs = this.add.image(exit.x, exit.y, place.stairs).setDepth(-8);
    this.populate(rng);
    this.physics.add.collider([this.hero, ...this.foes, ...this.ghosts], this.walls);
    this.physics.add.collider(this.foes, this.foes);

    this.ground = this.add.graphics().setDepth(-4);
    this.trails = this.add.graphics().setDepth(5000);
    this.specks = this.add.particles(0, 0, 'speck', {
      speed: { min: 30, max: 130 }, lifespan: { min: 150, max: 420 }, scale: { start: 1, end: 0 }, emitting: false,
    }).setDepth(5001);
    this.darkness = this.add.image(start.x, start.y, 'dark').setDepth(9000).setTint(this.theme.night);
    this.addDrift();

    this.setUpInput();
    this.setUpCamera();
    this.refreshHud();
    enterPlace(this.theme.id, this.backdrop);
    muffleMusic(false);
    if (this.backdrop) this.showStart();
    else this.announceArrival();
  }

  private announceArrival(): void {
    const chapter = chapterFor(this.theme.id);
    const again = this.run.floor > THEMES.length;
    if (!this.isStory) hud.arrive(`Floor ${this.run.floor}`, this.theme.name, '');
    else hud.arrive(again ? `${chapter.day}, again` : chapter.day, this.theme.name, again ? chapter.introAgain : chapter.intro);
    const lines = this.ghosts.map(({ owner, displayName, arms, upgrades }) => {
      const held = armsName(arms).toLowerCase();
      const knows = upgrades.length > 0 ? ` It knows ${listUpgrades(upgrades)}.` : '';
      const xp = this.ghostRecord?.xp ?? 0;
      if (!owner) return `Your ghost is on this floor, holding your ${held}${xp > 0 ? ` and ${xp} XP` : ''}.${knows}`;
      const victims = owner.victims > 0 ? ` Victims: ${owner.victims}.` : '';
      return `${displayName} is on this floor, holding a ${held}.${knows}${victims}`;
    });
    const lap = lapOf(this.run.floor);
    if (lap > 0 && lapOf(this.run.floor - 1) < lap) {
      lines.unshift(`The days start over. There are more of the dead now, they are stronger, and ${lap <= HEAVY_LAP ? 'the bosses have learned something new' : 'the bosses rest less'}.${lap === HEAVY_LAP ? ' From here on, every blow takes one heart more.' : ''}`);
    }
    if (this.pickups.some(({ item }) => isNote(item))) lines.push('There is a note somewhere on this floor.');
    // Sent even when empty, so a message from the last floor does not linger.
    this.announce(lines.join('\n'));
  }

  private announce(text: string): void {
    hud.announce(text);
    this.quietUntil = this.now + (text === '' ? 0 : MESSAGE_MS);
  }

  /** A word about each enemy the first time it comes for the player. */
  private introduce(): void {
    if (this.now < this.quietUntil) return;
    const foe = this.foes.find(({ awake, kind }) => awake && statsOf(kind).hint && !met.has(kind));
    if (!foe) return;
    met.add(foe.kind);
    const { name, story, hint } = statsOf(foe.kind);
    this.announce(`${name}. ${this.isStory ? `${story} ` : ''}${hint}`);
  }

  // --- Setting up a floor -------------------------------------------------

  private toWorld(tile: { x: number; y: number }): { x: number; y: number } {
    return { x: (tile.x + 0.5) * TILE, y: (tile.y + 0.5) * TILE };
  }

  private buildMap(rng: Rng, sheet: string): Phaser.Tilemaps.TilemapLayer {
    const { grid } = this;
    const data = Array.from({ length: grid.height }, (_, y) =>
      Array.from({ length: grid.width }, (_, x) => {
        if (!grid.isOpen(x, y)) {
          if (!grid.isOpen(x, y + 1)) return Tiles.wallTop;
          return Tiles.wallFace[rng.chance(0.25) ? 1 : 0];
        }
        if (rng.chance(0.05)) return rng.pick(Tiles.detail);
        return rng.chance(0.8) ? Tiles.floor[0] : rng.pick(Tiles.floor);
      }),
    );
    const map = this.make.tilemap({ data, tileWidth: TILE, tileHeight: TILE });
    const tiles = map.addTilesetImage(sheet);
    const layer = tiles && map.createLayer(0, tiles, 0, 0);
    if (!layer) throw new Error('Could not build the tilemap');
    layer.setDepth(-10);
    map.setCollision([Tiles.wallTop, ...Tiles.wallFace]);
    return layer as Phaser.Tilemaps.TilemapLayer;
  }

  /** Dust, bubbles, fireflies, sparks or snow around the player. With reduced motion they only fade in place. */
  private addDrift(): void {
    const { colour, alpha, speedX, speedY, everyMs } = this.theme.drift;
    const pace = calm.matches ? 0 : 1;
    // Following, rather than moving the emitter, leaves specks where they are as the player walks.
    const drift = this.add.particles(0, 0, 'speck', {
      // A zone, because a plain x and y range is ignored while following.
      emitZone: new Phaser.GameObjects.Particles.Zones.RandomZone(new Phaser.Geom.Rectangle(-260, -170, 520, 340)),
      speedX: { min: speedX[0] * pace, max: speedX[1] * pace }, speedY: { min: speedY[0] * pace, max: speedY[1] * pace },
      lifespan: 4500, frequency: everyMs, scale: { min: 0.5, max: 1 }, tint: colour,
      alpha: { onEmit: () => 0, onUpdate: (_particle, _key, t) => alpha * Math.sin(Math.PI * t) },
    }).setDepth(8000);
    drift.startFollow(this.hero).fastForward(4500);
  }

  private populate(rng: Rng): void {
    const { rooms, startRoom, exitRoom } = this.dungeon;
    const others = rooms.filter((_, index) => index !== startRoom);
    this.placeBoss(BOSSES[this.theme.id].kind, rooms[exitRoom]);
    // Each ghost gets a room to itself, away from the stairs, so the fight is a duel.
    const choices = others.filter((room) => room !== rooms[exitRoom]);
    const ghostRooms = new Set<Room>();
    const place = (record: GhostRecord | SharedGhost, owner: SharedGhost | null) => {
      const room = choices.splice(rng.int(0, choices.length - 1), 1)[0];
      if (!room) return;
      ghostRooms.add(room);
      const spot = this.toWorld(centre(room));
      this.ghosts.push(new Ghost(this, spot.x, spot.y, this.run.floor, record, owner));
    };
    if (this.ghostRecord) place(this.ghostRecord, null);
    for (const stranger of this.strangers) place(stranger, stranger);
    // Whatever the ghosts left over. Some of it is quiet.
    const quiet = new Set<Room>();
    for (let left = Math.floor(others.length / (QUIET_ROOMS + 2 * lapOf(this.run.floor))); left > 0 && choices.length > 1; left--) {
      const room = choices.splice(rng.int(0, choices.length - 1), 1)[0];
      quiet.add(room);
      this.drop('heart', this.toWorld(centre(room)));
    }
    for (const room of choices) {
      for (const kind of fillRoom(this.theme.id, crowd(this.run.floor, room.w * room.h, rng), rng)) {
        const spot = this.spotIn(room, rng);
        this.foes.push(createFoe(this, spot.x, spot.y, kind, this.theme.id));
      }
    }
    // Weapons the player does not have, away from the stairs.
    const lootRooms = [...choices];
    const weapons = WEAPON_IDS.filter((id) => id !== this.run.arms.id);
    for (let i = 0; i < (this.run.floor === 1 ? 3 : 2); i++) {
      const room = lootRooms.splice(rng.int(0, lootRooms.length - 1), 1)[0];
      const weapon = weapons.splice(rng.int(0, weapons.length - 1), 1)[0];
      if (room && weapon) this.drop({ id: weapon, level: this.run.armory[weapon] ?? 0 }, this.toWorld(centre(room)));
    }
    const note = this.isStory ? journal.nextIn(this.theme.id) : null;
    if (note) this.drop(note, this.spotIn(rng.pick(others.filter((room) => !ghostRooms.has(room) && !quiet.has(room) && room !== rooms[exitRoom])), rng));
  }

  private keepsakeHost(): Host {
    const scene = this;
    return {
      get now() { return scene.now; },
      get hero() { return scene.hero; },
      targets: () => this.enemiesOf(this.hero),
      hurt: (target, amount, angle, knockback, soft) => this.damage(target, this.hero, amount, angle, knockback, soft ? 'burn' : 'keepsake'),
      sfx: play,
      sparks: (x, y, count) => this.specks.explode(count, x, y),
    };
  }

  private shardHost(): ShardHost {
    const scene = this;
    return {
      get now() { return scene.now; },
      get hero() { return scene.hero; },
      get calm() { return calm.matches; },
      image: (x, y, texture) => this.add.image(x, y, texture).setDepth(-2),
      clear: (from, to) => lineOfSight(this.grid, TILE, from.x, from.y, to.x, to.y),
      collect: (xp, streak) => {
        play('xp', 2 ** (XP_NOTES[Math.min(streak, XP_NOTES.length - 1)] / 12));
        this.specks.explode(2, this.hero.x, this.hero.y);
        hud.gainXp();
        this.earn(xp);
      },
    };
  }

  // --- The boss -----------------------------------------------------------

  private get bossRoom(): { x: number; y: number; w: number; h: number } {
    const { x, y, w, h } = this.dungeon.rooms[this.dungeon.exitRoom];
    return { x: x * TILE, y: y * TILE, w: w * TILE, h: h * TILE };
  }

  private placeBoss(kind: FoeKind, room: Room): void {
    const at = this.toWorld(centre(room));
    const boss = createFoe(this, at.x, at.y, kind, this.theme.id);
    if (!(boss instanceof Boss)) throw new Error(`${kind} is not a boss`);
    this.boss = boss;
    this.foes.push(boss);
    this.lock = this.add.image(at.x, at.y, `lock-${this.theme.id}`).setDepth(-7);
    const { wash, line } = this.theme.lair;
    const { x, y, w, h } = this.bossRoom;
    const sheet = this.add.graphics().setDepth(-9);
    sheet.fillStyle(wash, 0.72).fillRect(x, y, w, h);
    sheet.lineStyle(1, line, 0.28);
    const rng = new Rng(room.x * 100 + room.y);
    for (let i = 0; i < 9; i++) {
      let from = { x: rng.int(x, x + w), y: rng.int(y, y + h) };
      for (let bend = 0; bend < 4; bend++) {
        const to = { x: Math.min(x + w, Math.max(x, from.x + rng.int(-26, 26))), y: Math.min(y + h, Math.max(y, from.y + rng.int(-20, 20))) };
        sheet.lineBetween(from.x, from.y, to.x, to.y);
        from = to;
      }
    }
  }

  /** Once the hero is properly inside, the doorways shut and the boss comes up. */
  private meetBoss(): void {
    const { boss, hero, grid } = this;
    if (!boss || boss.awake || !hero.alive) return;
    const { x, y, w, h } = this.bossRoom;
    if (hero.x < x + DOORSTEP || hero.y < y + DOORSTEP || hero.x > x + w - DOORSTEP || hero.y > y + h - DOORSTEP) return;
    this.sealed = doorways(grid, this.dungeon.rooms[this.dungeon.exitRoom])
      .map((at) => ({ ...at, tile: this.walls.getTileAt(at.x, at.y)?.index ?? Tiles.floor[0] }));
    for (const at of this.sealed) {
      grid.fill(at.x, at.y);
      this.walls.putTileAt(Tiles.wallFace[0], at.x, at.y);
      this.specks.explode(3, (at.x + 0.5) * TILE, (at.y + 0.5) * TILE);
    }
    // Whoever stood in a doorway is in the fight now, not in the ice.
    for (const other of [...this.foes, ...this.ghosts]) {
      const near = other.radius + TILE;
      if (other.x < x - near || other.y < y - near || other.x > x + w + near || other.y > y + h + near) continue;
      const edge = other.radius + 2;
      other.setPosition(Math.min(x + w - edge, Math.max(x + edge, other.x)), Math.min(y + h - edge, Math.max(y + edge, other.y)));
    }
    this.mapChanged();
    play('crash');
    boss.rise(this.bossRoom);
    const { day = chapterFor(this.theme.id).day, line } = bossWordsFor(this.theme.id);
    hud.arrive(this.isStory ? day : `Floor ${this.run.floor}`, boss.displayName, this.isStory ? line : '', BOSS_TITLE_MS);
    hud.announce('');
    this.quietUntil = this.now + BOSS_TITLE_MS;
  }

  private mapChanged(): void {
    this.heroTile = -1;
    if (this.hero.alive) this.updatePath();
  }

  private bossGone(): void {
    this.bossBeaten = false;
    this.boss = null;
    this.lock?.destroy();
    this.lock = null;
    for (const { x, y, tile } of this.sealed) {
      this.grid.carve(x, y);
      this.walls.putTileAt(tile, x, y);
      this.specks.explode(3, (x + 0.5) * TILE, (y + 0.5) * TILE);
    }
    this.sealed = [];
    this.mapChanged();
    // What it sent for or threw goes with it.
    this.fires = [];
    this.projectiles = this.projectiles.filter(({ image, owner }) => {
      if (owner === this.hero) return true;
      image.destroy();
      return false;
    });
    const { x, y, w, h } = this.bossRoom;
    const drowned = this.foes.filter((foe) => foe.x > x && foe.y > y && foe.x < x + w && foe.y < y + h);
    this.foes = this.foes.filter((foe) => !drowned.includes(foe));
    for (const foe of drowned) {
      this.specks.explode(12, foe.x, foe.y);
      foe.destroy();
    }
    const last = this.theme.id === ENDING_PLACE;
    const { leaves } = BOSSES[this.theme.id];
    const beside = { x: this.stairs.x + 25, y: this.stairs.y };
    const left = timesTaken(this.run.upgrades, leaves) < mostOf(leaves, this.run.mode);
    if (left) this.drop({ keepsake: leaves }, beside);
    // Once its keepsake cannot get any better, it leaves enough for a whole level.
    else this.shards.drop(xpFor(this.run.growth.level), beside);
    this.hero.hp = this.hero.maxHp;
    play('level');
    this.bringWren();
    const { beaten, open } = bossWordsFor(this.theme.id);
    const way = `${open} ${left ? 'Something was left beside them.' : 'It left enough XP for a whole level.'}`;
    this.announce((this.isStory ? [beaten, way, ...(last ? [this.wren ? WREN_COMES : NOBODY_COMES] : [])] : [way]).join('\n'));
  }

  /** She only comes down when it is safe, and only to somebody who remembers. */
  private bringWren(): void {
    if (this.wren || this.boss || !this.isStory || this.theme.id !== ENDING_PLACE || !journal.complete) return;
    this.wren = this.add.image(this.stairs.x - 22, this.stairs.y, 'wren').setDepth(this.stairs.y).setAlpha(0);
    this.tweens.add({ targets: this.wren, alpha: 1, duration: 900 });
  }

  private spotIn(room: Room, rng: Rng): { x: number; y: number } {
    for (let attempt = 0; attempt < 50; attempt++) {
      const spot = { x: rng.int(room.x + 1, room.x + room.w - 2), y: rng.int(room.y + 1, room.y + room.h - 2) };
      if (this.grid.isOpen(spot.x, spot.y)) return this.toWorld(spot);
    }
    return this.toWorld(centre(room));
  }

  private drop(item: Pickup['item'], at: { x: number; y: number }): void {
    const texture = isArms(item) ? item.id : isNote(item) ? 'note' : isKeep(item) ? `keepsake-${item.keepsake}` : item;
    const image = this.add.image(at.x, at.y, texture).setDepth(-3);
    if (isArms(item)) image.setAngle(-45);
    if (isArms(item) && item.level > 0) image.setTint(0x9fe0dc);
    // Paper is easy to miss on a pale floor, so it glimmers. So do keepsakes.
    if (isNote(item) || isKeep(item)) this.tweens.add({ targets: image, alpha: 0.45, duration: 700, yoyo: true, repeat: -1 });
    this.pickups.push({ image, item });
  }

  private setUpInput(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) throw new Error('This game needs a keyboard');
    this.keys = keyboard.addKeys('W,A,S,D,UP,LEFT,DOWN,RIGHT') as typeof this.keys;
    keyboard.on('keydown-SPACE', (event: KeyboardEvent) => {
      // Holding the key must not roll again and again.
      if (event.repeat || this.stopped) return;
      this.rollWantedUntil = this.now + BUFFER_MS;
      if (this.hero.alive && this.hero.msToRoll > BUFFER_MS) {
        hud.denyRoll();
        play('deny');
      }
    });
    keyboard.on('keydown-E', () => {
      if (!this.stopped) this.use();
    });
    keyboard.on('keydown-TAB', (event: KeyboardEvent) => {
      if (this.listing) {
        event.preventDefault();
        hud.pressPanel();
      } else if (!this.stopped && this.hero.alive) {
        event.preventDefault();
        this.pause();
        this.listing = true;
        showUpgrades(() => hud.pressPanel());
      }
    });
    keyboard.on('keydown-Q', () => {
      if (!this.stopped && this.hero.alive && this.picks > 0) this.chooseUpgrade();
    });
    keyboard.on('keydown-M', () => toggleMute());
    keyboard.on('keydown-ESC', () => {
      if (hud.panelOpen && !this.over && !this.backdrop) hud.pressPanel('escape');
      else this.pause();
    });
    this.input.on('pointerdown', () => {
      unlockSound();
      this.attackWantedUntil = this.now + BUFFER_MS;
    });
    this.game.events.on(Phaser.Core.Events.BLUR, this.pause, this);
    addEventListener('pagehide', this.pageGone);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.game.events.off(Phaser.Core.Events.BLUR, this.pause, this);
      removeEventListener('pagehide', this.pageGone);
      this.scale.off(Phaser.Scale.Events.RESIZE, this.fitCamera, this);
    });
  }

  private setUpCamera(): void {
    this.cameras.main.setBackgroundColor(this.theme.wallTop).fadeIn(350, 0, 0, 0);
    this.cameras.main.startFollow(this.hero, true, 0.14, 0.14);
    this.fitCamera();
    this.scale.on(Phaser.Scale.Events.RESIZE, this.fitCamera, this);
  }

  private fitCamera(): void {
    const { width, height } = this.scale;
    this.cameras.main.setZoom(Math.max(2, Math.floor(Math.min(width / WORLD_VIEW.width, height / WORLD_VIEW.height))));
  }

  // --- Stopping and starting ----------------------------------------------

  private showStart(): void {
    this.choosingMode = true;
    const { growth } = storySave.load();
    whenStoryChanges(() => {
      fetchFirstFloors();
      this.showStart();
    });
    this.halt({
      start: true,
      title: 'Yesterdead',
      lines: ['You died, and every floor down is the day before. When you die again, your ghost stays behind and fights like you did.'],
      choices: [
        {
          title: MODE_NAMES.story, kind: `Level ${growth.level}`,
          text: 'Find out why you died. You keep your upgrades and weapons, and your ghosts hold your XP.',
          onPick: () => this.begin('story'),
        },
        {
          title: MODE_NAMES.grave, kind: 'Leaderboard',
          text: 'Every run starts from nothing, and so does everyone else. See how deep you get.',
          onPick: () => this.begin('grave'),
        },
      ],
      controls: true,
      name: true,
    });
  }

  private begin(mode: Mode): void {
    unlockSound();
    this.choosingMode = true;
    if (mode === 'grave') {
      this.scene.restart(newRun());
      return;
    }
    const { armory, upgrades } = storySave.load();
    const carried = WEAPON_IDS.filter((id) => armory[id] !== undefined);
    if (carried.length === 1) {
      this.scene.restart(storyRun(carried[0]));
      return;
    }
    this.halt({
      title: 'Take a weapon',
      lines: [],
      choices: carried.map((id) => {
        const learned = upgrades.filter((upgrade) => kindOf(upgrade) === WEAPONS[id].name);
        return {
          title: armsName({ id, level: armory[id] ?? 0 }), kind: '',
          text: learned.length > 0 ? listUpgrades(learned) : 'No upgrades of its own yet.',
          onPick: () => this.scene.restart(storyRun(id)),
        };
      }),
      button: 'Back',
      onPress: () => this.showStart(),
    });
  }

  private halt(panel: Parameters<typeof hud.showPanel>[0]): void {
    this.stopped = true;
    muffleMusic(!this.backdrop);
    this.physics.world.pause();
    if (this.backdrop) setKnown(storySave.load().upgrades, null, 'story');
    else setKnown(this.run.upgrades, this.hero.arms.id, this.run.mode);
    hud.showPanel(panel);
  }

  private resumePlay(): void {
    unlockSound();
    muffleMusic(false);
    this.listing = false;
    this.stopped = false;
    this.physics.world.resume();
  }

  private pause(): void {
    if (this.stopped || this.over) return;
    this.halt({
      title: 'Paused',
      lines: [
        this.isStory
          ? 'Story. If you leave, your ghost stays on this floor and holds your XP towards the next level. You keep everything else.'
          : 'Fresh Grave. If you leave, this run goes on the leaderboard and your ghost stays on this floor.',
      ],
      controls: true, name: true, button: 'Continue', onPress: () => this.resumePlay(),
      other: { button: 'Leave this run', onPress: () => this.walkAway(), deliberate: true },
    });
  }

  /** Leaving counts like dying: the run is sent off, and the ghost stays behind. */
  private walkAway(): void {
    if (this.run.kills === 0) {
      // Nothing happened, so there is nothing to tell.
      this.scene.restart({ id: undefined });
      return;
    }
    this.over = true;
    const { floor, kills } = this.run;
    const legacy = this.leaveGhost(null);
    this.finishRun(WALKED_AWAY, null, {
      title: 'You left',
      lines: [`You got to floor ${floor} with ${kills === 1 ? '1 kill' : `${kills} kills`}.`, legacy, ...this.keeps],
      button: 'Start again',
    });
  }

  /** The page is closing or reloading in the middle of a run. There is no time to show anything. */
  private readonly pageGone = (): void => {
    if (this.backdrop || this.over || this.run.kills === 0) return;
    this.over = this.stopped = true;
    this.leaveGhost(null);
    void this.send(WALKED_AWAY, null);
    // The browser may bring the page back as it was, but that run is over.
    addEventListener('pageshow', () => location.reload(), { once: true });
  };

  private get keeps(): string[] {
    return this.isStory ? [`You are level ${this.run.growth.level} and keep all you have learned.`] : [];
  }

  // --- Every frame --------------------------------------------------------

  override update(_time: number, delta: number): void {
    if (this.stopped) return;
    if (this.hitStopMs > 0) {
      this.hitStopMs -= delta;
      if (this.hitStopMs <= 0) this.physics.world.resume();
      return;
    }
    const step = Math.min(delta, 34);
    this.now += step;

    if (this.spiteful) {
      this.spiteful = false;
      const spite = this.hero.grown('spite');
      if (this.hero.alive && spite) this.blast(this.hero, spite.radius, spite.damage, SPITE_KNOCKBACK);
    }
    if (this.bossBeaten) this.bossGone();
    if (this.hero.alive) {
      this.updatePath();
      this.meetBoss();
      const intent = this.readIntent();
      const attacks = this.hero.attacks;
      this.hero.act(intent, step);
      this.watchHero(intent, this.hero.attacks > attacks, step);
      this.tumble();
      this.keepsakes.update();
    }
    for (const foe of [...this.foes]) if (foe.alive) foe.think(step);
    for (const ghost of [...this.ghosts]) if (ghost.alive) ghost.think(step);
    if (this.over) return;
    this.moveProjectiles(step);
    if (this.over) return;
    this.spreadFire();
    if (this.over) return;
    this.introduce();
    this.collectHearts();
    this.shards.update(step);
    const near = [...this.foes, ...this.ghosts].some((foe) => foe.awake && Math.hypot(foe.x - this.hero.x, foe.y - this.hero.y) < BATTLE_RANGE);
    setMood(this.boss?.awake ? 2 : near ? 1 : 0);

    this.ground.clear();
    this.drawFires();
    this.keepsakes.draw(this.ground);
    for (const foe of this.foes) foe.drawWarning(this.ground);
    for (const ghost of this.ghosts) ghost.drawWarning(this.ground);
    this.trails.clear();
    this.hero.drawTrail(this.trails);
    this.hero.drawRecharge(this.trails);
    for (const ghost of this.ghosts) ghost.drawTrail(this.trails);
    this.darkness.setPosition(this.hero.x, this.hero.y);
    this.refreshHud();
    const { growth, postponed } = this.run;
    const ready = growth.picks > this.leftOver || this.now > ARRIVAL_MS;
    if (this.hero.alive && this.picks > postponed && ready) this.chooseUpgrade(true);
  }

  /** Notes how the player fights, for the ghost they may leave behind. */
  private watchHero(intent: Intent, attacked: boolean, step: number): void {
    const { hero } = this;
    let nearest: Actor | null = null;
    let distance = FIGHT_RANGE;
    for (const enemy of this.enemiesOf(hero)) {
      const away = Math.hypot(enemy.x - hero.x, enemy.y - hero.y);
      if (away < distance && this.canSee(hero, enemy)) {
        nearest = enemy;
        distance = away;
      }
    }
    if (intent.roll) {
      this.lastRollAt = this.now;
      this.keepsakes.rolled();
    }
    if (!nearest) return;
    const toEnemy = Math.atan2(nearest.y - hero.y, nearest.x - hero.x);
    const heading = intent.moveX || intent.moveY ? Math.atan2(intent.moveY, intent.moveX) : null;
    this.run.habits.fight(step, distance, toEnemy, heading);
    if (attacked) this.run.habits.attack();
    if (intent.roll) this.run.habits.roll(heading ?? intent.aim, toEnemy);
  }

  /** Each enemy is bowled over once per roll. */
  private tumble(): void {
    const { hero } = this;
    if (!hero.rolling) {
      this.tumbled.clear();
      return;
    }
    const tumble = hero.grown('tumble');
    if (!tumble) return;
    for (const enemy of this.enemiesOf(hero)) {
      const dx = enemy.x - hero.x;
      const dy = enemy.y - hero.y;
      if (this.tumbled.has(enemy) || this.now < enemy.safeUntil || Math.hypot(dx, dy) > hero.radius + enemy.radius + 3) continue;
      this.tumbled.add(enemy);
      this.damage(enemy, hero, tumble, Math.atan2(dy, dx), 260);
    }
  }

  threatened(by: Actor): void {
    if (Math.hypot(by.x - this.hero.x, by.y - this.hero.y) > 120) return;
    this.run.habits.threat(this.now - this.lastRollAt < DODGE_MS);
  }

  private readIntent(): Intent {
    const { W, A, S, D, UP, LEFT, DOWN, RIGHT } = this.keys;
    const pointer = this.input.activePointer;
    const target = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    const roll = this.now < this.rollWantedUntil && this.hero.canRoll;
    if (roll) this.rollWantedUntil = 0;
    return {
      moveX: Number(D.isDown || RIGHT.isDown) - Number(A.isDown || LEFT.isDown),
      moveY: Number(S.isDown || DOWN.isDown) - Number(W.isDown || UP.isDown),
      aim: Math.atan2(target.y - this.hero.y, target.x - this.hero.x),
      attack: pointer.leftButtonDown() || this.now < this.attackWantedUntil,
      roll,
    };
  }

  /** Recomputed only when the hero enters another tile. */
  private updatePath(): void {
    const x = Math.floor(this.hero.x / TILE);
    const y = Math.floor(this.hero.y / TILE);
    const tile = y * this.grid.width + x;
    if (tile === this.heroTile) return;
    this.heroTile = tile;
    this.pathToHero = distanceField(this.grid, { x, y });
    minimap.reveal(this.explored.look({ x, y }));
  }

  private moveProjectiles(step: number): void {
    this.projectiles = this.projectiles.filter((projectile) => {
      const { image, shot, struck } = projectile;
      const { hero } = this;
      if (projectile.owner !== hero && hero.alive && hero.swats(image.x - hero.x, image.y - hero.y)) {
        projectile.owner = hero;
        projectile.bornAt = this.now;
        struck.clear();
        shot.angle = hero.aim;
        shot.speed = Math.max(shot.speed, 220);
        shot.damage = hero.grown('swat') ?? 3;
        image.setRotation(shot.angle);
        this.specks.explode(4, image.x, image.y);
        play('hit');
      }
      const x = image.x + (Math.cos(shot.angle) * shot.speed * step) / 1000;
      const y = image.y + (Math.sin(shot.angle) * shot.speed * step) / 1000;
      const open = (atX: number, atY: number) => this.grid.isOpen(Math.floor(atX / TILE), Math.floor(atY / TILE));
      const inWall = !open(x, y);
      const bounces = inWall && (shot.bounces ?? 0) > 0;
      if (bounces) {
        shot.bounces = (shot.bounces ?? 0) - 1;
        const side = !open(x, image.y);
        const front = !open(image.x, y);
        if (side === front) shot.angle += Math.PI;
        else shot.angle = side ? Math.PI - shot.angle : -shot.angle;
        image.setRotation(shot.angle);
        this.specks.explode(2, image.x, image.y);
      } else {
        image.setPosition(x, y);
      }
      const touched = this.enemiesOf(projectile.owner).filter(
        (actor) => !struck.has(actor) && Math.hypot(actor.x - image.x, actor.y - image.y) < actor.radius + 3,
      );
      const target = touched.find((actor) => this.now >= actor.safeUntil);
      if (target) {
        struck.add(target);
        this.damage(target, projectile.owner, shot.damage, shot.angle, shot.knockback);
        // Against the hero a blow counts in hearts, and stays one.
        if (projectile.owner === hero) shot.damage *= shot.gain ?? 1;
      } else if (touched.includes(hero) && hero.rolling) {
        hero.rolledThrough();
      }
      const stopped = (target && !shot.through) || (inWall && !bounces);
      if (!target && inWall && !bounces) this.specks.explode(4, image.x, image.y);
      if (!stopped && this.now - projectile.bornAt < (shot.lifeMs ?? 3000)) return true;
      image.destroy();
      return false;
    });
  }

  private spreadFire(): void {
    this.fires = this.fires.filter((fire) => this.now < fire.until);
    const { hero } = this;
    // The safe moment after a hit keeps standing in fire from being instant death.
    if (!hero.alive || this.now < hero.safeUntil) return;
    const fire = this.fires.find(({ x, y, radius, litAt }) =>
      this.now > litAt + KINDLE_MS && Math.hypot(hero.x - x, hero.y + 4 - y) < radius);
    if (fire) this.damage(hero, fire.owner, 1, Math.atan2(hero.y - fire.y, hero.x - fire.x), 90);
  }

  private drawFires(): void {
    for (const { x, y, radius, litAt, until } of this.fires) {
      const strength = Math.min(1, (this.now - litAt) / KINDLE_MS, (until - this.now) / 400);
      this.ground.fillStyle(0xc2431f, 0.45 * strength);
      this.ground.fillCircle(x, y, radius * strength);
      for (let i = 0; i < 5; i++) {
        const angle = i * 1.26 + x;
        const flicker = calm.matches ? 0.7 : 0.6 + 0.4 * Math.sin(this.now / 70 + i * 2);
        this.ground.fillStyle(i % 2 ? 0xffd873 : 0xf08a3c, 0.9 * strength);
        const tall = 8 * flicker * strength;
        this.ground.fillRect(x + Math.cos(angle) * radius * 0.6 - 2, y + Math.sin(angle) * radius * 0.5 + 2 - tall, 4, tall);
      }
    }
  }

  private collectHearts(): void {
    if (!this.hero.alive || this.hero.hp >= this.hero.maxHp) return;
    const index = this.pickups.findIndex(({ image, item }) => item === 'heart' && this.reaches(image, 12));
    if (index < 0) return;
    this.pickups.splice(index, 1)[0].image.destroy();
    this.hero.hp++;
    play('pickup');
  }

  // --- Using things -------------------------------------------------------

  private reaches(thing: { x: number; y: number }, range: number): boolean {
    return Math.hypot(thing.x - this.hero.x, thing.y - this.hero.y) < range;
  }

  /** The closest thing the use key would act on. */
  private inReach(): { prompt: string; use: () => void } | null {
    // Nobody should lose a keepsake by walking past it, so the stairs offer it first.
    const left = this.pickups.find(({ item }) => isKeep(item));
    const options = [
      ...this.pickups.flatMap((pickup) => {
        const { item, image } = pickup;
        if (isArms(item)) return [{ at: image, prompt: `E: take the ${armsName(item).toLowerCase()}`, use: () => this.takeArms(pickup, item) }];
        if (isNote(item)) return [{ at: image, prompt: 'E: read the note', use: () => this.readNote(pickup, item) }];
        if (isKeep(item)) return [this.offerKeepsake(pickup, item, image)];
        return [];
      }),
      ...(left && isKeep(left.item) ? [this.offerKeepsake(left, left.item, this.stairs)] : [{ at: this.stairs, prompt: this.boss ? `${bossWordsFor(this.theme.id).shut} Beat ${this.boss.displayName.replace('The', 'the')} first.` : 'E: go down', use: () => { if (!this.boss) this.goDown(); } }]),
      ...(this.wren ? [{ at: this.wren, prompt: 'E: talk to Wren', use: () => this.talkToWren() }] : []),
    ];
    const away = ({ at }: { at: { x: number; y: number } }) => Math.hypot(at.x - this.hero.x, at.y - this.hero.y);
    return options.filter((option) => away(option) < USE_RANGE).sort((a, b) => away(a) - away(b))[0] ?? null;
  }

  private use(): void {
    if (this.hero.alive) this.inReach()?.use();
  }

  private removePickup(pickup: Pickup): void {
    this.pickups.splice(this.pickups.indexOf(pickup), 1);
    this.tweens.killTweensOf(pickup.image);
    pickup.image.destroy();
  }

  private takeArms(pickup: Pickup, arms: Arms): void {
    const old = this.hero.arms;
    this.drop(old, pickup.image);
    this.removePickup(pickup);
    this.hero.equip(arms);
    if (this.isStory) this.run.armory = { ...this.run.armory, [arms.id]: Math.max(arms.level, this.run.armory[arms.id] ?? 0) };
    this.keepProgress();
    if (old.id !== arms.id) this.run.habits.changedWeapon();
    play('pickup');
  }

  private offerKeepsake(pickup: Pickup, item: Keepsake, at: { x: number; y: number }) {
    const level = timesTaken(this.run.upgrades, item.keepsake) + 1;
    return { at, prompt: `E: take ${inSentence(item.keepsake)}${level > 1 ? `, level ${level}` : ''}`, use: () => this.takeKeepsake(pickup, item) };
  }

  private takeKeepsake(pickup: Pickup, { keepsake }: Keepsake): void {
    this.removePickup(pickup);
    const { run, hero } = this;
    run.upgrades = [...run.upgrades, keepsake];
    hero.upgrades = run.upgrades;
    this.keepProgress();
    play('level');
    const level = timesTaken(run.upgrades, keepsake);
    this.halt({
      story: true,
      title: level > 1 ? `${UPGRADES[keepsake].name}, level ${level}` : UPGRADES[keepsake].name,
      lines: [...(this.isStory && level === 1 ? [bossWordsFor(this.theme.id).keepsake] : []), describe(keepsake, level)],
      button: 'Keep it',
      onPress: () => this.resumePlay(),
    });
  }

  private readNote(pickup: Pickup, note: Note): void {
    journal.add(note);
    this.bringWren();
    this.removePickup(pickup);
    play('pickup');
    const left = NOTES.length - journal.count;
    this.halt({
      story: true,
      title: note.title,
      lines: [note.text, ...(left === 0 ? ['That is the last of them. You remember why you came down here.'] : [])],
      button: 'Put it away',
      onPress: () => this.resumePlay(),
    });
  }

  private goDown(): void {
    play('stairs');
    this.scene.restart({
      ...this.run,
      floor: this.run.floor + 1,
      hp: Math.min(this.hero.maxHp, this.hero.hp + 1),
      arms: this.hero.arms,
      seconds: this.run.seconds + this.now / 1000,
    } satisfies Run);
  }

  // --- Growing ------------------------------------------------------------

  private earn(xp: number): void {
    const { level } = this.run.growth;
    this.run.growth = gain(this.run.growth, xp);
    if (this.run.growth.level > level) play('level');
    this.keepProgress();
  }

  /** Upgrades that can be chosen right now. None when this weapon has nothing left to teach. */
  private get picks(): number {
    const { growth, upgrades, mode } = this.run;
    return openUpgrades(upgrades, this.hero.arms.id, mode).length > 0 ? growth.picks : 0;
  }

  get floor(): number {
    return this.run.floor;
  }

  private get isStory(): boolean {
    return this.run.mode === 'story';
  }

  private keepProgress(): void {
    if (this.isStory) storySave.save(this.run);
  }

  /** `sudden` when it opens by itself, the moment a level is gained. */
  private chooseUpgrade(sudden = false): void {
    const { arms } = this.hero;
    const { run } = this;
    const options = (run.offers[arms.id] ??= offer(run.upgrades, arms.id, run.mode, new Rng(Math.floor(Math.random() * 2 ** 32))));
    this.halt({
      title: 'Choose an upgrade',
      lines: run.growth.picks > 1 ? [`You have ${run.growth.picks} to choose.`] : [],
      choices: options.map((id) => {
        const level = timesTaken(run.upgrades, id) + 1;
        return {
          title: UPGRADES[id].name, kind: level > 1 ? `Level ${level}` : kindOf(id), text: describe(id, level), icon: id, onPick: () => this.learn(id),
        };
      }),
      sudden,
      button: 'Later',
      onPress: () => {
        run.postponed = run.growth.picks;
        this.backToFight();
      },
    });
  }

  private learn(id: UpgradeId): void {
    const { run, hero } = this;
    run.upgrades = [...run.upgrades, id];
    run.offers = {};
    run.growth = { ...run.growth, picks: run.growth.picks - 1 };
    hero.upgrades = run.upgrades;
    this.keepProgress();
    if (id === 'heart') {
      hero.maxHp++;
      hero.hp++;
    }
    run.postponed = 0;
    play('pickup');
    this.backToFight();
    if (this.picks > 0) this.chooseUpgrade();
  }

  /** A choice can open mid-fight, so there is a moment to find your feet again. */
  private backToFight(): void {
    this.hero.safeUntil = Math.max(this.hero.safeUntil, this.now + BACK_MS);
    this.resumePlay();
  }

  private talkToWren(): void {
    const { title, lines, yes, no } = ENDING.question;
    this.halt({
      story: true, title, lines, button: yes, onPress: () => this.finishStory(),
      other: { button: no, onPress: () => this.resumePlay() },
    });
  }

  private finishStory(): void {
    this.over = true;
    this.finishRun(AT_REST, null, {
      story: true,
      title: ENDING.answer.title,
      lines: [...ENDING.answer.lines, `You got here on floor ${this.run.floor} with ${this.run.kills} kills.`],
      button: 'Start over',
    });
  }

  /** What the map shows. Things appear once the floor under them has been seen, ghosts once they come for you. */
  private marks(): Mark[] {
    const tile = ({ x, y }: { x: number; y: number }) => ({ x: Math.floor(x / TILE), y: Math.floor(y / TILE) });
    const seen = (at: { x: number; y: number }) => this.explored.has(tile(at).x, tile(at).y);
    return [
      ...this.shards.places.filter(seen).map((at) => ({ ...tile(at), kind: 'xp' as const })),
      ...(seen(this.stairs) ? [{ ...tile(this.stairs), kind: this.boss ? 'locked' as const : 'stairs' as const }] : []),
      ...this.pickups.filter(({ image }) => seen(image)).map(({ image, item }) => ({ ...tile(image), kind: item === 'heart' ? 'heart' as const : 'item' as const })),
      ...this.ghosts.filter((ghost) => ghost.awake).map((ghost) => ({ ...tile(ghost), kind: ghost.owner ? 'stranger' as const : 'own' as const })),
      { ...tile(this.hero), kind: 'hero' as const },
    ];
  }

  private nearestAwakeGhost(): Ghost | undefined {
    const away = (ghost: Ghost) => Math.hypot(ghost.x - this.hero.x, ghost.y - this.hero.y);
    return this.ghosts.filter((ghost) => ghost.awake).sort((a, b) => away(a) - away(b))[0];
  }

  private refreshHud(): void {
    const ghost = this.nearestAwakeGhost();
    const fought = this.boss?.awake ? this.boss : ghost;
    minimap.draw(this.marks());
    hud.update({
      hp: Math.max(0, this.hero.hp),
      maxHp: this.hero.maxHp,
      level: this.run.growth.level,
      xp: this.run.growth.xp / xpFor(this.run.growth.level),
      picks: Math.min(this.picks, this.run.postponed),
      known: new Set(this.run.upgrades).size,
      weapon: armsName(this.hero.arms),
      floor: this.run.floor,
      place: this.theme.name,
      kills: this.run.kills,
      rollCharge: this.hero.rollCharge,
      prompt: this.inReach()?.prompt ?? '',
      rival: fought ? {
        name: fought.displayName,
        health: Math.max(0, fought.hp / fought.maxHp),
        kind: fought instanceof Ghost ? (fought.owner ? 'stranger' : 'own') : 'boss',
      } : null,
    });
  }

  // --- Combat, used by the actors -----------------------------------------

  private enemiesOf(actor: Actor): Actor[] {
    if (actor.side === 'player') return [...this.foes, ...this.ghosts].filter((foe) => foe.alive && foe.exposed);
    return this.hero.alive ? [this.hero] : [];
  }

  canSee(from: Actor, to: Actor): boolean {
    return to.alive && lineOfSight(this.grid, TILE, from.x, from.y, to.x, to.y);
  }

  swing(attacker: Actor, swing: Swing, struck: Set<Actor>): void {
    for (const target of this.enemiesOf(attacker)) {
      if (struck.has(target)) continue;
      const dx = target.x - attacker.x;
      const dy = target.y - attacker.y;
      if (!inSwing(dx, dy, target.radius, swing.aim, swing.reach, swing.arc) || !this.canSee(attacker, target)) continue;
      if (this.dodges(target)) continue;
      struck.add(target);
      const angle = Math.atan2(dy, dx);
      const pin = attacker === this.hero && this.wallBehind(target, angle) ? this.hero.grown('pin') : null;
      const daze = attacker === this.hero ? this.hero.grown('daze') : null;
      this.damage(target, attacker, swing.damage * (pin ?? 1), angle, swing.knockback);
      if (target.alive && (pin || daze)) target.daze(daze ?? STUN_MS);
    }
  }

  private wallBehind(target: Actor, angle: number): boolean {
    for (let step = target.radius; step <= target.radius + PIN_RANGE; step += 4) {
      const x = Math.floor((target.x + Math.cos(angle) * step) / TILE);
      const y = Math.floor((target.y + Math.sin(angle) * step) / TILE);
      if (!this.grid.isOpen(x, y)) return true;
    }
    return false;
  }

  blast(attacker: Actor, radius: number, damage: number, knockback: number, struck?: Set<Actor>): void {
    const ring = this.add.circle(attacker.x, attacker.y, radius).setStrokeStyle(3, 0xefe3c8, 0.7).setDepth(-3).setScale(0.3);
    this.tweens.add({ targets: ring, scale: 1, alpha: 0, duration: 260, ease: 'Quad.easeOut', onComplete: () => ring.destroy() });
    for (const target of this.enemiesOf(attacker)) {
      const dx = target.x - attacker.x;
      const dy = target.y - attacker.y;
      if (struck?.has(target) || Math.hypot(dx, dy) > radius + target.radius || !this.canSee(attacker, target)) continue;
      if (this.dodges(target)) continue;
      this.damage(target, attacker, damage, Math.atan2(dy, dx), knockback);
    }
  }

  dodges(target: Actor): boolean {
    if (this.now >= target.safeUntil) return false;
    if (target === this.hero && this.hero.rolling) this.hero.rolledThrough();
    return true;
  }

  strike(attacker: Actor, damage: number, angle: number, knockback: number): void {
    if (this.hero.alive && !this.dodges(this.hero)) this.damage(this.hero, attacker, damage, angle, knockback);
  }

  burn(attacker: Actor, x: number, y: number, radius: number, ms: number): void {
    if (!this.grid.isOpen(Math.floor(x / TILE), Math.floor(y / TILE))) return;
    this.fires.push({ x, y, radius, litAt: this.now, until: this.now + ms, owner: attacker });
  }

  foesNear(foe: Foe, radius: number): Foe[] {
    return this.foes.filter((other) =>
      other !== foe && other.alive && Math.hypot(other.x - foe.x, other.y - foe.y) < radius && this.canSee(foe, other));
  }

  spawn(kind: FoeKind, x: number, y: number): Foe {
    const foe = createFoe(this, x, y, kind, this.theme.id);
    // The blow that made room for it must not hit it as well.
    foe.safeUntil = this.now + 300;
    this.physics.add.collider(foe, this.walls);
    this.physics.add.collider(foe, this.foes);
    this.foes.push(foe);
    return foe;
  }

  shoot(attacker: Actor, shot: Shot): void {
    const image = this.add
      .image(attacker.x + Math.cos(shot.angle) * 6, attacker.y + Math.sin(shot.angle) * 6, shot.texture)
      .setRotation(shot.angle)
      .setDepth(4000);
    this.projectiles.push({ image, owner: attacker, shot: { ...shot }, bornAt: this.now, struck: new Set() });
  }

  sfx(name: SoundName): void {
    play(name === 'step' ? STEPS[this.theme.id] : name);
  }

  shake(strength: number): void {
    if (calm.matches) return;
    this.cameras.main.shake(120, strength);
  }

  private hitStop(ms: number): void {
    this.hitStopMs = Math.max(this.hitStopMs, ms);
    this.physics.world.pause();
  }

  private damage(
    target: Actor, attacker: Actor, amount: number, angle: number, knockback: number, by: 'blow' | 'keepsake' | 'burn' = 'blow',
  ): void {
    if (target === this.hero && this.keepsakes.shields()) {
      this.specks.explode(8, target.x, target.y);
      return;
    }
    // Shields and lids do not stop a fire that is already burning.
    const through = target instanceof Foe && by !== 'burn' ? target.absorb(amount, angle) : amount;
    const heavier = target === this.hero && attacker instanceof Foe && lapOf(this.run.floor) >= HEAVY_LAP ? 1 : 0;
    target.hp -= through + heavier;
    const saved = target === this.hero && !target.alive ? this.keepsakes.saves() : 0;
    if (saved > 0) {
      target.hp = saved;
      this.announce(`${UPGRADES.coat.name} took that one.`);
    }
    target.push(angle, through < amount ? knockback * 0.4 : knockback);
    if (through === 0) {
      this.specks.explode(5, target.x, target.y);
      return;
    }
    target.flash(0xffffff, 80);
    this.specks.explode(target.alive ? 6 : 16, target.x, target.y);

    if (target === this.hero) {
      hud.hurt();
      play('hurt');
      this.shake(0.01);
      this.hitStop(90);
      if (target.alive) {
        target.onHurt();
        if (this.hero.has('spite')) this.spiteful = true;
      } else {
        this.die(attacker);
      }
      return;
    }
    if (!target.alive && target instanceof Foe && target.falls()) {
      play('kill');
      this.hitStop(60);
      return;
    }
    if (by === 'burn' && target.alive) {
      // Too small to stagger anyone, but a boss still minds how much is left.
      if (target === this.boss) target.onHurt();
      return;
    }
    this.hitStop(target.alive ? 35 : 60);
    if (target.alive) {
      if (by === 'blow') this.keepsakes.landed(target);
      play(by === 'blow' && attacker === this.hero && this.hero.arms.id === 'hammer' ? 'thud' : 'hit');
      target.onHurt();
      return;
    }
    play('kill');
    this.shake(0.004);
    this.hero.onKill();
    this.foes = this.foes.filter((foe) => foe !== target);
    const xp = target instanceof Foe ? statsOf(target.kind).xp : GHOST_XP;
    if (target instanceof Foe) target.onDeath();
    if (target === this.boss) this.bossBeaten = true;
    // Pieces of something bigger are worth nothing by themselves.
    if (xp === 0) {
      target.destroy();
      return;
    }
    this.run.kills++;
    this.keepsakes.killed(target);
    if (this.run.kills % (this.hero.grown('harvest') ?? Infinity) === 0) this.hero.hp = Math.min(this.hero.maxHp, this.hero.hp + 1);
    this.shards.drop(xp, target);
    if (target instanceof Ghost) this.layGhostToRest(target);
    else if (target !== this.boss && Math.random() < HEART_CHANCE) this.drop('heart', target);
    target.destroy();
  }

  /**
   * Your own ghost gives its weapon back one level better and heals you fully.
   * Other people's ghosts give what they carried, and two hearts.
   */
  private layGhostToRest(ghost: Ghost): void {
    this.ghosts = this.ghosts.filter((other) => other !== ghost);
    const own = !ghost.owner;
    const xp = own ? (this.ghostRecord?.xp ?? 0) : 0;
    if (own) {
      graveyards[this.run.mode].putToRest(this.run.floor);
      if (xp > 0) this.shards.drop(xp, ghost);
    }
    const arms = own ? { id: ghost.arms.id, level: Math.min(MAX_LEVEL, ghost.arms.level + 1) } : ghost.arms;
    this.drop(arms, ghost);
    this.hero.hp = own ? this.hero.maxHp : Math.min(this.hero.maxHp, this.hero.hp + 2);
    play('pickup');
    this.announce(`${ghost.displayName} is at rest. It left a ${armsName(arms).toLowerCase()}.${xp > 0 ? ` It dropped your ${xp} XP.` : ''}`);
  }

  /** Decides what the end of a run leaves behind, and says so. No killer when the player walked away. */
  private leaveGhost(killer: Actor | null): string {
    const { floor, kills, habits, upgrades, growth } = this.run;
    const graveyard = graveyards[this.run.mode];
    const held = graveyard.ghostOn(floor);
    // In Story the ghost takes the XP towards the next level and what was left on the floor, on top of what an earlier one there still held.
    const taken = this.isStory ? growth.xp : 0;
    const xp = taken + (this.isStory ? this.shards.left : 0) + (held?.xp ?? 0);
    const giveXp = () => {
      this.run.growth = { ...growth, xp: growth.xp - taken };
      this.keepProgress();
    };
    if (killer instanceof Ghost && !killer.owner) {
      if (held) {
        graveyard.bury(floor, { ...held, xp });
        giveXp();
      }
      return held && xp > 0 ? `It is still down there, holding ${xp} XP of yours.` : 'It is still down there.';
    }
    if (kills < KILLS_FOR_GHOST) return `Get at least ${KILLS_FOR_GHOST} kills to leave a ghost.`;
    const { arms } = this.hero;
    graveyard.bury(floor, {
      arms, kills, upgrades, xp, habits: habits.summary(), killer: killer?.displayName.toLowerCase() ?? WALKED_AWAY, diedAt: Date.now(),
    });
    giveXp();
    const knows = ghostKnows(upgrades, arms.id);
    const taught = knows.length > 0 ? ` It knows ${listUpgrades(knows)}.` : '';
    return `Your ghost now waits on floor ${floor} with your ${armsName(arms).toLowerCase()}${xp > 0 ? ` and ${xp} XP` : ''}.${taught}`;
  }

  private die(killer: Actor): void {
    this.over = true;
    const legacy = this.leaveGhost(killer);
    this.refreshHud();
    this.hero.collapse();
    const culprit = killer instanceof Ghost ? (killer.owner ? killer.displayName : 'Your own ghost') : killer instanceof Foe && statsOf(killer.kind).boss ? killer.displayName
        : `A ${killer.displayName.toLowerCase()}`;
    const { floor, kills } = this.run;
    const panel = {
      title: 'You died',
      lines: [
        `${culprit} got you on floor ${floor}.`,
        kills === 1 ? 'You took 1 down with you.' : `You took ${kills} down with you.`,
        ...(killer instanceof Foe && statsOf(killer.kind).hint ? [statsOf(killer.kind).hint as string] : []),
        legacy,
        ...this.keeps,
      ],
      button: 'Try again',
    };
    const killerGhost = killer instanceof Ghost ? (killer.owner?.id ?? null) : null;
    this.finishRun(killer instanceof Ghost ? 'ghost' : killer.displayName.toLowerCase(), killerGhost, panel, 700);
  }

  private send(killer: string, killerGhost: string | null): ReturnType<typeof sendRun> {
    const { id, mode, floor, kills, habits, seconds, upgrades } = this.run;
    return sendRun({
      id, mode, floor, kills, killer, killerGhost, arms: this.hero.arms, upgrades, habits: habits.summary(), seconds: seconds + this.now / 1000,
    });
  }

  /** Sends the run off and shows how it ended. */
  private finishRun(
    killer: string, killerGhost: string | null, panel: { title: string; lines: string[]; button: string; story?: boolean }, delayMs = 0,
  ): void {
    const { id, mode } = this.run;
    const sent = this.send(killer, killerGhost);
    fetchFirstFloors();
    const show = () => {
      this.halt({
        ...panel,
        onPress: () => {
          unlockSound();
          this.begin(mode);
        },
        other: { button: 'Change mode', onPress: () => this.showStart() },
      });
      void sent.then((result) => {
        if (result && this.over && !this.choosingMode && this.run.id === id) hud.addLine(`Your best run is number ${result.rank} of ${result.players}.`);
      });
    };
    if (delayMs > 0) this.time.delayedCall(delayMs, show);
    else show();
  }
}

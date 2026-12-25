import * as Phaser from 'phaser';
import type { Actor, Arena, Shot, Swing } from '../entities/actor';
import { Fighter, PLAYER_STYLE } from '../entities/fighter';
import { Foe, type FoeKind } from '../entities/foe';
import { Ghost } from '../entities/ghost';
import { type Arms, armsName, MAX_LEVEL, WEAPON_IDS } from '../entities/weapons';
import { hud } from '../hud';
import { centre, type Dungeon, generateDungeon, type Room } from '../logic/dungeon';
import { type GhostRecord, Graveyard, KILLS_FOR_GHOST } from '../logic/graveyard';
import { distanceField, type Grid, lineOfSight } from '../logic/grid';
import { HabitRecorder } from '../logic/habits';
import { inSwing } from '../logic/hit';
import type { Intent } from '../logic/intent';
import { Rng } from '../logic/rng';
import { play, type SoundName, toggleMute, unlockSound } from '../sound';
import { createTextures, TILE, Tiles } from '../textures';

/** What carries over from one floor to the next. */
interface Run {
  floor: number;
  hp: number;
  arms: Arms;
  kills: number;
  habits: HabitRecorder;
}

interface Projectile {
  image: Phaser.GameObjects.Image;
  owner: Actor;
  shot: Shot;
  bornAt: number;
}

interface Pickup {
  image: Phaser.GameObjects.Image;
  item: Arms | 'heart';
}

const MAX_HP = 6;
const HEART_CHANCE = 0.16;
const USE_RANGE = 20;
/** A press slightly too early still counts for this long. */
const BUFFER_MS = 140;
const WORLD_VIEW = { width: 330, height: 210 };

/** An enemy this close counts as being in a fight. */
const FIGHT_RANGE = 150;
/** A roll this recent counts as dodging an attack. */
const DODGE_MS = 400;

const newRun = (): Run => ({
  floor: 1, hp: MAX_HP, arms: { id: 'sword', level: 0 }, kills: 0, habits: new HabitRecorder(),
});

const graveyard = new Graveyard({
  // Looked up on use: just touching localStorage throws in some private modes.
  getItem: (key) => localStorage.getItem(key),
  setItem: (key, value) => localStorage.setItem(key, value),
});

let introduced = false;

export class DungeonScene extends Phaser.Scene implements Arena {
  now = 0;
  grid!: Grid;
  hero!: Fighter;
  pathToHero!: Int16Array;
  private run!: Run;
  private dungeon!: Dungeon;
  private foes: Foe[] = [];
  private ghost: Ghost | null = null;
  private ghostRecord: GhostRecord | null = null;
  private lastRollAt = -Infinity;
  private projectiles: Projectile[] = [];
  private pickups: Pickup[] = [];
  private stairs!: Phaser.GameObjects.Image;
  private ground!: Phaser.GameObjects.Graphics;
  private trails!: Phaser.GameObjects.Graphics;
  private darkness!: Phaser.GameObjects.Image;
  private specks!: Phaser.GameObjects.Particles.ParticleEmitter;
  private keys!: Record<'W' | 'A' | 'S' | 'D' | 'UP' | 'LEFT' | 'DOWN' | 'RIGHT', Phaser.Input.Keyboard.Key>;
  private hitStopMs = 0;
  private heroTile = -1;
  private attackWantedUntil = 0;
  private rollWantedUntil = 0;
  private stopped = false;
  private over = false;

  constructor() {
    super('dungeon');
  }

  init(data: Partial<Run>): void {
    this.run = { ...newRun(), ...data };
    this.now = 0;
    this.foes = [];
    this.ghost = null;
    this.ghostRecord = graveyard.ghostOn(this.run.floor);
    this.lastRollAt = -Infinity;
    this.projectiles = [];
    this.pickups = [];
    this.hitStopMs = 0;
    this.heroTile = -1;
    this.attackWantedUntil = 0;
    this.rollWantedUntil = 0;
    this.stopped = false;
    this.over = false;
  }

  create(): void {
    if (!this.textures.exists('player')) createTextures(this);
    const rng = new Rng(Math.floor(Math.random() * 2 ** 32));
    this.dungeon = generateDungeon(rng);
    this.grid = this.dungeon.grid;
    const walls = this.buildMap(rng);

    const start = this.toWorld(centre(this.dungeon.rooms[this.dungeon.startRoom]));
    this.hero = new Fighter(this, start.x, start.y, {
      texture: 'player', side: 'player', name: 'You', maxHp: MAX_HP, arms: this.run.arms, style: PLAYER_STYLE, alpha: 1,
    });
    this.hero.hp = this.run.hp;
    this.updatePath();

    const exit = this.toWorld(centre(this.dungeon.rooms[this.dungeon.exitRoom]));
    this.stairs = this.add.image(exit.x, exit.y, 'stairs').setDepth(-8);
    this.populate(rng);
    this.physics.add.collider([this.hero, ...this.foes, ...(this.ghost ? [this.ghost] : [])], walls);
    this.physics.add.collider(this.foes, this.foes);

    this.ground = this.add.graphics().setDepth(-4);
    this.trails = this.add.graphics().setDepth(5000);
    this.specks = this.add.particles(0, 0, 'speck', {
      speed: { min: 30, max: 130 }, lifespan: { min: 150, max: 420 }, scale: { start: 1, end: 0 }, emitting: false,
    }).setDepth(5001);
    this.darkness = this.add.image(start.x, start.y, 'dark').setDepth(9000);

    this.setUpInput();
    this.setUpCamera();
    this.refreshHud();
    if (!introduced) {
      introduced = true;
      this.halt({
        title: 'Yesterdead',
        lines: ['Find the stairs. Get as deep as you can.', 'When you die, your ghost stays behind and fights like you did.'],
        controls: true,
        button: 'Enter the dungeon',
        onPress: () => {
          this.resumePlay();
          this.announceGhost();
        },
      });
    } else {
      this.announceGhost();
    }
  }

  private announceGhost(): void {
    if (!this.ghostRecord) return;
    hud.announce(`Your ghost is on this floor, holding your ${armsName(this.ghostRecord.arms).toLowerCase()}.`);
  }

  // --- Setting up a floor -------------------------------------------------

  private toWorld(tile: { x: number; y: number }): { x: number; y: number } {
    return { x: (tile.x + 0.5) * TILE, y: (tile.y + 0.5) * TILE };
  }

  private buildMap(rng: Rng): Phaser.Tilemaps.TilemapLayer {
    const { grid } = this;
    const data = Array.from({ length: grid.height }, (_, y) =>
      Array.from({ length: grid.width }, (_, x) => {
        if (grid.isOpen(x, y)) return rng.chance(0.8) ? Tiles.floor[0] : rng.pick(Tiles.floor);
        return grid.isOpen(x, y + 1) ? Tiles.wallFace : Tiles.wallTop;
      }),
    );
    const map = this.make.tilemap({ data, tileWidth: TILE, tileHeight: TILE });
    const tiles = map.addTilesetImage('tiles');
    const layer = tiles && map.createLayer(0, tiles, 0, 0);
    if (!layer) throw new Error('Could not build the tilemap');
    layer.setDepth(-10);
    map.setCollision([Tiles.wallTop, Tiles.wallFace]);
    return layer as Phaser.Tilemaps.TilemapLayer;
  }

  private populate(rng: Rng): void {
    const { rooms, startRoom, exitRoom } = this.dungeon;
    const others = rooms.filter((_, index) => index !== startRoom);
    // The ghost gets a room to itself, away from the stairs, so the fight is a duel.
    let ghostRoom: Room | null = null;
    if (this.ghostRecord) {
      const choices = others.filter((room) => room !== rooms[exitRoom]);
      ghostRoom = rng.pick(choices);
      const spot = this.toWorld(centre(ghostRoom));
      this.ghost = new Ghost(this, spot.x, spot.y, this.run.floor, this.ghostRecord);
    }
    for (const room of others) {
      if (room === ghostRoom) continue;
      const count = Math.min(7, rng.int(2, 3) + Math.floor(this.run.floor / 2));
      for (let i = 0; i < count; i++) {
        const spot = this.spotIn(room, rng);
        const kind = rng.pick<FoeKind>(['husk', 'husk', 'husk', 'spitter', 'spitter', 'ram']);
        this.foes.push(new Foe(this, spot.x, spot.y, kind));
      }
    }
    // Weapons the player does not have, away from the stairs.
    const lootRooms = others.filter((room) => room !== rooms[exitRoom] && room !== ghostRoom);
    const weapons = WEAPON_IDS.filter((id) => id !== this.run.arms.id);
    for (let i = 0; i < (this.run.floor === 1 ? 2 : 1); i++) {
      const room = lootRooms.splice(rng.int(0, lootRooms.length - 1), 1)[0];
      const weapon = weapons.splice(rng.int(0, weapons.length - 1), 1)[0];
      if (room && weapon) this.drop({ id: weapon, level: 0 }, this.toWorld(centre(room)));
    }
  }

  private spotIn(room: Room, rng: Rng): { x: number; y: number } {
    return this.toWorld({ x: rng.int(room.x + 1, room.x + room.w - 2), y: rng.int(room.y + 1, room.y + room.h - 2) });
  }

  private drop(item: Pickup['item'], at: { x: number; y: number }): void {
    const image = this.add.image(at.x, at.y, item === 'heart' ? item : item.id).setDepth(-3);
    if (item !== 'heart') image.setAngle(-45);
    if (item !== 'heart' && item.level > 0) image.setTint(0x9fe0dc);
    this.pickups.push({ image, item });
  }

  private setUpInput(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) throw new Error('This game needs a keyboard');
    this.keys = keyboard.addKeys('W,A,S,D,UP,LEFT,DOWN,RIGHT') as typeof this.keys;
    keyboard.on('keydown-SPACE', () => {
      this.rollWantedUntil = this.now + BUFFER_MS;
    });
    keyboard.on('keydown-E', () => {
      if (!this.stopped) this.use();
    });
    keyboard.on('keydown-M', () => toggleMute());
    keyboard.on('keydown-ESC', () => {
      if (hud.panelOpen && !this.over) hud.pressPanel();
      else this.pause();
    });
    this.input.on('pointerdown', () => {
      unlockSound();
      this.attackWantedUntil = this.now + BUFFER_MS;
    });
    this.game.events.on(Phaser.Core.Events.BLUR, this.pause, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.game.events.off(Phaser.Core.Events.BLUR, this.pause, this);
      this.scale.off(Phaser.Scale.Events.RESIZE, this.fitCamera, this);
    });
  }

  private setUpCamera(): void {
    this.cameras.main.startFollow(this.hero, true, 0.14, 0.14);
    this.fitCamera();
    this.scale.on(Phaser.Scale.Events.RESIZE, this.fitCamera, this);
  }

  private fitCamera(): void {
    const { width, height } = this.scale;
    this.cameras.main.setZoom(Math.max(2, Math.floor(Math.min(width / WORLD_VIEW.width, height / WORLD_VIEW.height))));
  }

  // --- Stopping and starting ----------------------------------------------

  private halt(panel: Parameters<typeof hud.showPanel>[0]): void {
    this.stopped = true;
    this.physics.world.pause();
    hud.showPanel(panel);
  }

  private resumePlay(): void {
    unlockSound();
    this.stopped = false;
    this.physics.world.resume();
  }

  private pause(): void {
    if (this.stopped || this.over) return;
    this.halt({ title: 'Paused', lines: [], controls: true, button: 'Continue', onPress: () => this.resumePlay() });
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

    if (this.hero.alive) {
      this.updatePath();
      const intent = this.readIntent();
      const attacks = this.hero.attacks;
      this.hero.act(intent, step);
      this.watchHero(intent, this.hero.attacks > attacks, step);
    }
    for (const foe of [...this.foes]) if (foe.alive) foe.think(step);
    if (this.ghost?.alive) this.ghost.think(step);
    if (this.over) return;
    this.moveProjectiles(step);
    if (this.over) return;
    this.collectHearts();

    this.ground.clear();
    for (const foe of this.foes) foe.drawWarning(this.ground);
    this.ghost?.drawWarning(this.ground);
    this.trails.clear();
    this.hero.drawTrail(this.trails);
    this.ghost?.drawTrail(this.trails);
    this.darkness.setPosition(this.hero.x, this.hero.y);
    this.refreshHud();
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
    if (intent.roll) this.lastRollAt = this.now;
    if (!nearest) return;
    const toEnemy = Math.atan2(nearest.y - hero.y, nearest.x - hero.x);
    const heading = intent.moveX || intent.moveY ? Math.atan2(intent.moveY, intent.moveX) : null;
    this.run.habits.fight(step, distance, toEnemy, heading);
    if (attacked) this.run.habits.attack();
    if (intent.roll) this.run.habits.roll(heading ?? intent.aim, toEnemy);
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
  }

  private moveProjectiles(step: number): void {
    this.projectiles = this.projectiles.filter((projectile) => {
      const { image, owner, shot, bornAt } = projectile;
      image.x += (Math.cos(shot.angle) * shot.speed * step) / 1000;
      image.y += (Math.sin(shot.angle) * shot.speed * step) / 1000;
      const inWall = !this.grid.isOpen(Math.floor(image.x / TILE), Math.floor(image.y / TILE));
      const target = this.enemiesOf(owner).find(
        (actor) => this.now >= actor.safeUntil && Math.hypot(actor.x - image.x, actor.y - image.y) < actor.radius + 3,
      );
      if (target) this.damage(target, owner, shot.damage, shot.angle, shot.knockback);
      else if (inWall) this.specks.explode(4, image.x, image.y);
      if (!target && !inWall && this.now - bornAt < 3000) return true;
      image.destroy();
      return false;
    });
  }

  private collectHearts(): void {
    if (!this.hero.alive || this.hero.hp >= MAX_HP) return;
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

  private weaponInReach(): Pickup | undefined {
    return this.pickups.find(({ image, item }) => item !== 'heart' && this.reaches(image, USE_RANGE));
  }

  private use(): void {
    if (!this.hero.alive) return;
    const pickup = this.weaponInReach();
    if (pickup && pickup.item !== 'heart') {
      const old = this.hero.arms;
      this.pickups.splice(this.pickups.indexOf(pickup), 1);
      this.drop(old, pickup.image);
      pickup.image.destroy();
      this.hero.equip(pickup.item);
      if (old.id !== pickup.item.id) this.run.habits.changedWeapon();
      play('pickup');
    } else if (this.reaches(this.stairs, USE_RANGE)) {
      play('stairs');
      this.scene.restart({
        floor: this.run.floor + 1,
        hp: Math.min(MAX_HP, this.hero.hp + 1),
        arms: this.hero.arms,
        kills: this.run.kills,
        habits: this.run.habits,
      } satisfies Run);
    }
  }

  private refreshHud(): void {
    const pickup = this.weaponInReach();
    let prompt = '';
    if (pickup && pickup.item !== 'heart') prompt = `E: take the ${armsName(pickup.item).toLowerCase()}`;
    else if (this.reaches(this.stairs, USE_RANGE)) prompt = 'E: go down';
    hud.update({
      hp: Math.max(0, this.hero.hp),
      maxHp: MAX_HP,
      weapon: armsName(this.hero.arms),
      floor: this.run.floor,
      kills: this.run.kills,
      rollReady: this.hero.canRoll,
      prompt,
      ghost: this.ghost?.awake ? this.ghost.hp / this.ghost.maxHp : null,
    });
  }

  // --- Combat, used by the actors -----------------------------------------

  private enemiesOf(actor: Actor): Actor[] {
    if (actor.side === 'player') return [...this.foes, ...(this.ghost ? [this.ghost] : [])].filter((foe) => foe.alive);
    return this.hero.alive ? [this.hero] : [];
  }

  canSee(from: Actor, to: Actor): boolean {
    return to.alive && lineOfSight(this.grid, TILE, from.x, from.y, to.x, to.y);
  }

  swing(attacker: Actor, swing: Swing, struck: Set<Actor>): void {
    for (const target of this.enemiesOf(attacker)) {
      if (struck.has(target) || this.now < target.safeUntil) continue;
      const dx = target.x - attacker.x;
      const dy = target.y - attacker.y;
      if (!inSwing(dx, dy, target.radius, swing.aim, swing.reach, swing.arc) || !this.canSee(attacker, target)) continue;
      struck.add(target);
      this.damage(target, attacker, swing.damage, Math.atan2(dy, dx), swing.knockback);
    }
  }

  shoot(attacker: Actor, shot: Shot): void {
    const image = this.add
      .image(attacker.x + Math.cos(shot.angle) * 6, attacker.y + Math.sin(shot.angle) * 6, shot.texture)
      .setRotation(shot.angle)
      .setDepth(4000);
    this.projectiles.push({ image, owner: attacker, shot, bornAt: this.now });
  }

  sfx(name: SoundName): void {
    play(name);
  }

  shake(strength: number): void {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    this.cameras.main.shake(120, strength);
  }

  private hitStop(ms: number): void {
    this.hitStopMs = Math.max(this.hitStopMs, ms);
    this.physics.world.pause();
  }

  private damage(target: Actor, attacker: Actor, amount: number, angle: number, knockback: number): void {
    target.hp -= amount;
    target.push(angle, knockback);
    target.flash(0xffffff, 80);
    this.specks.explode(target.alive ? 6 : 16, target.x, target.y);

    if (target === this.hero) {
      hud.hurt();
      play('hurt');
      this.shake(0.01);
      this.hitStop(90);
      if (target.alive) target.onHurt();
      else this.die(attacker);
      return;
    }
    this.hitStop(target.alive ? 35 : 60);
    if (target.alive) {
      play('hit');
      target.onHurt();
      return;
    }
    play('kill');
    this.shake(0.004);
    this.run.kills++;
    this.foes = this.foes.filter((foe) => foe !== target);
    if (target === this.ghost) this.layGhostToRest(this.ghost);
    else if (Math.random() < HEART_CHANCE) this.drop('heart', target);
    target.destroy();
  }

  /** Beating your ghost gives back its weapon, one level better, and heals you. */
  private layGhostToRest(ghost: Ghost): void {
    graveyard.putToRest(this.run.floor);
    this.ghost = null;
    const arms = { id: ghost.arms.id, level: Math.min(MAX_LEVEL, ghost.arms.level + 1) };
    this.drop(arms, ghost);
    this.hero.hp = MAX_HP;
    play('pickup');
    hud.announce(`Your ghost is at rest. It left a ${armsName(arms).toLowerCase()}.`);
  }

  /** Decides what this death leaves behind, and says so. */
  private leaveGhost(killer: Actor): string {
    const { floor, kills, habits } = this.run;
    if (killer === this.ghost) return 'It is still down there.';
    if (kills < KILLS_FOR_GHOST) return `Get at least ${KILLS_FOR_GHOST} kills to leave a ghost.`;
    const { arms } = this.hero;
    graveyard.bury(floor, {
      arms, kills, habits: habits.summary(), killer: killer.displayName.toLowerCase(), diedAt: Date.now(),
    });
    return `Your ghost now waits on floor ${floor} with your ${armsName(arms).toLowerCase()}.`;
  }

  private die(killer: Actor): void {
    this.over = true;
    const legacy = this.leaveGhost(killer);
    this.refreshHud();
    this.hero.setVelocity(0, 0).setAngle(90);
    const culprit = killer === this.ghost ? 'Your own ghost' : `A ${killer.displayName.toLowerCase()}`;
    this.time.delayedCall(700, () => {
      this.halt({
        title: 'You died',
        lines: [
          `${culprit} got you on floor ${this.run.floor}.`,
          this.run.kills === 1 ? 'You took 1 down with you.' : `You took ${this.run.kills} down with you.`,
          legacy,
        ],
        button: 'Try again',
        onPress: () => {
          unlockSound();
          this.scene.restart(newRun());
        },
      });
    });
  }
}

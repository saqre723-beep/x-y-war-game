import { getSave, isWeaponOpen, recordFound, recordRun, updateSave, type Settings } from "../lib/save";
import { Sfx, type SfxName } from "./audio";
import { FRAME, paintDeep, paintFloor, paintVignette } from "./backdrop";
import { CHARACTERS, H, RARITY, UPGRADES, W, WEAPONS, WEAPON_BY_ID } from "./data";
import { drawPixelText, measurePixelText } from "./pixelFont";
import {
  characterSprite,
  crateSprite,
  enemySprite,
  pickupSprite,
  rivalSprite,
  weaponMeta,
  weaponSprite,
} from "./sprites";
import { STAGE_BY_ID } from "./stages";
import { RIVAL_BY_STAGE, type RivalDef } from "./content/rivals";
import type {
  CharacterId,
  DamageKind,
  EnemyKind,
  GameSnapshot,
  GameStatus,
  Rarity,
  StageDef,
  StageId,
  UpgradeChoice,
  UpgradeId,
  WeaponDef,
  WeaponId,
} from "./types";

/* ------------------------------------------------------------------ */
/* Constants & helpers                                                 */
/* ------------------------------------------------------------------ */

const A = { x: 6, y: 30, w: 468, h: 212 };
const AR = A.x + A.w;
const AB = A.y + A.h;
const BLOCKABLE = new Set<DamageKind>(["basic", "cryo", "fire", "saw"]);
const MELEE = new Set<EnemyKind>(["grunt", "runner", "splitter", "mini"]);
/** How far the aim stick must be pushed before it steers the shot. */
const AIM_DEADZONE = 0.28;
/** A resting thumb waits this long before auto-firing, so a push to aim never wastes a shot. */
const AUTO_FIRE_DELAY = 0.14;
const AUTO_AIM_RANGE = 230;
/** With auto-fire off, the aim stick only shoots when pushed this close to its edge. */
const EDGE_FIRE = 0.82;
const BARRIER_RADIUS = 22;
const BLAST_COLORS = {
  fire: ["#ffd34d", "#ff7a2f", "#ff3b2f", "#fff1a8"],
  void: ["#a35cff", "#f0d9ff", "#4a1d9e", "#ffffff"],
  nova: ["#ff6ad5", "#ffe14a", "#8a1f66", "#ffffff"],
  kamehameha: ["#00e5ff", "#7dfcff", "#ffffff", "#00b8d9"],
  galick: ["#c026ff", "#ff2a9d", "#ff7ad9", "#ffffff"],
};
const EXPLOSIVE = new Set<ShotKind>(["rocket", "orb", "grenade", "missile"]);
/** Transposes the soundtrack, indexed by stage number (0 is Endless). */
const STAGE_KEYS = [0, 0, -2, 3, -4, 1, -5];
/** Result and upgrade screens ignore input briefly, so a thumb still on the controls can't pick for you. */
const SCREEN_GUARD_MS = 400;
/** Seconds between calling a meteor and its impact. */
const METEOR_FALL = 0.55;
export type BeamKind = "kamehameha" | "galick";
const BEAMS: Record<BeamKind, { charge: number; duration: number; radius: number; dps: number; color: string; glow: string; impactRadius: number; impactDamage: number }> = {
  kamehameha: { charge: 0.4, duration: 1.4, radius: 5.5, dps: 48, color: "#00e5ff", glow: "#7dfcff", impactRadius: 28, impactDamage: 8 },
  galick: { charge: 0.45, duration: 1.3, radius: 7, dps: 56, color: "#c026ff", glow: "#ff2a9d", impactRadius: 38, impactDamage: 13 },
};
const TAU = Math.PI * 2;

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const pick = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)];
function angDiff(a: number, b: number) {
  let d = a - b;
  while (d > Math.PI) d -= TAU;
  while (d < -Math.PI) d += TAU;
  return d;
}
/* ------------------------------------------------------------------ */
/* Entity types                                                        */
/* ------------------------------------------------------------------ */

interface Player {
  x: number; y: number; r: number;
  hp: number; maxHp: number; shield: number; maxShield: number;
  baseSpeed: number; speed: number; aim: number;
  invuln: number; abilityCd: number; abilityMax: number;
  dashT: number; dashX: number; dashY: number;
  overdrive: number; phase: number; nextCrit: boolean;
  shieldDelay: number; kick: number; moving: boolean; walk: number;
  faceX: number; faceY: number; ghostT: number; barrier: number;
  /** Brief movement slowdown from Law's Gamma slash. */
  slow: number;
  /** Goku's Fighting Spirit stacks and Vegeta's power-surge timer. */
  spirit: number; surge: number;
}

interface Stats {
  rate: number; dmg: number; pierce: number; twin: number; vamp: number;
  cd: number; speed: number; crit: number; ammo: number; magnet: number;
}

interface InvSlot { owned: boolean; ammo: number; tier: number; heat: number; overheated: boolean }

interface Enemy {
  id: number; kind: EnemyKind; x: number; y: number; r: number;
  hp: number; maxHp: number; speed: number; dmg: number; points: number;
  elite: boolean; age: number; spawnT: number; flash: number;
  atkCd: number; tele: number; teleMax: number; teleKind: string; aimA: number;
  facing: number; slow: number; freeze: number; chill: number;
  burn: number; burnDps: number; poison: number; poisonDps: number; dotAcc: number; dotT: number;
  kx: number; ky: number; strafe: number; fuse: number; dist: number;
  phase: number; summonCd: number; beamA: number; beamT: number; beamDir: number;
  spiralN: number; spiralT: number; spiralA: number; pattern: number;
  shieldHp: number; contactCd: number; tpCd: number; dashT: number;
  links: Enemy[]; dead: boolean;
  /** Set when this enemy is a stage rival. */
  rival: RivalDef | null;
  rivalCd: number;
  /** Floor spot a rival has marked (El Thor, Raigo, Kurouzu). */
  zone: { x: number; y: number } | null;
}

type ShotKind = "bullet" | "pellet" | "plasma" | "shard" | "flame" | "saw" | "rocket" | "orb" | "reflect" | "drone" | "slug" | "grenade" | "needle" | "missile" | "kiblast" | "barrage";

interface ActiveBeam {
  kind: BeamKind;
  phase: "charge" | "fire";
  t: number;
  chargeTime: number;
  duration: number;
  radius: number;
  dps: number;
  tick: number;
  hitPowerful: boolean;
}

interface Shot {
  kind: ShotKind; x: number; y: number; vx: number; vy: number; r: number;
  life: number; max: number; dmg: number; dk: DamageKind; pierce: number; bounces: number;
  hit: Map<number, number>; crit: boolean; critMul: number; knock: number; color: string;
  spin: number; dead: boolean;
}

/** Rival VFX. All of it is cleared with the stage. */
interface Limb { x1: number; y1: number; x2: number; y2: number; r: number; life: number; max: number; color: string }
interface Dome { x: number; y: number; r: number; life: number; max: number }
interface Vortex { x: number; y: number; r: number; life: number; max: number; dmg: number }
interface StormOrb { x: number; y: number; vx: number; vy: number; life: number; max: number; tick: number; dmg: number }
interface Crack { x: number; y: number; life: number; max: number; segs: [number, number][][] }
interface Streak { x: number; y: number; a: number; life: number; max: number; color: string }
interface Shock { x: number; y: number; r: number; max: number; life: number; dur: number; dmg: number; hit: boolean }
interface Warning { kind: string; x: number; y: number; a: number; r: number; life: number; max: number; color: string }
interface RivalBubble { e: Enemy; dy: number; text: string; color: string; life: number; max: number }

interface EShot { x: number; y: number; vx: number; vy: number; r: number; life: number; dmg: number; color: string; dead: boolean; /** Times left to split into two arcs. */ fork?: number }
interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; color: string; drag: number; casing?: boolean }
interface FloatText { x: number; y: number; text: string; color: string; life: number; max: number; size: number }
interface Decal { x: number; y: number; r: number; life: number; max: number }
type Effect =
  | { t: "ring"; x: number; y: number; r: number; max: number; life: number; dur: number; color: string }
  | { t: "arc"; pts: [number, number][]; life: number; dur: number; color: string }
  | { t: "beam"; x1: number; y1: number; x2: number; y2: number; life: number; dur: number; color: string; size: number }
  | { t: "slash"; x: number; y: number; a: number; r: number; life: number; dur: number; color: string }
  | { t: "flash"; x: number; y: number; life: number; dur: number; size: number; color: string };
interface Pickup { kind: "health" | "shield" | "ammo" | "weapon"; weapon?: WeaponId; x: number; y: number; vx: number; vy: number; age: number; life: number; dead: boolean }
interface Crate { id: number; x: number; y: number; r: number; hp: number; flash: number; dead: boolean }
interface Hole { x: number; y: number; life: number; max: number; dmg: number; tick: number; crit: boolean; critMul: number }
interface Meteor { x: number; y: number; t: number; dmg: number; crit: boolean; critMul: number }
interface Ghost { x: number; y: number; life: number; flip: boolean }
interface Drone { x: number; y: number; t: number; cd: number; ang: number }
interface Banner { text: string; sub: string; color: string; t: number; max: number }
interface Lamp { x: number; y: number; color: string; ph: number }
interface Mote { x: number; y: number; s: number; v: number }

export interface EngineCallbacks {
  onSnapshot: (s: GameSnapshot) => void;
  onFullscreen: () => void;
  /** Asks for a short buzz on phones, in milliseconds. */
  onHaptic: (ms: number) => void;
}

const ENEMY_BASE: Record<EnemyKind, { hp: number; speed: number; r: number; dmg: number; points: number }> = {
  grunt: { hp: 3, speed: 28, r: 5, dmg: 14, points: 100 },
  runner: { hp: 1.6, speed: 52, r: 4, dmg: 9, points: 80 },
  sniper: { hp: 3.5, speed: 30, r: 6, dmg: 13, points: 200 },
  brute: { hp: 16, speed: 16, r: 8, dmg: 24, points: 320 },
  splitter: { hp: 6, speed: 24, r: 6, dmg: 14, points: 160 },
  mini: { hp: 1.5, speed: 50, r: 3, dmg: 7, points: 50 },
  bomber: { hp: 3, speed: 36, r: 5, dmg: 24, points: 150 },
  mage: { hp: 6, speed: 24, r: 5, dmg: 11, points: 260 },
  support: { hp: 6, speed: 26, r: 5, dmg: 8, points: 280 },
  boss: { hp: 260, speed: 16, r: 12, dmg: 30, points: 4000 },
  rival: { hp: 90, speed: 34, r: 7, dmg: 16, points: 900 },
};

const baseStats = (): Stats => ({ rate: 1, dmg: 1, pierce: 0, twin: 0, vamp: 0, cd: 1, speed: 1, crit: 0, ammo: 1, magnet: 1 });
const baseLevels = () => Object.fromEntries(UPGRADES.map((u) => [u.id, 0])) as Record<UpgradeId, number>;

/* ------------------------------------------------------------------ */
/* Engine                                                              */
/* ------------------------------------------------------------------ */

export class Engine {
  private readonly canvas: HTMLCanvasElement;
  /** Element the canvas fills. Its padding (HUD, safe areas) is kept clear of the arena. */
  private readonly host: HTMLElement;
  private readonly screen: CanvasRenderingContext2D;
  /** The scene is drawn here at pixel-art size, then enlarged onto the screen in one step. */
  private readonly world = document.createElement("canvas");
  private readonly ctx: CanvasRenderingContext2D;
  private readonly observer: ResizeObserver;
  /** World size in art pixels, where the arena's origin sits in it, and screen pixels per art pixel. */
  private view = { w: W, h: H, ox: 0, oy: 0, scale: 1 };
  private stale = true;
  private painted = "";
  private readonly cb: EngineCallbacks;
  private readonly sfx: Sfx;

  private status: GameStatus = "menu";
  private character: CharacterId;
  private stage: StageDef;
  private lowFx = false;
  private autoFire = true;
  private player: Player;
  private stats: Stats = baseStats();
  private levels = baseLevels();
  private inv: Record<WeaponId, InvSlot>;
  private current: WeaponId = "pistol";
  private beam: ActiveBeam | null = null;
  private kiSide = 1;

  private enemies: Enemy[] = [];
  private queue: Enemy[] = [];
  private shots: Shot[] = [];
  private eShots: EShot[] = [];
  private particles: Particle[] = [];
  private texts: FloatText[] = [];
  private decals: Decal[] = [];
  private effects: Effect[] = [];
  private pickups: Pickup[] = [];
  private crates: Crate[] = [];
  private holes: Hole[] = [];
  private meteors: Meteor[] = [];
  private ghosts: Ghost[] = [];
  private drone: Drone | null = null;
  private choices: UpgradeChoice[] = [];
  private banner: Banner | null = null;

  private score = 0;
  private wave = 1;
  private kills = 0;
  private streak = 0;
  private comboTimer = 0;
  private maxCombo = 0;
  private newBest = false;
  private elapsed = 0;
  private time = 0;
  private shake = 0;
  private hitstop = 0;
  private hurtFlash = 0;
  private toSpawn = 0;
  private spawned = 0;
  private spawnTimer = 0;
  private bossPending = -1;
  private clearTimer = -1;
  private fireCd = 0;
  private railCharge = -1;
  /** Vulcan barrel speed, 0-1. */
  private spin = 0;
  private smgSide = 1;
  private nextId = 1;
  private emitTimer = 0;
  private bossName = "OMEGA WARDEN";
  private rivalsOn = true;
  private rivalPending = -1;
  private limbs: Limb[] = [];
  private domes: Dome[] = [];
  private vortexes: Vortex[] = [];
  private orbs: StormOrb[] = [];
  private pillars: { x: number; y: number; life: number; max: number }[] = [];
  private cracks: Crack[] = [];
  private streaks: Streak[] = [];
  private shocks: Shock[] = [];
  private warnings: Warning[] = [];
  private bubbles: RivalBubble[] = [];

  private keys = new Set<string>();
  private mouse = { x: W / 2, y: H / 2, down: false, active: false, moveAt: -99 };
  private touchMove = { x: 0, y: 0 };
  private touchAim = { x: 0, y: 0, held: false, pushed: false, tapped: false, since: 0, keepUntil: 0 };
  private touchActive = false;
  private touchUi = false;
  private screenAt = 0;
  private wheelAt = 0;

  private raf = 0;
  private fps = 60;
  private last = performance.now();
  private destroyed = false;

  private deepLayer!: HTMLCanvasElement;
  private floorLayer!: HTMLCanvasElement;
  private vignette!: HTMLCanvasElement;
  private lamps: Lamp[] = [];
  private motes: Mote[] = [];

  constructor(canvas: HTMLCanvasElement, host: HTMLElement, cb: EngineCallbacks) {
    const screen = canvas.getContext("2d");
    const ctx = this.world.getContext("2d");
    if (!screen || !ctx) throw new Error("Canvas 2D unavailable");
    this.canvas = canvas;
    this.host = host;
    this.screen = screen;
    this.ctx = ctx;
    this.cb = cb;

    const save = getSave();
    this.sfx = new Sfx(!save.muted);
    this.sfx.setMix(save.settings);
    this.lowFx = save.settings.lowFx;
    this.rivalsOn = save.settings.rivals;
    this.character = save.hero;
    this.stage = STAGE_BY_ID[save.stage];
    this.player = this.makePlayer();
    this.inv = this.makeInventory();
    this.applyHeroTraits();
    this.motes = Array.from({ length: 48 }, () => ({ x: rand(0, 1000), y: rand(0, 1000), s: rand(0.1, 0.25), v: rand(2, 6) }));
    this.dress();
    this.fit();

    this.observer = new ResizeObserver(this.markStale);
    this.observer.observe(host);
    window.addEventListener("resize", this.markStale);
    // Browser bars sliding in and out, pinch and on-screen keyboards move only the visual viewport.
    window.visualViewport?.addEventListener("resize", this.markStale);
    window.visualViewport?.addEventListener("scroll", this.markStale);
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("blur", this.onBlur);
    document.addEventListener("visibilitychange", this.onVisibility);
    canvas.addEventListener("pointermove", this.onPointerMove);
    canvas.addEventListener("pointerdown", this.onPointerDown);
    canvas.addEventListener("pointerup", this.onPointerUp);
    canvas.addEventListener("pointercancel", this.onPointerUp);
    canvas.addEventListener("wheel", this.onWheel, { passive: false });
    canvas.addEventListener("contextmenu", this.onContext);

    this.emit();
    this.raf = requestAnimationFrame(this.loop);
  }

  /* ------------------------------ Public API ------------------------------ */

  start = (id: StageId = this.stage.id) => {
    const finished = this.status === "gameover" || this.status === "victory";
    if (finished && performance.now() - this.screenAt < SCREEN_GUARD_MS) return;
    this.sfx.unlock();
    if (this.stage.id !== id) {
      // A run owns the arena, so start() applies the stage itself rather than asking the preview.
      this.stage = STAGE_BY_ID[id];
      this.dress();
    }
    updateSave({ stage: id });
    this.stats = baseStats();
    this.applyHeroTraits();
    this.levels = baseLevels();
    this.player = this.makePlayer();
    this.inv = this.makeInventory();
    this.current = this.starter();
    this.enemies = [];
    this.queue = [];
    this.shots = [];
    this.eShots = [];
    this.particles = [];
    this.texts = [];
    this.decals = [];
    this.effects = [];
    this.pickups = [];
    this.crates = [];
    this.holes = [];
    this.meteors = [];
    this.ghosts = [];
    this.drone = null;
    this.choices = [];
    this.banner = null;
    this.score = 0;
    this.wave = 1;
    this.kills = 0;
    this.streak = 0;
    this.comboTimer = 0;
    this.maxCombo = 0;
    this.newBest = false;
    this.elapsed = 0;
    this.shake = 0;
    this.hitstop = 0;
    this.hurtFlash = 0;
    this.fireCd = 0;
    this.railCharge = -1;
    this.spin = 0;
    this.beam = null;
    this.sfx.stopBeam();
    this.rivalPending = -1;
    this.clearRivalFx();
    this.clearInputs();
    this.setupWave();
    for (let i = 0; i < this.stage.supply; i++) {
      this.dropPickup("weapon", W / 2 + (i - (this.stage.supply - 1) / 2) * 46, A.y + A.h / 2 - 34, this.rollWeapon(true));
    }
    this.status = "playing";
    this.last = performance.now();
    this.sfx.play("upgrade");
    this.emit();
  };

  setCharacter = (id: CharacterId) => {
    if (this.status === "playing" || this.status === "upgrade") return;
    this.character = id;
    updateSave({ hero: id });
    if (this.status === "menu") this.player = this.makePlayer();
    this.sfx.play("select");
    this.emit();
  };

  /** Dresses the arena for a stage. Also used by the stage menu as a live preview. */
  showStage = (id: StageId) => {
    // A run owns the arena: a menu render that lands mid-start must not move it.
    if (this.status !== "menu" || this.stage.id === id) return;
    this.stage = STAGE_BY_ID[id];
    this.dress();
  };

  /** Applies the settings screen. Safe to call at any time, also mid-run. */
  configure = (settings: Settings) => {
    this.sfx.setMix(settings);
    if (settings.rivals !== this.rivalsOn) {
      this.rivalsOn = settings.rivals;
      if (!this.rivalsOn) this.clearRivalFx();
    }
    if (settings.lowFx === this.lowFx) return;
    this.lowFx = settings.lowFx;
    this.stale = true;
  };

  setAutoFire = (on: boolean) => {
    this.autoFire = on;
  };

  click = () => this.sfx.play("select");

  togglePause = () => {
    if (this.status === "playing") {
      this.status = "paused";
      this.clearInputs();
    } else if (this.status === "paused") {
      this.status = "playing";
      this.last = performance.now();
    } else return;
    this.sfx.play("select");
    this.emit();
  };

  pause = () => {
    if (this.status === "playing") this.togglePause();
  };

  /** Android Back closes the current layer. Returns false on the main menu, where the app should leave. */
  back = () => {
    if (this.status === "menu") return false;
    if (this.status === "gameover" || this.status === "victory") this.quitToMenu();
    else this.togglePause();
    return true;
  };

  quitToMenu = () => {
    this.status = "menu";
    this.enemies = [];
    this.shots = [];
    this.eShots = [];
    this.pickups = [];
    this.crates = [];
    this.holes = [];
    this.meteors = [];
    this.effects = [];
    this.particles = [];
    this.texts = [];
    this.decals = [];
    this.ghosts = [];
    this.drone = null;
    this.banner = null;
    this.beam = null;
    this.sfx.stopBeam();
    this.clearRivalFx();
    this.player = this.makePlayer();
    this.clearInputs();
    this.emit();
  };

  toggleSound = () => {
    this.sfx.setEnabled(!this.sfx.enabled);
    updateSave({ muted: !this.sfx.enabled });
    this.sfx.play("select");
    this.emit();
  };

  chooseUpgrade = (index: number) => {
    if (this.status !== "upgrade" || performance.now() - this.screenAt < SCREEN_GUARD_MS) return;
    const choice = this.choices[index];
    if (!choice) return;
    this.applyUpgrade(choice.id);
    this.choices = [];
    this.wave++;
    this.setupWave();
    this.status = "playing";
    this.last = performance.now();
    this.sfx.play("upgrade");
    this.emit();
  };

  setTouchMove = (x: number, y: number) => {
    const len = Math.hypot(x, y);
    const s = len > 1 ? 1 / len : 1;
    this.touchMove.x = x * s;
    this.touchMove.y = y * s;
    this.touchActive = true;
  };

  /** Aim stick. Pushed: aim that way and shoot. Tapped or resting: shoot at the nearest enemy. */
  setTouchAim = (x: number, y: number, held: boolean) => {
    const aim = this.touchAim;
    if (held && !aim.held) {
      aim.since = this.elapsed;
      aim.pushed = false;
      aim.keepUntil = 0;
    }
    if (held && Math.hypot(x, y) > AIM_DEADZONE) aim.pushed = true;
    if (!held && aim.held) {
      // Hold the aim for a moment after release, so a charging railgun fires where it was pointed.
      if (aim.pushed) aim.keepUntil = this.elapsed + 0.45;
      else if (this.elapsed - aim.since < AUTO_FIRE_DELAY) aim.tapped = true;
    }
    aim.x = x;
    aim.y = y;
    aim.held = held;
    this.touchActive = true;
  };

  /** On phones, text in the arena is a size larger and losing focus pauses the game. */
  setTouchUi = (on: boolean) => {
    this.touchUi = on;
  };

  triggerAbility = () => this.useAbility();
  cycleWeapon = (dir: number) => this.cycle(dir);
  selectWeapon = (id: WeaponId) => {
    if (this.status === "playing") this.switchWeapon(id);
  };

  destroy = () => {
    this.destroyed = true;
    cancelAnimationFrame(this.raf);
    this.observer.disconnect();
    window.removeEventListener("resize", this.markStale);
    window.visualViewport?.removeEventListener("resize", this.markStale);
    window.visualViewport?.removeEventListener("scroll", this.markStale);
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("blur", this.onBlur);
    document.removeEventListener("visibilitychange", this.onVisibility);
    this.canvas.removeEventListener("pointermove", this.onPointerMove);
    this.canvas.removeEventListener("pointerdown", this.onPointerDown);
    this.canvas.removeEventListener("pointerup", this.onPointerUp);
    this.canvas.removeEventListener("pointercancel", this.onPointerUp);
    this.canvas.removeEventListener("wheel", this.onWheel);
    this.canvas.removeEventListener("contextmenu", this.onContext);
    this.sfx.close();
  };

  /* ------------------------------ Setup ------------------------------ */

  private makePlayer(): Player {
    const c = CHARACTERS[this.character];
    return {
      x: W / 2, y: A.y + A.h / 2 + 20, r: 5,
      hp: c.hp, maxHp: c.hp, shield: c.shield, maxShield: c.shield,
      baseSpeed: c.speed, speed: c.speed, aim: -Math.PI / 2,
      invuln: 0, abilityCd: 0, abilityMax: c.cooldown,
      dashT: 0, dashX: 0, dashY: -1, overdrive: 0, phase: 0, nextCrit: false,
      shieldDelay: 0, kick: 0, moving: false, walk: 0, faceX: 0, faceY: -1, ghostT: 0, barrier: 0,
      spirit: 0, surge: 0, slow: 0,
    };
  }

  /** Hero-wide changes that sit outside the upgrade table. */
  private applyHeroTraits() {
    this.stats.rate = 1;
    if (this.character === "goku") this.stats.rate = 1.1;
  }


  /** Weapon chosen in the arsenal, or the hero's signature weapon. */
  private starter() {
    const save = getSave();
    const signature = CHARACTERS[this.character].signature;
    if (save.weapon !== "pistol" && save.weapon !== signature && isWeaponOpen(save, save.weapon)) return save.weapon;
    if (signature) return signature;
    return isWeaponOpen(save, save.weapon) ? save.weapon : "pistol";
  }

  private makeInventory() {
    const inv = {} as Record<WeaponId, InvSlot>;
    const starter = this.starter();
    const signature = CHARACTERS[this.character].signature;
    for (const w of WEAPONS) {
      const owned = w.id === "pistol" || w.id === starter || w.id === signature;
      inv[w.id] = { owned, ammo: owned ? w.ammo : 0, tier: 1, heat: 0, overheated: false };
    }
    return inv;
  }

  private maxAmmo(id: WeaponId) {
    const w = WEAPON_BY_ID[id];
    if (!w.ammo) return 0;
    return Math.round(w.ammo * this.stats.ammo * (1 + 0.25 * (this.inv[id].tier - 1)));
  }

  /** Difficulty. Stages start further along the scale that Endless climbs one wave at a time. */
  private get level() {
    return this.stage.level + this.wave;
  }

  private get bossWave() {
    return this.stage.waves ? this.wave === this.stage.waves : this.wave % 5 === 0;
  }

  private setupWave() {
    const boss = this.bossWave;
    this.toSpawn = boss ? 3 + Math.floor(this.level / 2) : Math.round(7 + this.level * 2.3);
    this.spawned = 0;
    this.spawnTimer = 1.3;
    this.bossPending = boss ? 2.6 : -1;
    this.clearTimer = -1;
    this.eShots = [];
    if (boss) {
      this.bossName = this.stage.boss || pick(["OMEGA WARDEN", "IRON HYDRA", "NULL TITAN", "CRIMSON ENGINE"]);
      this.setBanner("BOSS INCOMING", `WAVE ${this.wave} // ${this.bossName}`, "#ff3355", 2.8);
      this.sfx.play("alarm");
    } else {
      const tips = [
        "HOLD THE SECTOR",
        "SMASH CRATES FOR WEAPONS",
        "FLANK SHIELD BRUTES",
        "KILL SUPPORT BOTS FIRST",
        "CHAIN KILLS FOR COMBO",
        "WATCH FOR RED LASERS",
      ];
      const opening = this.wave === 1 && this.stage.num > 0;
      const title = opening ? this.stage.name : `WAVE ${this.wave}`;
      this.setBanner(title, opening ? `STAGE ${this.stage.num} // ${this.stage.waves} WAVES` : tips[(this.wave - 1) % tips.length], this.stage.theme.glow[0], 2);
    }
    // The stage rival opens the fight ~1.5s into wave 1 and returns powered up for the boss wave.
    const rival = this.rivalsOn ? RIVAL_BY_STAGE[this.stage.id] : undefined;
    if (rival && this.stage.num > 0) this.rivalPending = this.wave === 1 ? 1.5 : this.bossWave ? 2.6 : -1;
    else this.rivalPending = -1;
    const crateCount = 1 + (this.wave % 2 === 0 ? 1 : 0) + (this.level > 6 ? 1 : 0);
    for (let i = 0; i < crateCount; i++) this.spawnCrate();
  }

  private setBanner(text: string, sub: string, color: string, t: number) {
    this.banner = { text, sub, color, t, max: t };
  }

  private spawnCrate() {
    if (this.crates.length >= 5) return;
    for (let i = 0; i < 20; i++) {
      const x = rand(A.x + 30, AR - 30);
      const y = rand(A.y + 30, AB - 30);
      if (Math.hypot(x - this.player.x, y - this.player.y) < 50) continue;
      if (this.crates.some((c) => Math.hypot(c.x - x, c.y - y) < 30)) continue;
      this.crates.push({ id: this.nextId++, x, y, r: 7, hp: 4 + this.level * 0.4, flash: 0, dead: false });
      return;
    }
  }

  /** Brings the stage rival onto the field. `phase2` is the powered-up Wave 5 rematch. */
  private spawnRival(rival: RivalDef, phase2: boolean) {
    const hpMul = 1 + (this.level - 1) * 0.14;
    const e = this.makeEnemy("rival", clamp(W / 2 + 130, A.x + 40, AR - 40), A.y + 46, false);
    e.rival = rival;
    e.hp = e.maxHp = rival.hp * hpMul * (phase2 ? 1.45 : 1);
    e.phase = phase2 ? 2 : 1;
    e.speed = rival.speed * (phase2 ? 1.3 : 1);
    e.dmg = rival.dmg;
    e.shieldHp = phase2 ? rival.shield : 0;
    e.spawnT = 0.7;
    e.rivalCd = 0.8;
    this.enemies.push(e);
    this.burst(e.x, e.y, rival.color, 22, 90);
    this.effects.push({ t: "ring", x: e.x, y: e.y, r: 4, max: 46, life: 0.45, dur: 0.45, color: rival.color });
    this.setBanner("CHALLENGER APPEARED", `${rival.name} // ${rival.title}`, rival.color, 2.2);
    this.say(e, rival.intro, rival.color, 2.6);
    this.sfx.play("rivalIn");
    this.shake = Math.max(this.shake, 4);
    this.cb.onHaptic(40);
    return e;
  }

  /** A comic speech bubble that follows its rival around. */
  private say(e: Enemy, text: string, color: string, life: number) {
    this.bubbles = this.bubbles.filter((b) => b.e !== e);
    this.bubbles.push({ e, dy: -e.r - 20, text, color, life, max: life });
  }

  /** Removes every rival trace: entities, limbs, domes, vortexes, orbs, cracks and bubbles. */
  private clearRivalFx() {
    this.enemies = this.enemies.filter((e) => e.kind !== "rival");
    this.limbs = [];
    this.domes = [];
    this.vortexes = [];
    this.orbs = [];
    this.pillars = [];
    this.cracks = [];
    this.streaks = [];
    this.shocks = [];
    this.warnings = [];
    this.bubbles = [];
    this.rivalPending = -1;
  }

  /* ------------------------------ Input ------------------------------ */

  private onKeyDown = (e: KeyboardEvent) => {
    const code = e.code;
    if (this.status === "playing" && ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(code)) {
      e.preventDefault();
    }
    if (e.repeat) {
      this.keys.add(code);
      return;
    }
    this.sfx.unlock();
    if (code === "KeyM") this.toggleSound();
    if (code === "KeyF") this.cb.onFullscreen();
    if ((code === "KeyP" || code === "Escape") && (this.status === "playing" || this.status === "paused")) {
      e.preventDefault();
      this.togglePause();
      return;
    }
    if (this.status === "upgrade") {
      const n = ["Digit1", "Digit2", "Digit3"].indexOf(code);
      if (n >= 0) this.chooseUpgrade(n);
      return;
    }
    if (this.status !== "playing") return;
    if (code === "Space" || code === "ShiftLeft" || code === "ShiftRight") this.useAbility();
    if (code === "KeyQ") this.cycle(-1);
    if (code === "KeyE") this.cycle(1);
    const slotKeys = ["Digit1", "Digit2", "Digit3", "Digit4", "Digit5", "Digit6", "Digit7", "Digit8", "Digit9", "Digit0", "Minus", "Equal"];
    const slot = slotKeys.indexOf(code);
    if (slot >= 0) this.switchWeapon(WEAPONS[slot].id);
    this.keys.add(code);
  };

  private onKeyUp = (e: KeyboardEvent) => this.keys.delete(e.code);
  private onBlur = () => {
    this.clearInputs();
    // On a phone, losing focus means the notification shade or a dialog now covers the game.
    if (this.touchUi) this.pause();
  };
  private onVisibility = () => {
    if (document.hidden && this.status === "playing") this.togglePause();
  };
  private onContext = (e: Event) => e.preventDefault();

  /** Screen position to arena coordinates, exact at any size, zoom or pixel ratio. */
  private toWorld(e: PointerEvent) {
    const r = this.canvas.getBoundingClientRect();
    const { scale, ox, oy } = this.view;
    return {
      x: ((e.clientX - r.left) / r.width) * (this.canvas.width / scale) - ox,
      y: ((e.clientY - r.top) / r.height) * (this.canvas.height / scale) - oy,
    };
  }

  private onPointerMove = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    const p = this.toWorld(e);
    this.mouse.x = p.x;
    this.mouse.y = p.y;
    this.mouse.active = true;
    this.mouse.moveAt = this.elapsed;
    this.touchActive = false;
  };

  private onPointerDown = (e: PointerEvent) => {
    this.sfx.unlock();
    const p = this.toWorld(e);
    if (e.pointerType !== "mouse" || e.button !== 0 || this.status !== "playing") return;
    this.mouse.x = p.x;
    this.mouse.y = p.y;
    this.mouse.down = true;
    this.mouse.active = true;
    this.mouse.moveAt = this.elapsed;
    this.touchActive = false;
    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
  };

  private onPointerUp = (e: PointerEvent) => {
    if (e.pointerType === "mouse") this.mouse.down = false;
  };

  private onWheel = (e: WheelEvent) => {
    if (this.status !== "playing") return;
    e.preventDefault();
    const now = performance.now();
    if (now - this.wheelAt < 90 || Math.abs(e.deltaY) < 1) return;
    this.wheelAt = now;
    this.cycle(e.deltaY > 0 ? 1 : -1);
  };

  private clearInputs() {
    this.keys.clear();
    this.mouse.down = false;
    this.beam = null;
    this.sfx.stopBeam();
    this.touchAim = { x: 0, y: 0, held: false, pushed: false, tapped: false, since: 0, keepUntil: 0 };
    this.touchMove.x = 0;
    this.touchMove.y = 0;
    this.railCharge = -1;
  }

  private getMovement() {
    let x = (this.keys.has("KeyD") || this.keys.has("ArrowRight") ? 1 : 0) - (this.keys.has("KeyA") || this.keys.has("ArrowLeft") ? 1 : 0);
    let y = (this.keys.has("KeyS") || this.keys.has("ArrowDown") ? 1 : 0) - (this.keys.has("KeyW") || this.keys.has("ArrowUp") ? 1 : 0);
    if (Math.hypot(this.touchMove.x, this.touchMove.y) > 0.05) {
      x = this.touchMove.x;
      y = this.touchMove.y;
    }
    const len = Math.hypot(x, y);
    if (len > 1) {
      x /= len;
      y /= len;
    }
    return { x, y, amount: Math.min(1, len) };
  }

  /* ------------------------------ Loop ------------------------------ */

  private markStale = () => {
    this.stale = true;
  };

  /**
   * Fits the game to its container. The canvas buffer is always the container's exact size times the
   * pixel ratio (at most 2), so nothing is stretched and touches land where they look. The arena takes
   * the largest size that fits inside the container's padding; the backdrop fills everything else.
   */
  private fit() {
    this.stale = false;
    const box = this.host.getBoundingClientRect();
    if (box.width < 1 || box.height < 1) return;
    const ratio = this.lowFx ? 1 : Math.min(2, window.devicePixelRatio || 1);
    const bw = Math.max(1, Math.round(box.width * ratio));
    const bh = Math.max(1, Math.round(box.height * ratio));
    if (this.canvas.width !== bw) this.canvas.width = bw;
    if (this.canvas.height !== bh) this.canvas.height = bh;
    this.canvas.style.width = `${box.width}px`;
    this.canvas.style.height = `${box.height}px`;

    const pad = getComputedStyle(this.host);
    const left = parseFloat(pad.paddingLeft) * ratio;
    const top = parseFloat(pad.paddingTop) * ratio;
    const roomW = Math.max(1, bw - left - parseFloat(pad.paddingRight) * ratio);
    const roomH = Math.max(1, bh - top - parseFloat(pad.paddingBottom) * ratio);
    const largest = Math.min(roomW / (A.w + FRAME * 2), roomH / (A.h + FRAME * 2));
    // Whole-number scaling keeps every art pixel the same size. Used when it costs little room.
    const whole = Math.floor(largest);
    const scale = whole > 0 && whole / largest > 0.93 ? whole : largest;
    const w = Math.ceil(bw / scale);
    const h = Math.ceil(bh / scale);
    this.view = {
      w, h, scale,
      ox: Math.round((left + roomW / 2) / scale - (A.x + A.w / 2)),
      oy: Math.round((top + roomH / 2) / scale - (A.y + A.h / 2)),
    };
    const key = `${w}x${h}-${this.stage.id}`;
    if (key === this.painted) return;
    this.painted = key;
    this.world.width = w;
    this.world.height = h;
    this.deepLayer = paintDeep(w + 64, h + 64, this.stage.theme);
    this.vignette = paintVignette(w, h);
  }

  /** Paints the floor and lamps in the stage's colors; the backdrop follows with the next fit. */
  private dress() {
    const { theme } = this.stage;
    this.floorLayer = paintFloor(A.w, A.h, theme);
    const lamp = (x: number, y: number, i: number, ph: number) => this.lamps.push({ x, y, color: theme.glow[i % 3], ph });
    this.lamps = [];
    for (let i = 0; i < 9; i++) lamp(A.x + 26 + i * 52, A.y + 1, i, i * 0.7);
    for (let i = 0; i < 9; i++) lamp(A.x + 26 + i * 52, AB - 2, i + 1, i * 0.5 + 2);
    for (let i = 0; i < 4; i++) lamp(A.x + 1, A.y + 30 + i * 50, i, i);
    for (let i = 0; i < 4; i++) lamp(AR - 2, A.y + 30 + i * 50, i + 2, i + 1);
    this.stale = true;
  }

  private track() {
    if (this.status === "menu" || this.status === "gameover" || this.status === "victory") return "menu";
    return this.bossPending > 0 || this.enemies.some((e) => e.kind === "boss") ? "boss" : "battle";
  }

  private loop = (now: number) => {
    if (this.destroyed) return;
    const gap = now - this.last;
    const dt = Math.min(0.033, Math.max(0, gap / 1000));
    if (gap > 0) this.fps += (1000 / gap - this.fps) * 0.05;
    this.last = now;
    this.time += dt;
    if (this.stale) this.fit();
    if (this.status === "playing") this.update(dt);
    this.sfx.tick(this.track(), STAGE_KEYS[this.stage.num], this.status === "paused" || this.status === "upgrade");
    this.render();
    this.raf = requestAnimationFrame(this.loop);
  };

  private update(dt: number) {
    if (this.hitstop > 0) {
      this.hitstop -= dt;
      return;
    }
    this.elapsed += dt;
    this.shake = Math.max(0, this.shake - dt * 14);
    this.hurtFlash = Math.max(0, this.hurtFlash - dt);
    if (this.banner) {
      this.banner.t -= dt;
      if (this.banner.t <= 0) this.banner = null;
    }
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.streak = 0;
    }
    this.fireCd = Math.max(0, this.fireCd - dt);

    this.updatePlayer(dt);
    if (this.status !== "playing") return;
    this.updateBeam(dt);
    if (this.status !== "playing") return;

    const firing = this.beam ? false : this.wantsFire();
    this.spin = clamp(this.spin + (firing && this.current === "vulcan" ? dt / 1.1 : -dt / 0.5), 0, 1);
    if (firing) this.fire();
    this.updateRail(dt);

    this.updateSpawning(dt);
    this.updateEnemies(dt);
    this.updateShots(dt);
    this.updateEShots(dt);
    this.updateHoles(dt);
    this.updateMeteors(dt);
    this.updateDrone(dt);
    this.updatePickups(dt);
    this.updateFx(dt);
    this.updateRivalFx(dt);

    if (this.queue.length) {
      this.enemies.push(...this.queue);
      this.queue = [];
    }
    this.enemies = this.enemies.filter((e) => !e.dead);
    this.crates = this.crates.filter((c) => !c.dead);
    this.updateWave(dt);

    this.emitTimer -= dt;
    if (this.emitTimer <= 0) {
      this.emitTimer = 0.1;
      this.emit();
    }
  }

  private wantsFire() {
    if (this.mouse.down || this.keys.has("KeyJ") || this.keys.has("KeyK")) return true;
    const aim = this.touchAim;
    const push = Math.hypot(aim.x, aim.y);
    if (aim.held && push > (this.autoFire ? AIM_DEADZONE : EDGE_FIRE)) return true;
    const resting = this.autoFire && aim.held && this.elapsed - aim.since > AUTO_FIRE_DELAY;
    if (!resting && !aim.tapped) return false;
    aim.tapped = false;
    return this.nearestEnemy(this.player.x, this.player.y, AUTO_AIM_RANGE) !== null;
  }

  /* ------------------------------ Player ------------------------------ */

  private updatePlayer(dt: number) {
    const p = this.player;
    p.invuln = Math.max(0, p.invuln - dt);
    p.abilityCd = Math.max(0, p.abilityCd - dt);
    p.overdrive = Math.max(0, p.overdrive - dt);
    p.phase = Math.max(0, p.phase - dt);
    p.kick = Math.max(0, p.kick - dt * 30);
    p.barrier = Math.max(0, p.barrier - dt);
    if (p.barrier > 0) p.hp = Math.min(p.maxHp, p.hp + 5 * dt);
    p.surge = Math.max(0, p.surge - dt);
    if (this.character === "vegeta" && p.surge <= 0 && p.hp > 0 && p.hp <= p.maxHp * 0.4) {
      p.surge = 2.5;
      this.addText("ROYAL SURGE", p.x, p.y - 14, "#ff2a9d", 8);
      this.sfx.play("overdrive");
    }
    p.slow = Math.max(0, p.slow - dt);
    p.shieldDelay -= dt;
    if (this.character === "volt" && p.shieldDelay <= 0 && p.shield < p.maxShield) {
      p.shield = Math.min(p.maxShield, p.shield + 14 * dt);
    }
    for (const w of WEAPONS) {
      if (!w.heat) continue;
      const s = this.inv[w.id];
      s.heat = Math.max(0, s.heat - dt * (s.overheated ? 0.45 : 0.6));
      if (s.overheated && s.heat <= 0) s.overheated = false;
    }

    // Movement — same physics as the original: speed * dt, 0.15s dash at 3.15x.
    const mv = this.getMovement();
    p.moving = mv.amount > 0.08;
    if (p.moving && p.dashT <= 0) {
      p.faceX = mv.x;
      p.faceY = mv.y;
    }
    if (p.dashT > 0) {
      p.dashT -= dt;
      p.x += p.dashX * p.speed * 3.15 * dt;
      p.y += p.dashY * p.speed * 3.15 * dt;
      p.ghostT -= dt;
      if (p.ghostT <= 0) {
        p.ghostT = 0.022;
        this.ghosts.push({ x: p.x, y: p.y, life: 0.3, flip: Math.cos(p.aim) < 0 });
      }
    } else {
      const speedMul = (this.beam ? (this.beam.phase === "fire" ? 0.35 : 0.55) : 1) * (p.slow > 0 ? 0.6 : 1);
      p.x += mv.x * p.speed * speedMul * dt;
      p.y += mv.y * p.speed * speedMul * dt;
    }
    if (p.moving) p.walk += dt;
    for (const c of this.crates) {
      const dx = p.x - c.x;
      const dy = p.y - c.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d < c.r + p.r) {
        p.x = c.x + (dx / d) * (c.r + p.r);
        p.y = c.y + (dy / d) * (c.r + p.r);
      }
    }
    p.x = clamp(p.x, A.x + p.r + 1, AR - p.r - 1);
    p.y = clamp(p.y, A.y + p.r + 1, AB - p.r - 1);

    if (p.overdrive > 0 && Math.random() < 0.6) {
      this.addP(p.x + rand(-5, 5), p.y + rand(-4, 6), rand(-8, 8), rand(-30, -10), 0.4, pick(["#ff7a2f", "#ffd34d", "#ff4a2f"]), 2, 2);
    }
    if (p.phase > 0 && Math.random() < 0.5) {
      this.addP(p.x + rand(-6, 6), p.y + rand(-6, 6), 0, rand(-12, -4), 0.5, "#b48cff", 1, 1);
    }

    // Aim — a pushed stick wins, then the mouse when in use, otherwise auto-aim.
    const stick = this.touchAim;
    const usingMouse = this.mouse.active && !this.touchActive && (this.mouse.down || this.elapsed - this.mouse.moveAt < 2.5);
    let desiredAim = p.aim;
    if (stick.held && Math.hypot(stick.x, stick.y) > AIM_DEADZONE) {
      desiredAim = Math.atan2(stick.y, stick.x);
    } else if (usingMouse) {
      desiredAim = Math.atan2(this.mouse.y - (p.y + 1), this.mouse.x - p.x);
    } else if (this.elapsed >= stick.keepUntil) {
      const t = this.nearestEnemy(p.x, p.y, AUTO_AIM_RANGE);
      if (t) desiredAim = Math.atan2(t.y - p.y, t.x - p.x);
      else if (p.moving) desiredAim = Math.atan2(mv.y, mv.x);
    }
    if (this.beam?.phase === "fire") {
      p.aim += clamp(angDiff(desiredAim, p.aim), -2.4 * dt, 2.4 * dt);
    } else {
      p.aim = desiredAim;
    }
  }

  private useAbility() {
    if (this.status !== "playing" || this.beam) return;
    const p = this.player;
    if (p.abilityCd > 0) return;
    const c = CHARACTERS[this.character];
    const cd = c.cooldown * this.stats.cd;
    if (this.character === "vector") {
      const mv = this.getMovement();
      let dx = mv.x;
      let dy = mv.y;
      if (Math.hypot(dx, dy) < 0.1) {
        dx = p.faceX;
        dy = p.faceY;
      }
      const len = Math.hypot(dx, dy) || 1;
      p.dashX = dx / len;
      p.dashY = dy / len;
      p.dashT = 0.15;
      p.invuln = Math.max(p.invuln, 0.3);
      this.burst(p.x, p.y, "#2fd8ff", 8, 50);
      this.sfx.play("dash");
    } else if (this.character === "blaze") {
      p.overdrive = 4;
      this.effects.push({ t: "ring", x: p.x, y: p.y, r: 4, max: 34, life: 0.35, dur: 0.35, color: "#ff7a2f" });
      this.addText("OVERDRIVE!", p.x, p.y - 14, "#ffb040", 8);
      this.sfx.play("overdrive");
    } else if (this.character === "volt") {
      this.drone = { x: p.x, y: p.y - 8, t: 10, cd: 0.2, ang: 0 };
      this.burst(p.x, p.y - 8, "#7dfcff", 10, 40);
      this.addText("DRONE ONLINE", p.x, p.y - 14, "#7dfcff", 7);
      this.sfx.play("weapon");
    } else if (this.character === "phantom") {
      p.phase = 2;
      p.nextCrit = true;
      this.burst(p.x, p.y, "#b48cff", 14, 45);
      this.addText("PHASE", p.x, p.y - 14, "#d2b8ff", 7);
      this.sfx.play("phase");
    } else if (this.character === "nova") {
      this.explosion(p.x, p.y, 64, 9 * this.stats.dmg, { palette: "nova" });
      for (const b of this.eShots) if (Math.hypot(b.x - p.x, b.y - p.y) < 90) b.dead = true;
      this.sfx.play("shockwave");
    } else if (this.character === "glace") {
      for (const e of this.enemies) {
        if (e.dead || e.spawnT > 0 || Math.hypot(e.x - p.x, e.y - p.y) > 95) continue;
        e.freeze = e.kind === "boss" ? 0.7 : 2;
        this.damageEnemy(e, 2 * this.stats.dmg, { dk: "cryo" });
        this.burst(e.x, e.y, "#bfefff", 6, 35);
      }
      this.effects.push({ t: "ring", x: p.x, y: p.y, r: 6, max: 95, life: 0.4, dur: 0.4, color: "#bfefff" });
      this.addText("DEEP FREEZE", p.x, p.y - 14, "#bfefff", 7);
      this.sfx.play("freeze");
    } else if (this.character === "aegis") {
      p.barrier = 4;
      this.effects.push({ t: "ring", x: p.x, y: p.y, r: 4, max: BARRIER_RADIUS, life: 0.3, dur: 0.3, color: "#4fe08a" });
      this.addText("BARRIER", p.x, p.y - 14, "#8dffb8", 7);
      this.sfx.play("barrier");
    } else if (this.character === "goku") {
      this.startBeamAbility("kamehameha");
    } else if (this.character === "vegeta") {
      this.startBeamAbility("galick");
    } else {
      this.blinkStrike();
    }
    p.abilityCd = cd;
    p.abilityMax = cd;
  }

  private startBeamAbility(kind: BeamKind) {
    const def = BEAMS[kind];
    this.beam = {
      kind,
      phase: "charge",
      t: def.charge,
      chargeTime: def.charge,
      duration: def.duration,
      radius: def.radius,
      dps: def.dps,
      tick: 0.1,
      hitPowerful: false,
    };
    this.sfx.beamCharge(kind);
    this.addText(kind === "kamehameha" ? "KAMEHAMEHA" : "GALICK GUN", this.player.x, this.player.y - 14, def.color, 8);
  }

  private beamOrigin() {
    const p = this.player;
    return { x: p.x + Math.cos(p.aim) * 9, y: p.y + Math.sin(p.aim) * 9 };
  }

  private beamTip() {
    const origin = this.beamOrigin();
    const dx = Math.cos(this.player.aim);
    const dy = Math.sin(this.player.aim);
    let range = 640;
    if (dx > 0) range = Math.min(range, (AR - origin.x) / dx);
    if (dx < 0) range = Math.min(range, (A.x - origin.x) / dx);
    if (dy > 0) range = Math.min(range, (AB - origin.y) / dy);
    if (dy < 0) range = Math.min(range, (A.y - origin.y) / dy);
    range = Math.max(20, range);
    return { ...origin, x: origin.x + dx * range, y: origin.y + dy * range, range, dx, dy };
  }

  private segmentDistance(x: number, y: number, x1: number, y1: number, x2: number, y2: number) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const lengthSq = dx * dx + dy * dy;
    const t = lengthSq ? clamp(((x - x1) * dx + (y - y1) * dy) / lengthSq, 0, 1) : 0;
    return Math.hypot(x - (x1 + dx * t), y - (y1 + dy * t));
  }

  private updateBeam(dt: number) {
    const beam = this.beam;
    if (!beam) return;
    beam.t -= dt;
    if (beam.phase === "charge") {
      const origin = this.beamOrigin();
      for (let i = 0; i < 4; i++) {
        const a = rand(0, TAU);
        const dist = rand(12, 24);
        this.addP(origin.x + Math.cos(a) * dist, origin.y + Math.sin(a) * dist, -Math.cos(a) * 55, -Math.sin(a) * 55, 0.22, beam.kind === "galick" ? "#ff2a9d" : "#7dfcff", 1, 1);
      }
      if (beam.t <= 0) {
        beam.phase = "fire";
        beam.t = beam.duration;
        beam.tick = 0;
        this.sfx.startBeam(beam.kind);
        this.shake = Math.max(this.shake, 2);
      }
      return;
    }
    const tip = this.beamTip();
    beam.tick -= dt;
    for (let i = 0; i < 3; i++) {
      const along = rand(0, tip.range);
      this.addP(tip.x - tip.dx * along, tip.y - tip.dy * along, rand(-25, 25), rand(-25, 25), 0.22, beam.kind === "galick" ? "#ff2a9d" : "#00e5ff", 1, 2);
    }
    this.addP(tip.x, tip.y, rand(-40, 40), rand(-40, 40), 0.2, "#ffffff", 2, 2);
    for (const shot of this.eShots) {
      if (!shot.dead && this.segmentDistance(shot.x, shot.y, tip.x, tip.y, this.beamOrigin().x, this.beamOrigin().y) <= beam.radius + shot.r) {
        shot.dead = true;
        this.burst(shot.x, shot.y, "#ffffff", 3, 35);
      }
    }
    if (beam.tick <= 0) {
      beam.tick = 0.15;
      const origin = this.beamOrigin();
      const tickDamage = beam.dps * 0.15 * this.stats.dmg;
      for (const e of this.enemies) {
        if (e.dead || e.spawnT > 0) continue;
        if (this.segmentDistance(e.x, e.y, origin.x, origin.y, tip.x, tip.y) > beam.radius + e.r) continue;
        if (e.kind === "boss" || e.elite || e.kind === "brute") beam.hitPowerful = true;
        const roll = this.rollCrit();
        this.damageEnemy(e, tickDamage, { dk: "plasma", crit: roll.crit, critMul: roll.mul, knock: 26, dirX: tip.dx, dirY: tip.dy, silent: !roll.crit });
      }
      for (const crate of this.crates) {
        if (!crate.dead && this.segmentDistance(crate.x, crate.y, origin.x, origin.y, tip.x, tip.y) <= beam.radius + crate.r) {
          this.damageCrate(crate, tickDamage * 0.35);
        }
      }
    }
    this.shake = Math.max(this.shake, beam.kind === "galick" ? 1.6 : 1.1);
    if (beam.t <= 0) this.endBeam();
  }

  private endBeam() {
    const beam = this.beam;
    if (!beam) return;
    this.beam = null;
    this.sfx.stopBeam();
    const def = BEAMS[beam.kind];
    const tip = this.beamTip();
    const radius = beam.hitPowerful ? def.impactRadius : def.impactRadius * 0.65;
    const dmg = def.impactDamage * this.stats.dmg * (beam.hitPowerful ? 1 : 0.55);
    if (beam.kind === "galick" || beam.hitPowerful) {
      this.explosion(tip.x, tip.y, radius, dmg, { palette: beam.kind === "galick" ? "galick" : "kamehameha" });
    } else {
      this.effects.push({ t: "ring", x: tip.x, y: tip.y, r: 3, max: radius, life: 0.25, dur: 0.25, color: def.color });
      this.burst(tip.x, tip.y, def.glow, 14, 70);
    }
    this.sfx.beamImpact(beam.kind);
    this.shake = Math.max(this.shake, beam.kind === "galick" ? 6 : 4);
  }


  /** Razor: appears behind an enemy, the one being aimed at if there is one, and cuts everything close by. */
  private blinkStrike() {
    const p = this.player;
    const target = this.targetAhead(160, 0.9) ?? this.nearestEnemy(p.x, p.y, 160);
    const a = target ? Math.atan2(target.y - p.y, target.x - p.x) : p.aim;
    const reach = target ? Math.hypot(target.x - p.x, target.y - p.y) + target.r + 8 : 60;
    for (let i = 0; i < 6; i++) {
      this.ghosts.push({ x: p.x + Math.cos(a) * reach * (i / 6), y: p.y + Math.sin(a) * reach * (i / 6), life: 0.12 + i * 0.03, flip: Math.cos(a) < 0 });
    }
    p.x = clamp(p.x + Math.cos(a) * reach, A.x + p.r + 1, AR - p.r - 1);
    p.y = clamp(p.y + Math.sin(a) * reach, A.y + p.r + 1, AB - p.r - 1);
    p.invuln = Math.max(p.invuln, 0.45);
    for (const e of this.enemies) {
      const d = Math.hypot(e.x - p.x, e.y - p.y) || 1;
      if (e.dead || e.spawnT > 0 || d - e.r > 32) continue;
      this.damageEnemy(e, 13 * this.stats.dmg, { dk: "melee", crit: true, critMul: 1.6, knock: 120, dirX: (e.x - p.x) / d, dirY: (e.y - p.y) / d });
    }
    for (const turn of [0, Math.PI]) {
      this.effects.push({ t: "slash", x: p.x, y: p.y, a: a + turn, r: 30, life: 0.2, dur: 0.2, color: "#ff4a5a" });
    }
    this.sfx.play("blink");
  }

  private hurtPlayer(amount: number) {
    const p = this.player;
    if (p.invuln > 0 || p.dashT > 0 || p.phase > 0 || this.status !== "playing") return;
    if (this.character === "aegis") amount *= 0.85;
    if (this.character === "vegeta") amount *= 0.85;
    if (this.beam) amount *= 0.6;
    if (p.barrier > 0) amount *= 0.5;
    let rem = Math.round(amount);
    if (p.shield > 0) {
      const absorb = Math.min(p.shield, rem);
      p.shield -= absorb;
      rem -= absorb;
      this.burst(p.x, p.y, "#4fc3ff", 6, 40);
      if (p.shield <= 0) this.sfx.play("shieldBreak");
    }
    p.hp = Math.max(0, p.hp - rem);
    p.shieldDelay = 3;
    p.invuln = 0.55;
    this.shake = Math.max(this.shake, 4);
    this.hurtFlash = 0.28;
    this.addText(`-${Math.round(amount)}`, p.x, p.y - 12, "#ff4a5a", 7);
    this.burst(p.x, p.y, "#ff4a5a", 8, 55);
    this.sfx.play("hurt");
    this.cb.onHaptic(25);
    if (p.hp <= 0) this.finish(false);
  }

  /** Ends the run: the hero fell, or the last wave of a stage is beaten. */
  private finish(won: boolean) {
    this.status = won ? "victory" : "gameover";
    this.screenAt = performance.now();
    this.clearInputs();
    this.newBest = recordRun(this.stage.id, this.score, won);
    this.banner = null;
    if (!won) this.burst(this.player.x, this.player.y, "#ff9a4d", 34, 100);
    this.sfx.play(won ? "victory" : "gameOver");
    this.cb.onHaptic(60);
    this.emit();
  }

  /* ------------------------------ Weapons ------------------------------ */

  private usable(id: WeaponId) {
    const s = this.inv[id];
    const w = WEAPON_BY_ID[id];
    return s.owned && (w.ammo === 0 || s.ammo > 0);
  }

  private switchWeapon(id: WeaponId) {
    if (!this.inv[id].owned) return;
    if (!this.usable(id)) {
      this.sfx.play("empty");
      this.addText("EMPTY", this.player.x, this.player.y - 14, "#ff4a5a", 6);
      return;
    }
    if (id === this.current) return;
    this.current = id;
    this.railCharge = -1;
    this.fireCd = Math.max(this.fireCd, 0.12);
    this.sfx.play("switch");
    const w = WEAPON_BY_ID[id];
    this.addText(w.name.toUpperCase(), this.player.x, this.player.y - 14, RARITY[w.rarity].color, 6);
  }

  private cycle(dir: number) {
    if (this.status !== "playing") return;
    const idx = WEAPONS.findIndex((w) => w.id === this.current);
    for (let i = 1; i <= WEAPONS.length; i++) {
      const w = WEAPONS[(idx + dir * i + WEAPONS.length * 2) % WEAPONS.length];
      if (this.usable(w.id)) {
        this.switchWeapon(w.id);
        return;
      }
    }
  }

  private weaponDamage(w: WeaponDef) {
    let d = w.damage * (1 + 0.3 * (this.inv[w.id].tier - 1)) * this.stats.dmg;
    if (this.character === "blaze" && (w.dk === "fire" || w.dk === "explosive")) d *= 1.2;
    return d;
  }

  private rollCrit(bonus = 0) {
    const p = this.player;
    if (p.nextCrit) {
      p.nextCrit = false;
      return { crit: true, mul: 3 };
    }
    const chance = CHARACTERS[this.character].crit + this.stats.crit + bonus;
    return Math.random() < chance ? { crit: true, mul: 2 } : { crit: false, mul: 1 };
  }

  private muzzle() {
    const p = this.player;
    const m = weaponMeta(this.current, this.inv[this.current].tier);
    const c = Math.cos(p.aim);
    const s = Math.sin(p.aim);
    const lx = 1 + m.w - p.kick;
    let ly = m.my - m.h / 2 + 0.5;
    if (c < 0) ly = -ly;
    return { x: p.x + c * lx - s * ly, y: p.y + 1 + s * lx + c * ly };
  }

  private heroRateMul() {
    if (this.character === "goku") {
      const p = this.player;
      return (1 + p.spirit * 0.04) * (p.hp <= p.maxHp * 0.35 ? 1.15 : 1);
    }
    if (this.character === "vegeta" && this.player.surge > 0) return 1.25;
    return 1;
  }

  private fire() {
    if (this.fireCd > 0 || this.railCharge >= 0 || this.beam) return;
    const w = WEAPON_BY_ID[this.current];
    const s = this.inv[this.current];
    if (w.heat && s.overheated) return;
    if (w.ammo && s.ammo <= 0) {
      this.switchWeapon("pistol");
      return;
    }
    if (w.id === "rail") {
      this.railCharge = 0;
      this.sfx.play("railCharge");
      return;
    }
    const windUp = w.id === "vulcan" ? 2.8 - 1.8 * this.spin : 1;
    this.fireCd = (w.rate * windUp) / (this.stats.rate * this.heroRateMul() * (this.player.overdrive > 0 ? 1.8 : 1));
    if (w.ammo) s.ammo--;
    if (w.heat) {
      s.heat += w.heat;
      if (s.heat >= 1) {
        s.heat = 1;
        s.overheated = true;
        this.sfx.play("overheat");
        this.addText("OVERHEAT", this.player.x, this.player.y - 14, "#ff6b3d", 7);
      }
    }
    this.doFire(w);
    if (w.ammo && s.ammo <= 0) {
      this.addText("OUT OF AMMO", this.player.x, this.player.y - 14, "#ff4a5a", 6);
      this.switchWeapon("pistol");
    }
  }

  private spawnShot(o: {
    kind: ShotKind; angle: number; speed: number; dmg: number; dk: DamageKind;
    r?: number; life?: number; pierce?: number; bounces?: number; crit?: boolean; critMul?: number;
    knock?: number; color: string; x?: number; y?: number;
  }, twinOk = true) {
    const mz = o.x !== undefined && o.y !== undefined ? { x: o.x, y: o.y } : this.muzzle();
    const offs = twinOk && this.stats.twin > 0 ? (this.stats.twin === 1 ? [-2.5, 2.5] : [-4, 0, 4]) : [0];
    const px = -Math.sin(o.angle);
    const py = Math.cos(o.angle);
    const pierceBonus = ["bullet", "pellet", "plasma", "shard", "slug", "needle"].includes(o.kind) ? this.stats.pierce : 0;
    for (const off of offs) {
      const life = o.life ?? 1.2;
      const speed = o.speed * (this.character === "vegeta" ? 1.15 : 1);
      this.shots.push({
        kind: o.kind, x: mz.x + px * off, y: mz.y + py * off,
        vx: Math.cos(o.angle) * speed, vy: Math.sin(o.angle) * speed,
        r: o.r ?? 1.5, life, max: life, dmg: o.dmg * (offs.length > 1 ? 0.8 : 1), dk: o.dk,
        pierce: (o.pierce ?? 0) + pierceBonus, bounces: o.bounces ?? 0, hit: new Map(),
        crit: o.crit ?? false, critMul: o.critMul ?? 1, knock: o.knock ?? 40, color: o.color,
        spin: 0, dead: false,
      });
    }
  }

  private casing(color = "#ffd34d") {
    const p = this.player;
    const side = Math.cos(p.aim) < 0 ? 1 : -1;
    const a = p.aim + side * Math.PI / 2 + rand(-0.4, 0.4);
    const sp = rand(35, 60);
    this.particles.push({
      x: p.x, y: p.y, vx: Math.cos(a) * sp - Math.cos(p.aim) * 12, vy: Math.sin(a) * sp - Math.sin(p.aim) * 12,
      life: 0.55, max: 0.55, size: 2, color, drag: 5, casing: true,
    });
  }

  private doFire(w: WeaponDef) {
    const p = this.player;
    const a = p.aim;
    const tier = this.inv[w.id].tier;
    const dmg = this.weaponDamage(w);
    const { crit, mul } = this.rollCrit(w.id === "revolver" ? 0.2 : 0);
    const mz = this.muzzle();
    p.kick = w.recoil;
    this.shake = Math.max(this.shake, w.shake);
    if (w.id !== "katana") {
      this.effects.push({ t: "flash", x: mz.x, y: mz.y, life: 0.05, dur: 0.05, size: 2 + Math.min(4, w.recoil * 0.6), color: w.glow });
    }
    this.sfx.play(w.id as SfxName);
    const base = { dmg, crit, critMul: mul, dk: w.dk, color: w.glow };
    switch (w.id) {
      case "pistol":
        this.spawnShot({ ...base, kind: "bullet", angle: a, speed: w.speed, color: "#c9fbff" });
        this.casing("#4ff0ff");
        break;
      case "smg": {
        this.smgSide = -this.smgSide;
        const off = this.smgSide * 2.5;
        this.spawnShot({ ...base, kind: "bullet", angle: a + rand(-0.12, 0.12), speed: w.speed, color: "#fff2b0", x: mz.x - Math.sin(a) * off, y: mz.y + Math.cos(a) * off + (this.smgSide > 0 ? 3 : 0) }, true);
        this.casing();
        break;
      }
      case "shotgun":
        for (let i = 0; i < 5; i++) {
          this.spawnShot({ ...base, kind: "pellet", angle: a + (i - 2) * 0.11 + rand(-0.03, 0.03), speed: w.speed * rand(0.85, 1.1), life: 0.55, knock: 150, color: "#ffe0b8" });
        }
        this.casing("#ff4a4a");
        this.casing("#ff4a4a");
        break;
      case "plasma":
        this.spawnShot({ ...base, kind: "plasma", angle: a, speed: w.speed, r: 3.5, life: 1.4, pierce: 1, knock: 60, color: "#7dff6b" });
        break;
      case "cryo":
        this.spawnShot({ ...base, kind: "shard", angle: a + rand(-0.04, 0.04), speed: w.speed, r: 2, color: "#bfefff" });
        break;
      case "flame":
        this.spawnShot({ ...base, kind: "flame", angle: a + rand(-0.18, 0.18), speed: rand(100, 140), r: 3, life: 0.38, pierce: 99, knock: 6, color: "#ff7a2f" }, false);
        break;
      case "saw":
        this.spawnShot({ ...base, kind: "saw", angle: a, speed: w.speed, r: 4, life: 3, pierce: 99, bounces: 3 + tier, knock: 50, color: "#e0e6f0" });
        break;
      case "chain":
        this.chainLightning(dmg, crit, mul, tier);
        break;
      case "rocket":
        this.spawnShot({ ...base, kind: "rocket", angle: a, speed: w.speed, r: 2.5, life: 2, color: "#ff4a4a" });
        break;
      case "katana":
        this.slash(dmg, crit, mul, tier);
        break;
      case "blackhole":
        this.spawnShot({ ...base, kind: "orb", angle: a, speed: w.speed, r: 4, life: 0.85, color: "#a35cff" }, false);
        break;
      case "burst":
        for (let i = 0; i < 3; i++) {
          this.spawnShot({ ...base, kind: "bullet", angle: a, speed: w.speed, x: mz.x - Math.cos(a) * i * 8, y: mz.y - Math.sin(a) * i * 8 });
        }
        this.casing(w.color);
        break;
      case "revolver":
        this.spawnShot({ ...base, kind: "slug", angle: a, speed: w.speed, r: 2.5, knock: 190 });
        this.casing(w.color);
        break;
      case "grenade":
        this.spawnShot({ ...base, kind: "grenade", angle: a, speed: w.speed, r: 3, life: 1, bounces: 3, color: w.color });
        break;
      case "needler":
        this.spawnShot({ ...base, kind: "needle", angle: a + rand(-0.05, 0.05), speed: w.speed, knock: 8, color: w.color });
        break;
      case "swarm":
        for (let i = -1; i <= 1; i++) {
          this.spawnShot({ ...base, kind: "missile", angle: a + i * 0.5, speed: w.speed, r: 2, life: 2.2, color: w.color }, false);
        }
        break;
      case "prism":
        this.prismBeam(w, dmg, crit, mul, tier);
        break;
      case "vulcan":
        this.spawnShot({ ...base, kind: "bullet", angle: a + rand(-0.08, 0.08), speed: w.speed });
        this.casing(w.color);
        break;
      case "meteor":
        this.callMeteor(dmg, crit, mul);
        break;
      case "kiblast": {
        this.kiSide = -this.kiSide;
        const offset = this.kiSide * 2.5;
        this.spawnShot({
          ...base,
          kind: "kiblast",
          angle: a + (this.kiSide > 0 ? -0.025 : 0.025),
          speed: w.speed * (this.kiSide > 0 ? 1.08 : 0.94),
          r: 2.5,
          pierce: 1,
          knock: 35,
          color: "#ffe14a",
          x: mz.x - Math.sin(a) * offset,
          y: mz.y + Math.cos(a) * offset,
        });
        break;
      }
      case "barrage":
        for (let i = -1; i <= 1; i++) {
          this.spawnShot({ ...base, kind: "barrage", angle: a + i * 0.035, speed: w.speed, r: 1.8, knock: 25, color: "#ffe14a" });
        }
        break;
      default:
        break;
    }
  }

  /** Tests whether something of radius `r` at (x, y) is crossed by a beam from the muzzle. */
  private beamFrom(mz: { x: number; y: number }, angle: number, range: number, width: number) {
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    return (x: number, y: number, r: number) => {
      const along = (x - mz.x) * dx + (y - mz.y) * dy;
      return along >= -4 && along <= range + r && Math.abs((x - mz.x) * dy - (y - mz.y) * dx) < r + width;
    };
  }

  private prismBeam(w: WeaponDef, dmg: number, crit: boolean, mul: number, tier: number) {
    const { aim } = this.player;
    const mz = this.muzzle();
    const range = 170 + tier * 25;
    const dirX = Math.cos(aim);
    const dirY = Math.sin(aim);
    const hits = this.beamFrom(mz, aim, range, 2);
    for (const e of this.enemies) {
      if (e.dead || e.spawnT > 0 || !hits(e.x, e.y, e.r)) continue;
      this.damageEnemy(e, dmg, { dk: w.dk, crit, critMul: mul, knock: 5, dirX, dirY });
      if (Math.random() < 0.4) this.burst(e.x, e.y, w.color, 1, 40);
    }
    for (const c of this.crates) if (!c.dead && hits(c.x, c.y, c.r)) this.damageCrate(c, dmg);
    this.effects.push({ t: "beam", x1: mz.x, y1: mz.y, x2: mz.x + dirX * range, y2: mz.y + dirY * range, life: 0.07, dur: 0.07, color: w.color, size: tier });
  }

  /** Lands where the mouse points, on the enemy being aimed at, or a little way ahead. */
  private callMeteor(dmg: number, crit: boolean, mul: number) {
    const p = this.player;
    const target = this.mouse.down ? this.mouse : this.targetAhead(200, 0.6);
    const x = clamp(target?.x ?? p.x + Math.cos(p.aim) * 90, A.x + 4, AR - 4);
    const y = clamp(target?.y ?? p.y + Math.sin(p.aim) * 90, A.y + 4, AB - 4);
    this.meteors.push({ x, y, t: METEOR_FALL, dmg, crit, critMul: mul });
  }

  private updateMeteors(dt: number) {
    for (const m of this.meteors) {
      m.t -= dt;
      const height = (m.t / METEOR_FALL) * 230;
      this.addP(m.x + height * 0.35 + rand(-3, 3), m.y - height + rand(-3, 3), rand(5, 20), rand(-30, -10), 0.35, pick(["#ff5a36", "#ffd27a", "#8f3418"]), 2, 1);
      if (m.t <= 0) this.explosion(m.x, m.y, 40 + this.inv.meteor.tier * 4, m.dmg, { crit: m.crit, critMul: m.critMul });
    }
    this.meteors = this.meteors.filter((m) => m.t > 0);
  }

  private updateRail(dt: number) {
    if (this.railCharge < 0) return;
    this.railCharge += dt;
    const mz = this.muzzle();
    if (Math.random() < 0.8) {
      const a = rand(0, TAU);
      this.addP(mz.x + Math.cos(a) * 10, mz.y + Math.sin(a) * 10, -Math.cos(a) * 40, -Math.sin(a) * 40, 0.22, "#ffe14a", 1, 0);
    }
    if (this.railCharge >= 0.35) {
      this.railCharge = -1;
      this.fireRail();
    }
  }

  private fireRail() {
    const w = WEAPON_BY_ID.rail;
    const s = this.inv.rail;
    if (s.ammo <= 0) return;
    s.ammo--;
    this.fireCd = w.rate / (this.stats.rate * (this.player.overdrive > 0 ? 1.8 : 1));
    const p = this.player;
    const dmg = this.weaponDamage(w);
    const { crit, mul } = this.rollCrit();
    const mz = this.muzzle();
    const dx = Math.cos(p.aim);
    const dy = Math.sin(p.aim);
    const inLine = this.beamFrom(mz, p.aim, 600, 3);
    for (const e of this.enemies) {
      if (e.dead || e.spawnT > 0) continue;
      if (inLine(e.x, e.y, e.r)) this.damageEnemy(e, dmg, { dk: "rail", crit, critMul: mul, knock: 120, dirX: dx, dirY: dy });
    }
    for (const c of this.crates) if (inLine(c.x, c.y, c.r)) this.damageCrate(c, dmg);
    for (const b of this.eShots) if (inLine(b.x, b.y, 2)) b.dead = true;
    const x2 = mz.x + dx * 600;
    const y2 = mz.y + dy * 600;
    this.effects.push({ t: "beam", x1: mz.x, y1: mz.y, x2, y2, life: 0.3, dur: 0.3, color: "#ffe14a", size: 3 });
    this.effects.push({ t: "flash", x: mz.x, y: mz.y, life: 0.1, dur: 0.1, size: 9, color: w.glow });
    for (let i = 0; i < 30; i++) {
      const t = rand(0, 400);
      this.addP(mz.x + dx * t, mz.y + dy * t, rand(-20, 20), rand(-20, 20), 0.4, pick(["#ffe14a", "#ffffff"]), 1, 3);
    }
    p.kick = w.recoil;
    this.shake = Math.max(this.shake, w.shake);
    this.sfx.play("rail");
    if (s.ammo <= 0) this.switchWeapon("pistol");
  }

  /** Best enemy roughly in the direction being aimed: close to the line, then close to the hero. */
  private targetAhead(range: number, cone: number): Enemy | null {
    const p = this.player;
    let best: Enemy | null = null;
    let bestScore = Infinity;
    for (const e of this.enemies) {
      if (e.dead || e.spawnT > 0) continue;
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      const off = Math.abs(angDiff(Math.atan2(e.y - p.y, e.x - p.x), p.aim));
      if (d > range || off > cone || d + off * 60 >= bestScore) continue;
      bestScore = d + off * 60;
      best = e;
    }
    return best;
  }

  private chainLightning(dmg: number, crit: boolean, mul: number, tier: number) {
    const p = this.player;
    const mz = this.muzzle();
    const best = this.targetAhead(150, 0.7);
    const pts: [number, number][] = [[mz.x, mz.y]];
    if (!best) {
      pts.push([mz.x + Math.cos(p.aim) * 50, mz.y + Math.sin(p.aim) * 50]);
      this.effects.push({ t: "arc", pts, life: 0.1, dur: 0.1, color: "#8af7ff" });
      return;
    }
    const hit = new Set<number>();
    let cur: Enemy | null = best;
    const jumps = 3 + (tier >= 3 ? 1 : 0);
    for (let i = 0; i <= jumps && cur; i++) {
      const target: Enemy = cur;
      pts.push([target.x, target.y]);
      hit.add(target.id);
      const prev = pts[pts.length - 2];
      const d = Math.hypot(target.x - prev[0], target.y - prev[1]) || 1;
      this.damageEnemy(target, dmg * (1 - i * 0.12), { dk: "lightning", crit, critMul: mul, knock: 30, dirX: (target.x - prev[0]) / d, dirY: (target.y - prev[1]) / d });
      this.burst(target.x, target.y, "#8af7ff", 4, 40);
      let next: Enemy | null = null;
      let nd = 75;
      for (const e of this.enemies) {
        if (e.dead || hit.has(e.id) || e.spawnT > 0) continue;
        const dd = Math.hypot(e.x - target.x, e.y - target.y);
        if (dd < nd) {
          nd = dd;
          next = e;
        }
      }
      cur = next;
    }
    this.effects.push({ t: "arc", pts, life: 0.15, dur: 0.15, color: "#8af7ff" });
  }

  private slash(dmg: number, crit: boolean, mul: number, tier: number) {
    const p = this.player;
    const radius = 26 + tier * 3;
    const arc = 1.1;
    this.effects.push({ t: "slash", x: p.x, y: p.y, a: p.aim, r: radius, life: 0.15, dur: 0.15, color: "#ff4fd8" });
    for (const e of this.enemies) {
      if (e.dead || e.spawnT > 0) continue;
      const dx = e.x - p.x;
      const dy = e.y - p.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d - e.r > radius) continue;
      if (Math.abs(angDiff(Math.atan2(dy, dx), p.aim)) > arc) continue;
      this.damageEnemy(e, dmg, { dk: "melee", crit, critMul: mul, knock: 180, dirX: dx / d, dirY: dy / d });
    }
    for (const c of this.crates) {
      const d = Math.hypot(c.x - p.x, c.y - p.y);
      if (d - c.r <= radius && Math.abs(angDiff(Math.atan2(c.y - p.y, c.x - p.x), p.aim)) < arc) this.damageCrate(c, dmg);
    }
    let deflected = 0;
    for (const b of this.eShots) {
      const dx = b.x - p.x;
      const dy = b.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d > radius + 5 || Math.abs(angDiff(Math.atan2(dy, dx), p.aim)) > arc + 0.25) continue;
      b.dead = true;
      deflected++;
      this.reflectShot(b, p.aim, Math.max(3, dmg * 0.7));
      this.burst(b.x, b.y, "#ffe36b", 4, 40);
    }
    if (deflected) {
      this.sfx.play("block");
      this.addText("DEFLECT", p.x, p.y - 14, "#ffe36b", 6);
    }
  }

  /** Sends an enemy bullet back as one of ours. */
  private reflectShot(b: EShot, angle: number, dmg: number) {
    const speed = Math.hypot(b.vx, b.vy) * 1.6 + 60;
    this.shots.push({
      kind: "reflect", x: b.x, y: b.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, r: 2,
      life: 1.2, max: 1.2, dmg, dk: "melee", pierce: 0, bounces: 0, hit: new Map(),
      crit: false, critMul: 1, knock: 60, color: "#ffe36b", spin: 0, dead: false,
    });
  }

  /* ------------------------------ Shots ------------------------------ */

  private updateShots(dt: number) {
    for (const s of this.shots) {
      if (s.dead) continue;
      s.life -= dt;
      s.spin += dt * 25;
      if (s.kind === "flame") {
        s.vx *= 1 - Math.min(1, dt * 2.2);
        s.vy *= 1 - Math.min(1, dt * 2.2);
        s.r += dt * 9;
      } else if (s.kind === "rocket") {
        s.vx *= 1 + dt * 1.2;
        s.vy *= 1 + dt * 1.2;
        if (Math.random() < 0.9) this.addP(s.x, s.y, rand(-8, 8), rand(-8, 8), 0.5, pick(["#5a5f73", "#80869a", "#3a3f4f"]), 3, 2);
        if (Math.random() < 0.5) this.addP(s.x, s.y, rand(-15, 15), rand(-15, 15), 0.15, "#ffc16b", 2, 3);
      } else if (s.kind === "orb") {
        const a = rand(0, TAU);
        this.addP(s.x + Math.cos(a) * 9, s.y + Math.sin(a) * 9, -Math.cos(a) * 30, -Math.sin(a) * 30, 0.3, "#c79bff", 1, 0);
      } else if (s.kind === "plasma" && Math.random() < 0.5) {
        this.addP(s.x, s.y, rand(-6, 6), rand(-6, 6), 0.25, "#7dff6b", 1, 2);
      } else if (s.kind === "shard" && Math.random() < 0.4) {
        this.addP(s.x, s.y, 0, 0, 0.2, "#e3f8ff", 1, 0);
      } else if ((s.kind === "kiblast" || s.kind === "barrage") && Math.random() < 0.6) {
        this.addP(s.x, s.y, rand(-6, 6), rand(-6, 6), 0.2, s.color, 1, 2);
      } else if (s.kind === "grenade") {
        s.vx *= 1 - Math.min(1, dt * 1.4);
        s.vy *= 1 - Math.min(1, dt * 1.4);
        if (Math.random() < 0.35) this.addP(s.x, s.y, 0, -10, 0.3, "#9bd14b", 1, 0);
      } else if (s.kind === "missile") {
        this.steerMissile(s, dt);
      }
      s.x += s.vx * dt;
      s.y += s.vy * dt;

      const out = s.x < A.x || s.x > AR || s.y < A.y || s.y > AB;
      if (out) {
        if ((s.kind === "saw" || s.kind === "grenade") && s.bounces > 0) {
          if (s.x < A.x || s.x > AR) s.vx = -s.vx;
          if (s.y < A.y || s.y > AB) s.vy = -s.vy;
          s.x = clamp(s.x, A.x, AR);
          s.y = clamp(s.y, A.y, AB);
          s.bounces--;
          this.burst(s.x, s.y, "#ffffff", 5, 50);
          this.sfx.play("block");
        } else {
          s.x = clamp(s.x, A.x, AR);
          s.y = clamp(s.y, A.y, AB);
          this.endShot(s);
          continue;
        }
      }
      if (s.life <= 0) {
        this.endShot(s);
        continue;
      }

      for (const c of this.crates) {
        if (c.dead) continue;
        if (Math.hypot(c.x - s.x, c.y - s.y) < c.r + s.r) {
          if (EXPLOSIVE.has(s.kind)) {
            this.endShot(s);
            break;
          }
          if (s.hit.has(-c.id)) continue;
          s.hit.set(-c.id, this.elapsed);
          this.damageCrate(c, s.dmg);
          if (s.kind !== "saw" && s.kind !== "flame") {
            s.dead = true;
            break;
          }
        }
      }
      if (s.dead) continue;

      for (const e of this.enemies) {
        if (e.dead || e.spawnT > 0) continue;
        const rr = e.r + s.r;
        const dx = e.x - s.x;
        const dy = e.y - s.y;
        if (dx * dx + dy * dy > rr * rr) continue;
        const prev = s.hit.get(e.id);
        if (prev !== undefined && !(s.kind === "saw" && this.elapsed - prev > 0.35)) continue;
        if (EXPLOSIVE.has(s.kind)) {
          this.endShot(s);
          break;
        }
        const sp = Math.hypot(s.vx, s.vy) || 1;
        const res = this.damageEnemy(e, s.dmg, { dk: s.dk, crit: s.crit, critMul: s.critMul, knock: s.knock, dirX: s.vx / sp, dirY: s.vy / sp });
        s.hit.set(e.id, this.elapsed);
        if (res === "blocked") {
          if (s.kind !== "flame") s.dead = true;
          break;
        }
        if (s.kind === "shard") {
          e.slow = 1.6;
          e.chill += 0.22 + 0.06 * (this.inv.cryo.tier - 1);
          if (e.chill >= 1 && !e.dead) {
            e.chill = 0;
            e.freeze = e.kind === "boss" ? 0.4 : 1.3;
            this.addText("FROZEN", e.x, e.y - e.r - 8, "#bfefff", 6);
            this.burst(e.x, e.y, "#bfefff", 10, 40);
            this.sfx.play("freeze");
          }
        }
        if (s.kind === "flame") {
          e.burn = 2.5;
          e.burnDps = Math.max(e.burnDps, s.dmg * 3.5);
        }
        if (s.kind === "needle") {
          e.poison = 3;
          e.poisonDps = Math.min(s.dmg * 6, e.poisonDps + s.dmg * 0.6);
        }
        if (s.pierce > 0) s.pierce--;
        else {
          s.dead = true;
          break;
        }
      }
    }
    this.shots = this.shots.filter((s) => !s.dead);
  }

  private steerMissile(s: Shot, dt: number) {
    const target = this.nearestEnemy(s.x, s.y, 160);
    const heading = Math.atan2(s.vy, s.vx);
    // Fly straight for a moment first, so the three fan out before they turn.
    const turn = target && s.max - s.life > 0.14 ? clamp(angDiff(Math.atan2(target.y - s.y, target.x - s.x), heading), -7 * dt, 7 * dt) : 0;
    const speed = Math.min(230, Math.hypot(s.vx, s.vy) + 170 * dt);
    s.vx = Math.cos(heading + turn) * speed;
    s.vy = Math.sin(heading + turn) * speed;
    if (Math.random() < 0.7) this.addP(s.x, s.y, rand(-5, 5), rand(-5, 5), 0.35, pick(["#5a5f73", "#80869a", "#ff6fa8"]), 2, 2);
  }

  private endShot(s: Shot) {
    if (s.dead) return;
    s.dead = true;
    if (s.kind === "rocket") {
      const tier = this.inv.rocket.tier;
      this.explosion(s.x, s.y, 32 + tier * 3, s.dmg, { crit: s.crit, critMul: s.critMul });
    } else if (s.kind === "grenade") {
      this.explosion(s.x, s.y, 26 + this.inv.grenade.tier * 3, s.dmg, { crit: s.crit, critMul: s.critMul });
    } else if (s.kind === "missile") {
      this.explosion(s.x, s.y, 15 + this.inv.swarm.tier * 2, s.dmg, { crit: s.crit, critMul: s.critMul });
    } else if (s.kind === "orb") {
      this.holes.push({ x: s.x, y: s.y, life: 1.4, max: 1.4, dmg: s.dmg, tick: 0, crit: s.crit, critMul: s.critMul });
      this.sfx.play("blackhole");
    } else if (s.kind !== "flame") {
      this.burst(s.x, s.y, s.color, 3, 30);
    }
  }

  private updateEShots(dt: number) {
    const p = this.player;
    for (const b of this.eShots) {
      if (b.dead) continue;
      b.life -= dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.fork && b.life <= 1.2) {
        b.fork--;
        for (const spread of [-0.5, 0.5]) {
          const ang = Math.atan2(b.vy, b.vx) + spread;
          const speed = Math.hypot(b.vx, b.vy) * 0.85;
          this.eShots.push({ x: b.x, y: b.y, vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed, r: 2, life: 1.6, dmg: b.dmg, color: b.color, dead: false, fork: 0 });
        }
      }
      if (b.life <= 0 || b.x < A.x - 4 || b.x > AR + 4 || b.y < A.y - 4 || b.y > AB + 4) {
        b.dead = true;
        continue;
      }
      const rr = p.r + b.r;
      const gapSq = (p.x - b.x) ** 2 + (p.y - b.y) ** 2;
      if (p.barrier > 0 && gapSq < BARRIER_RADIUS ** 2) {
        b.dead = true;
        this.reflectShot(b, Math.atan2(b.y - p.y, b.x - p.x), 5 * this.stats.dmg);
        this.sfx.play("block");
        continue;
      }
      if (gapSq < rr * rr) {
        if (p.phase > 0) continue;
        b.dead = true;
        this.hurtPlayer(b.dmg);
      }
    }
    this.eShots = this.eShots.filter((b) => !b.dead);
  }

  private updateHoles(dt: number) {
    for (const h of this.holes) {
      h.life -= dt;
      h.tick -= dt;
      const tickNow = h.tick <= 0;
      if (tickNow) h.tick = 0.2;
      for (const e of this.enemies) {
        if (e.dead || e.spawnT > 0) continue;
        const dx = h.x - e.x;
        const dy = h.y - e.y;
        const d = Math.hypot(dx, dy) || 1;
        if (d > 85) continue;
        const resist = e.kind === "boss" ? 0.12 : e.kind === "brute" ? 0.5 : 1;
        const pull = (1 - d / 85) * 230 * resist + 20 * resist;
        if (d > 3) {
          e.x += (dx / d) * pull * dt;
          e.y += (dy / d) * pull * dt;
        }
        if (tickNow && d < 32) this.damageEnemy(e, h.dmg * 0.07, { dk: "void", silent: true });
      }
      for (const b of this.eShots) {
        const d = Math.hypot(h.x - b.x, h.y - b.y);
        if (d < 12) b.dead = true;
        else if (d < 70) {
          b.vx += ((h.x - b.x) / d) * 300 * dt;
          b.vy += ((h.y - b.y) / d) * 300 * dt;
        }
      }
      for (let i = 0; i < 3; i++) {
        const a = rand(0, TAU);
        const r = rand(20, 50);
        this.addP(h.x + Math.cos(a) * r, h.y + Math.sin(a) * r, -Math.cos(a) * r * 2.4 - Math.sin(a) * 40, -Math.sin(a) * r * 2.4 + Math.cos(a) * 40, 0.35, pick(["#a35cff", "#f0d9ff", "#4a1d9e"]), 1, 0);
      }
      if (h.life <= 0) {
        this.explosion(h.x, h.y, 52, h.dmg, { crit: h.crit, critMul: h.critMul, palette: "void" });
      }
    }
    this.holes = this.holes.filter((h) => h.life > 0);
  }

  private updateDrone(dt: number) {
    const d = this.drone;
    if (!d) return;
    d.t -= dt;
    if (d.t <= 0) {
      this.burst(d.x, d.y, "#7dfcff", 10, 40);
      this.drone = null;
      return;
    }
    const p = this.player;
    d.ang += dt * 2.2;
    const tx = p.x + Math.cos(d.ang) * 16;
    const ty = p.y - 6 + Math.sin(d.ang) * 9;
    d.x += (tx - d.x) * Math.min(1, dt * 8);
    d.y += (ty - d.y) * Math.min(1, dt * 8);
    d.cd -= dt;
    if (d.cd <= 0) {
      const t = this.nearestEnemy(d.x, d.y, 170);
      if (t) {
        const a = Math.atan2(t.y - d.y, t.x - d.x);
        this.spawnShot({ kind: "drone", angle: a, speed: 240, dmg: 1.6 * this.stats.dmg, dk: "plasma", color: "#7dfcff", x: d.x, y: d.y, knock: 20 }, false);
        this.sfx.play("drone");
        d.cd = 0.3;
      } else d.cd = 0.1;
    }
  }

  /* ------------------------------ Damage ------------------------------ */

  private damageEnemy(
    e: Enemy,
    amount: number,
    o: { dk: DamageKind; crit?: boolean; critMul?: number; knock?: number; dirX?: number; dirY?: number; silent?: boolean },
  ): "blocked" | "hit" | "killed" | "none" {
    if (e.dead) return "none";
    if (e.kind === "brute" && BLOCKABLE.has(o.dk) && o.dirX !== undefined && o.dirY !== undefined) {
      const fx = Math.cos(e.facing);
      const fy = Math.sin(e.facing);
      if (-o.dirX * fx + -o.dirY * fy > 0.3) {
        this.burst(e.x + fx * (e.r + 3), e.y + fy * (e.r + 3), "#6ff3ff", 3, 40);
        this.sfx.play("block");
        if (Math.random() < 0.15) this.addText("BLOCKED", e.x, e.y - e.r - 8, "#6ff3ff", 6);
        return "blocked";
      }
    }
    let final = amount * (o.crit ? o.critMul ?? 2 : 1) * (e.freeze > 0 ? 1.25 : 1);
    if (this.character === "goku") {
      const hp = this.player;
      final *= (1 + hp.spirit * 0.04) * (hp.hp <= hp.maxHp * 0.35 ? 1.2 : 1);
    }
    if (this.character === "vegeta") {
      if (e.elite || e.kind === "boss" || e.kind === "brute") final *= 1.25;
      if (this.player.surge > 0) final *= 1.15;
    }
    if (this.character === "razor" && e.hp < e.maxHp / 2) final *= 1.35;
    if (this.character === "glace" && !o.silent) e.slow = Math.max(e.slow, 0.9);
    if (e.shieldHp > 0) {
      const absorb = Math.min(e.shieldHp, final);
      e.shieldHp -= absorb;
      final -= absorb;
      if (absorb > 0 && Math.random() < 0.5) this.burst(e.x, e.y, "#4dff88", 2, 30);
    }
    e.hp -= final;
    e.flash = 0.07;
    if (o.knock && o.dirX !== undefined && o.dirY !== undefined) {
      const resist = e.kind === "boss" ? 0.08 : e.kind === "brute" ? 0.35 : e.elite ? 0.6 : 1;
      e.kx += o.dirX * o.knock * resist;
      e.ky += o.dirY * o.knock * resist;
    }
    if (o.silent) {
      e.dotAcc += final;
    } else if (final > 0) {
      if (o.crit) {
        this.addText(`CRIT ${Math.round(final)}`, e.x + rand(-3, 3), e.y - e.r - 6, "#ffe14a", 9);
        this.sfx.play("crit");
      } else {
        const n = final < 1 ? final.toFixed(1) : String(Math.round(final));
        this.addText(n, e.x + rand(-4, 4), e.y - e.r - 4, "#ffffff", 6);
        this.sfx.play("hit");
      }
    }
    if (e.hp <= 0) {
      this.killEnemy(e);
      return "killed";
    }
    return "hit";
  }

  private explosion(
    x: number, y: number, radius: number, dmg: number,
    o: { crit?: boolean; critMul?: number; playerDmg?: number; palette?: keyof typeof BLAST_COLORS; enemyDmg?: number } = {},
  ) {
    const enemyDmg = o.enemyDmg ?? dmg;
    for (const e of this.enemies) {
      if (e.dead || e.spawnT > 0) continue;
      const d = Math.hypot(e.x - x, e.y - y);
      if (d > radius + e.r) continue;
      const fall = 1 - 0.5 * Math.min(1, d / radius);
      const nd = d || 1;
      this.damageEnemy(e, enemyDmg * fall, { dk: "explosive", crit: o.crit, critMul: o.critMul, knock: 160, dirX: (e.x - x) / nd, dirY: (e.y - y) / nd });
    }
    for (const c of this.crates) if (!c.dead && Math.hypot(c.x - x, c.y - y) < radius + c.r) this.damageCrate(c, enemyDmg);
    if (o.playerDmg && Math.hypot(this.player.x - x, this.player.y - y) < radius + this.player.r) this.hurtPlayer(o.playerDmg);
    const cols = BLAST_COLORS[o.palette ?? "fire"];
    for (let i = 0; i < Math.min(40, radius * 0.9); i++) {
      const a = rand(0, TAU);
      const sp = rand(20, radius * 3.2);
      this.addP(x, y, Math.cos(a) * sp, Math.sin(a) * sp, rand(0.25, 0.6), pick(cols), pick([1, 2, 2, 3]), 3);
    }
    for (let i = 0; i < 10; i++) {
      const a = rand(0, TAU);
      this.addP(x + rand(-6, 6), y + rand(-6, 6), Math.cos(a) * 12, Math.sin(a) * 12 - 8, rand(0.6, 1.1), pick(["#3a3f4f", "#5a5f73"]), 3, 1.5);
    }
    this.effects.push({ t: "ring", x, y, r: 3, max: radius, life: 0.3, dur: 0.3, color: cols[0] });
    this.effects.push({ t: "flash", x, y, life: 0.08, dur: 0.08, size: radius * 0.4, color: "#ffffff" });
    this.decals.push({ x, y, r: radius * 0.55, life: 9, max: 9 });
    this.shake = Math.max(this.shake, Math.min(9, radius / 8));
    if (radius >= 45) {
      this.hitstop = Math.max(this.hitstop, 0.03);
      this.sfx.play("bigExplosion");
    } else this.sfx.play("explosion");
  }

  private damageCrate(c: Crate, dmg: number) {
    if (c.dead) return;
    c.hp -= dmg;
    c.flash = 0.08;
    this.burst(c.x, c.y, "#c9a060", 2, 30);
    if (c.hp > 0) return;
    c.dead = true;
    for (let i = 0; i < 16; i++) {
      const a = rand(0, TAU);
      const sp = rand(20, 80);
      this.addP(c.x, c.y, Math.cos(a) * sp, Math.sin(a) * sp, rand(0.4, 0.8), pick(["#8a5a2e", "#c9a060", "#5b6472"]), pick([1, 2]), 3);
    }
    this.addScore(50);
    this.sfx.play("block");
    if (Math.random() < 0.42) this.dropPickup("weapon", c.x, c.y, this.rollWeapon(this.level >= 4));
    else this.dropPickup(pick(["health", "ammo", "shield", "ammo"]), c.x, c.y);
  }

  private killEnemy(e: Enemy, scored = true) {
    if (e.dead) return;
    e.dead = true;
    this.kills++;
    if (scored) {
      const prevMult = this.comboMult();
      this.streak++;
      this.comboTimer = 2.6;
      this.maxCombo = Math.max(this.maxCombo, this.streak);
      const mult = this.comboMult();
      const pts = Math.round((e.points + (this.level - 1) * 10) * mult);
      this.addScore(pts);
      this.addText(`+${pts}`, e.x, e.y - e.r - 12, "#ffd34d", 6);
      if (mult > prevMult) {
        this.addText(`x${mult} COMBO!`, this.player.x, this.player.y - 20, "#ff4fd8", 9);
        this.sfx.play("pickup");
      }
    }
    if (e.kind === "rival" && e.rival) {
      const pts = Math.round(e.rival.points * this.comboMult());
      this.addScore(pts);
      this.addText(`RIVAL DOWN +${pts}`, e.x, e.y - e.r - 16, e.rival.color, 9);
      this.say(e, e.rival.defeat, e.rival.color, 2.4);
      this.dropPickup("health", e.x - 10, e.y);
      this.dropPickup("ammo", e.x + 10, e.y);
      this.sfx.play("rivalDown");
      this.cb.onHaptic(50);
    }
    if (this.character === "nova") this.player.abilityCd = Math.max(0, this.player.abilityCd - 0.5);
    if (this.character === "goku") this.player.spirit = Math.min(6, this.player.spirit + 1);
    if (this.stats.vamp > 0) this.player.hp = Math.min(this.player.maxHp, this.player.hp + this.stats.vamp);

    const colors: Record<EnemyKind, string> = {
      grunt: "#c2463c", runner: "#ff8a3d", sniper: "#8c96a8", brute: "#6f7d5a", splitter: "#4fd17a",
      mini: "#7dffa3", bomber: "#ff3355", mage: "#7a3cff", support: "#4dff88", boss: "#ff7a2f", rival: "#ff5a4a",
    };
    this.burst(e.x, e.y, colors[e.kind], e.kind === "boss" ? 40 : 12, e.kind === "boss" ? 120 : 70);
    this.burst(e.x, e.y, "#ffffff", 4, 50);
    this.decals.push({ x: e.x, y: e.y, r: e.r * 0.9, life: 6, max: 6 });
    this.shake = Math.max(this.shake, e.kind === "boss" ? 12 : e.elite ? 3 : 1.5);
    this.sfx.play("kill");

    if (e.kind === "splitter") {
      for (let i = 0; i < 2; i++) {
        const m = this.makeEnemy("mini", e.x + (i ? 5 : -5), e.y, false);
        m.spawnT = 0;
        m.kx = (i ? 1 : -1) * 90;
        this.queue.push(m);
      }
    }
    if (e.kind === "bomber") {
      this.explosion(e.x, e.y, 34, 12, { playerDmg: e.dmg, enemyDmg: 12 });
    }
    if (e.kind === "boss") {
      this.hitstop = 0.09;
      this.explosion(e.x, e.y, 60, 30, {});
      this.dropPickup("weapon", e.x, e.y, pick(WEAPONS.filter((w) => w.rarity === "legendary")).id);
      this.dropPickup("health", e.x - 8, e.y);
      this.dropPickup("shield", e.x + 8, e.y);
      this.dropPickup("ammo", e.x, e.y + 8);
      this.setBanner("BOSS DEFEATED", "LEGENDARY WEAPON DROPPED", "#ffb53d", 2.4);
      this.eShots = [];
      return;
    }
    if (e.elite) {
      this.dropPickup("weapon", e.x, e.y, this.rollWeapon(true));
      return;
    }
    const r = Math.random();
    if (r < 0.06) this.dropPickup("health", e.x, e.y);
    else if (r < 0.115) this.dropPickup("ammo", e.x, e.y);
    else if (r < 0.15) this.dropPickup("shield", e.x, e.y);
  }

  private comboMult() {
    const s = this.streak;
    return s >= 30 ? 8 : s >= 20 ? 5 : s >= 10 ? 3 : s >= 5 ? 2 : 1;
  }

  private addScore(n: number) {
    this.score += n;
  }

  /* ------------------------------ Pickups ------------------------------ */

  private rollWeapon(allowLegendary: boolean): WeaponId {
    const w = this.level;
    const table: [Rarity, number][] = [
      ["common", 40],
      ["rare", 30 + w * 1.5],
      ["epic", 12 + w * 2],
      ["legendary", allowLegendary ? 2 + w * 0.8 : 0],
    ];
    const total = table.reduce((s, t) => s + t[1], 0);
    let roll = Math.random() * total;
    let rarity: Rarity = "common";
    for (const [r, wgt] of table) {
      roll -= wgt;
      if (roll <= 0) {
        rarity = r;
        break;
      }
    }
    return pick(WEAPONS.filter((x) => x.rarity === rarity && x.id !== "pistol")).id;
  }

  private dropPickup(kind: Pickup["kind"], x: number, y: number, weapon?: WeaponId) {
    this.pickups.push({ kind, weapon, x, y, vx: rand(-35, 35), vy: rand(-35, 35), age: 0, life: kind === "weapon" ? 30 : 14, dead: false });
  }

  private updatePickups(dt: number) {
    const p = this.player;
    const magnet = 30 * this.stats.magnet;
    const vacuum = this.clearTimer >= 0;
    for (const k of this.pickups) {
      k.age += dt;
      k.life -= dt;
      if (k.life <= 0) {
        k.dead = true;
        continue;
      }
      k.x += k.vx * dt;
      k.y += k.vy * dt;
      k.vx *= 1 - Math.min(1, dt * 4);
      k.vy *= 1 - Math.min(1, dt * 4);
      k.x = clamp(k.x, A.x + 6, AR - 6);
      k.y = clamp(k.y, A.y + 6, AB - 6);
      const dx = p.x - k.x;
      const dy = p.y - k.y;
      const d = Math.hypot(dx, dy) || 1;
      if (vacuum || d < magnet) {
        const sp = vacuum ? 220 : 70;
        k.x += (dx / d) * sp * dt;
        k.y += (dy / d) * sp * dt;
      }
      if (d < p.r + 7) {
        k.dead = true;
        this.collect(k);
      }
    }
    this.pickups = this.pickups.filter((k) => !k.dead);
  }

  private collect(k: Pickup) {
    const p = this.player;
    this.addScore(25);
    if (k.kind === "health") {
      const healed = Math.min(30, p.maxHp - p.hp);
      p.hp += healed;
      this.addText(`+${Math.round(healed)} HP`, k.x, k.y - 8, "#4dff88", 7);
      this.burst(k.x, k.y, "#4dff88", 8, 40);
      this.sfx.play("pickup");
    } else if (k.kind === "shield") {
      const cap = Math.max(p.maxShield, 30);
      p.shield = Math.min(cap, p.shield + 30);
      this.addText("+SHIELD", k.x, k.y - 8, "#4fc3ff", 7);
      this.burst(k.x, k.y, "#4fc3ff", 8, 40);
      this.sfx.play("pickup");
    } else if (k.kind === "ammo") {
      for (const w of WEAPONS) {
        const s = this.inv[w.id];
        if (!s.owned || !w.ammo) continue;
        const max = this.maxAmmo(w.id);
        s.ammo = Math.min(max, s.ammo + Math.ceil(max * (w.id === this.current ? 0.6 : 0.25)));
      }
      this.addText("+AMMO", k.x, k.y - 8, "#ffd34d", 7);
      this.burst(k.x, k.y, "#ffd34d", 8, 40);
      this.sfx.play("pickup");
    } else if (k.weapon) {
      const w = WEAPON_BY_ID[k.weapon];
      const s = this.inv[k.weapon];
      recordFound(k.weapon);
      const color = RARITY[w.rarity].color;
      if (!s.owned) {
        s.owned = true;
        s.tier = 1;
        s.ammo = this.maxAmmo(w.id);
        this.addText(`NEW: ${w.name.toUpperCase()}`, k.x, k.y - 10, color, 8);
        this.current = w.id;
        this.railCharge = -1;
      } else if (s.tier < 3) {
        s.tier++;
        s.ammo = this.maxAmmo(w.id);
        this.addText(`${w.name.toUpperCase()} TIER ${s.tier}`, k.x, k.y - 10, color, 8);
      } else {
        s.ammo = this.maxAmmo(w.id);
        this.addScore(300);
        this.addText("MAX TIER +300", k.x, k.y - 10, color, 8);
      }
      this.burst(k.x, k.y, color, 16, 60);
      this.effects.push({ t: "ring", x: k.x, y: k.y, r: 3, max: 24, life: 0.3, dur: 0.3, color });
      this.sfx.play(w.rarity === "legendary" ? "legendary" : "weapon");
    }
  }

  /* ------------------------------ Enemies ------------------------------ */

  private makeEnemy(kind: EnemyKind, x: number, y: number, elite: boolean): Enemy {
    const b = ENEMY_BASE[kind];
    const w = this.level;
    const hpMul = kind === "boss" ? 1 + (w / 5 - 1) * 0.7 : 1 + (w - 1) * 0.14;
    const spdMul = 1 + Math.min(0.4, (w - 1) * 0.025);
    const dmgMul = 1 + (w - 1) * 0.04;
    const hp = b.hp * hpMul * (elite ? 2.6 : 1);
    return {
      id: this.nextId++, kind, x, y, r: b.r + (elite ? 1 : 0), hp, maxHp: hp,
      speed: b.speed * spdMul * rand(0.92, 1.08), dmg: Math.round(b.dmg * dmgMul * (elite ? 1.2 : 1)),
      points: b.points * (elite ? 3 : 1), elite, age: 0, spawnT: 0.45, flash: 0,
      atkCd: rand(1, 2.2), tele: 0, teleMax: 0, teleKind: "", aimA: 0, facing: Math.atan2(this.player.y - y, this.player.x - x),
      slow: 0, freeze: 0, chill: 0, burn: 0, burnDps: 0, poison: 0, poisonDps: 0, dotAcc: 0, dotT: 0.45, kx: 0, ky: 0,
      strafe: Math.random() < 0.5 ? -1 : 1, fuse: 0, dist: 999, phase: 1, summonCd: 4, beamA: 0, beamT: 0, beamDir: 1,
      spiralN: 0, spiralT: 0, spiralA: 0, pattern: 0, shieldHp: 0, contactCd: 0, tpCd: rand(2, 3.5), dashT: 0,
      links: [], dead: false, rival: null, rivalCd: 1.2, zone: null,
    };
  }

  private edgePoint() {
    let x = A.x + 10;
    let y = A.y + 10;
    for (let i = 0; i < 12; i++) {
      const side = Math.floor(Math.random() * 4);
      const ax = rand(A.x + 12, AR - 12);
      const ay = rand(A.y + 12, AB - 12);
      if (side === 0) { x = ax; y = A.y + 9; }
      else if (side === 1) { x = AR - 9; y = ay; }
      else if (side === 2) { x = ax; y = AB - 9; }
      else { x = A.x + 9; y = ay; }
      if (Math.hypot(x - this.player.x, y - this.player.y) > 110) break;
    }
    return { x, y };
  }

  private spawnEnemy(kind: EnemyKind, x?: number, y?: number) {
    const pt = x !== undefined && y !== undefined ? { x, y } : this.edgePoint();
    const canElite = !["mini", "runner", "boss"].includes(kind) && this.level >= 2;
    const elite = canElite && Math.random() < Math.min(0.22, 0.04 + this.level * 0.015);
    const e = this.makeEnemy(kind, pt.x, pt.y, elite);
    this.enemies.push(e);
    this.burst(pt.x, pt.y, kind === "boss" ? "#ff3355" : "#4ff0ff", 6, 30);
    return e;
  }

  private pickKind(): EnemyKind {
    const w = this.level;
    const supports = this.enemies.filter((e) => e.kind === "support").length;
    const table: [EnemyKind, number][] = [
      ["grunt", 10], ["runner", 7], ["splitter", w >= 2 ? 5 : 0], ["sniper", w >= 3 ? 4 : 0],
      ["bomber", w >= 3 ? 4 : 0], ["brute", w >= 4 ? 3.5 : 0], ["support", w >= 6 && supports < 2 ? 2.2 : 0],
      ["mage", w >= 7 ? 3 : 0],
    ];
    for (const entry of table) entry[1] *= this.stage.mix[entry[0]] ?? 1;
    const total = table.reduce((s, t) => s + t[1], 0);
    let roll = Math.random() * total;
    for (const [k, wgt] of table) {
      roll -= wgt;
      if (roll <= 0) return k;
    }
    return "grunt";
  }

  private updateSpawning(dt: number) {
    if (this.clearTimer >= 0) return;
    if (this.rivalPending > 0) {
      this.rivalPending -= dt;
      if (this.rivalPending <= 0) {
        this.rivalPending = -1;
        const rival = RIVAL_BY_STAGE[this.stage.id];
        if (rival) this.spawnRival(rival, this.bossWave);
      }
    }
    if (this.bossPending > 0) {
      this.bossPending -= dt;
      if (this.bossPending <= 0) {
        this.bossPending = 0;
        const b = this.spawnEnemy("boss", W / 2, A.y + 40);
        b.spawnT = 0.8;
        this.shake = 8;
        this.sfx.play("bigExplosion");
      }
    }
    if (this.spawned >= this.toSpawn) return;
    this.spawnTimer -= dt;
    const cap = Math.min(18, 5 + this.level);
    if (this.spawnTimer <= 0 && this.enemies.length < cap) {
      const kind = this.pickKind();
      if (kind === "runner") {
        const pt = this.edgePoint();
        const n = 3 + (this.level > 5 ? 1 : 0);
        for (let i = 0; i < n; i++) this.spawnEnemy("runner", clamp(pt.x + rand(-12, 12), A.x + 6, AR - 6), clamp(pt.y + rand(-12, 12), A.y + 6, AB - 6));
      } else this.spawnEnemy(kind);
      this.spawned++;
      this.spawnTimer = Math.max(0.3, 1.05 - this.level * 0.04) * rand(0.75, 1.25);
      if (this.spawned === Math.floor(this.toSpawn / 2) && Math.random() < 0.5) this.spawnCrate();
    }
  }

  private fireEShot(x: number, y: number, a: number, speed: number, dmg: number, color: string, r = 2) {
    this.eShots.push({ x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, r, life: 5, dmg, color, dead: false });
  }

  private updateEnemies(dt: number) {
    const p = this.player;
    for (const e of this.enemies) {
      if (e.dead) continue;
      e.age += dt;
      e.flash = Math.max(0, e.flash - dt);
      e.contactCd -= dt;
      if (e.spawnT > 0) {
        e.spawnT -= dt;
        continue;
      }
      if (e.burn > 0) {
        e.burn -= dt;
        this.damageEnemy(e, e.burnDps * dt, { dk: "fire", silent: true });
        if (Math.random() < 0.35) this.addP(e.x + rand(-e.r, e.r), e.y + rand(-e.r, e.r), 0, rand(-25, -10), 0.35, pick(["#ff7a2f", "#ffd34d"]), 1, 1);
        if (e.burn <= 0) e.burnDps = 0;
        if (e.dead) continue;
      }
      if (e.poison > 0) {
        e.poison -= dt;
        this.damageEnemy(e, e.poisonDps * dt, { dk: "toxin", silent: true });
        if (Math.random() < 0.25) this.addP(e.x + rand(-e.r, e.r), e.y + rand(-e.r, e.r), 0, rand(-18, -6), 0.4, "#3dffb0", 1, 1);
        if (e.poison <= 0) e.poisonDps = 0;
        if (e.dead) continue;
      }
      e.dotT -= dt;
      if (e.dotT <= 0) {
        e.dotT = 0.45;
        if (e.dotAcc >= 0.5) this.addText(String(Math.round(e.dotAcc)), e.x + rand(-4, 4), e.y - e.r - 4, "#ff9a4d", 6);
        e.dotAcc = 0;
      }
      e.slow -= dt;
      e.x += e.kx * dt;
      e.y += e.ky * dt;
      e.kx -= e.kx * Math.min(1, dt * 7);
      e.ky -= e.ky * Math.min(1, dt * 7);
      if (e.freeze > 0) {
        e.freeze -= dt;
        this.clampEnemy(e);
        continue;
      }

      const sm = e.slow > 0 ? 0.5 : 1;
      const dx = p.x - e.x;
      const dy = p.y - e.y;
      const d = Math.hypot(dx, dy) || 1;
      e.dist = d;
      const nx = dx / d;
      const ny = dy / d;
      let mx = 0;
      let my = 0;
      let spd = e.speed * sm;

      switch (e.kind) {
        case "grunt":
        case "splitter":
        case "runner":
        case "mini":
          // Flash white, then lunge. Touching these only hurts during the lunge, so there is always a warning.
          if (e.dashT > 0) {
            e.dashT -= dt;
            mx = nx * 2.6; my = ny * 2.6;
            if (e.dashT <= 0) e.contactCd = Math.max(e.contactCd, 0.4);
          } else if (e.tele > 0) {
            e.tele -= dt;
            mx = nx * 0.25; my = ny * 0.25;
            if (e.tele <= 0) e.dashT = 0.2;
          } else {
            const wob = e.kind === "runner" || e.kind === "mini" ? Math.sin(e.age * 6 + e.id) * 0.5 : 0;
            mx = nx * Math.cos(wob) - ny * Math.sin(wob);
            my = nx * Math.sin(wob) + ny * Math.cos(wob);
            if (d < p.r + e.r + 9 && e.contactCd <= 0) e.tele = e.teleMax = 0.24;
          }
          break;
        case "sniper":
          if (e.tele > 0) {
            e.tele -= dt;
            if (e.tele > 0.18) e.aimA = Math.atan2(dy, dx);
            if (e.tele <= 0) {
              this.fireEShot(e.x, e.y, e.aimA, 220, e.dmg, "#ff3355", 2);
              this.sfx.play("enemyShot");
              e.atkCd = Math.max(1, rand(1.7, 2.5) - this.level * 0.03);
            }
          } else {
            if (d < 110) { mx = -nx; my = -ny; }
            else if (d > 170) { mx = nx; my = ny; }
            else { mx = -ny * e.strafe * 0.7; my = nx * e.strafe * 0.7; }
            e.atkCd -= dt;
            if (e.atkCd <= 0 && d < 280) {
              e.tele = 0.8; e.teleMax = 0.8; e.aimA = Math.atan2(dy, dx);
              this.sfx.play("laser");
            }
          }
          break;
        case "brute": {
          const target = Math.atan2(dy, dx);
          const diff = angDiff(target, e.facing);
          const turn = (e.dashT > 0 ? 0.3 : 1.4) * dt;
          e.facing += clamp(diff, -turn, turn);
          if (e.dashT > 0) {
            e.dashT -= dt;
            mx = Math.cos(e.facing) * 3.4; my = Math.sin(e.facing) * 3.4;
            if (Math.random() < 0.5) this.addP(e.x, e.y + e.r, rand(-10, 10), rand(-10, 0), 0.3, "#6f7d5a", 2, 2);
          } else if (e.tele > 0) {
            e.tele -= dt;
            if (e.tele <= 0) e.dashT = 0.45;
          } else {
            mx = Math.cos(e.facing); my = Math.sin(e.facing);
            e.atkCd -= dt;
            if (e.atkCd <= 0 && d < 120) {
              e.tele = 0.55; e.teleMax = 0.55; e.atkCd = rand(3, 4.5);
            }
          }
          break;
        }
        case "bomber":
          if (e.fuse > 0) {
            e.fuse -= dt;
            mx = nx * 0.3; my = ny * 0.3;
            if (e.fuse <= 0) {
              this.killEnemy(e, false);
              continue;
            }
          } else {
            mx = nx; my = ny;
            if (d < p.r + e.r + 9) {
              e.fuse = 0.45;
              this.sfx.play("fuse");
            }
          }
          break;
        case "mage":
          e.tpCd -= dt;
          e.atkCd -= dt;
          if (e.tele > 0) {
            e.tele -= dt;
            if (e.tele <= 0) {
              if (e.teleKind === "tp") this.teleport(e);
              else {
                const a = Math.atan2(dy, dx);
                for (let i = 0; i < 5; i++) this.fireEShot(e.x, e.y, a + (i - 2) * 0.22, 80 + this.level, e.dmg, "#ff5cf0", 2.5);
                this.sfx.play("enemyShot");
              }
            }
          } else {
            if (d < 90) { mx = -nx; my = -ny; }
            else if (d > 150) { mx = nx; my = ny; }
            else { mx = -ny * e.strafe; my = nx * e.strafe; }
            if (e.tpCd <= 0) {
              e.tele = 0.35; e.teleMax = 0.35; e.teleKind = "tp"; e.tpCd = rand(3, 4.2);
            } else if (e.atkCd <= 0 && d < 230) {
              e.tele = 0.45; e.teleMax = 0.45; e.teleKind = "shot"; e.atkCd = rand(2, 2.8);
            }
          }
          break;
        case "support": {
          const allies = this.enemies
            .filter((o) => o !== e && !o.dead && o.kind !== "support" && o.spawnT <= 0)
            .map((o) => ({ o, d: Math.hypot(o.x - e.x, o.y - e.y) }))
            .sort((a, b) => a.d - b.d);
          e.links = allies.filter((a) => a.d < 95).slice(0, 2).map((a) => a.o);
          for (const ally of e.links) {
            const rate = e.elite ? 7 : 5;
            if (ally.hp < ally.maxHp) ally.hp = Math.min(ally.maxHp, ally.hp + rate * dt);
            else ally.shieldHp = Math.min(ally.maxHp * 0.3 + 2, ally.shieldHp + 3 * dt);
            if (Math.random() < 0.15) this.addP(ally.x + rand(-4, 4), ally.y + rand(-4, 4), 0, -18, 0.4, "#4dff88", 1, 0);
          }
          const near = allies[0];
          if (near && near.d > 40) {
            mx += (near.o.x - e.x) / near.d;
            my += (near.o.y - e.y) / near.d;
          }
          if (d < 95) { mx -= nx * 1.3; my -= ny * 1.3; }
          if (!near && d > 140) { mx = nx; my = ny; }
          const ml = Math.hypot(mx, my);
          if (ml > 1) { mx /= ml; my /= ml; }
          break;
        }
        case "boss":
          this.updateBoss(e, dt, d, nx, ny);
          mx = (e as Enemy & { _mx?: number })._mx ?? 0;
          my = (e as Enemy & { _my?: number })._my ?? 0;
          spd = e.speed * sm;
          break;
        case "rival":
          this.updateRival(e, dt, d, nx, ny);
          mx = (e as Enemy & { _mx?: number })._mx ?? 0;
          my = (e as Enemy & { _my?: number })._my ?? 0;
          spd = e.speed * sm;
          break;
      }

      e.x += mx * spd * dt;
      e.y += my * spd * dt;
      this.clampEnemy(e);

      const canTouch = e.kind !== "sniper" && e.kind !== "bomber" && e.kind !== "rival" && (!MELEE.has(e.kind) || e.dashT > 0);
      if (canTouch && d < p.r + e.r + 1 && e.contactCd <= 0 && p.phase <= 0) {
        this.hurtPlayer(e.dmg);
        e.contactCd = 0.85;
        e.x -= nx * 4;
        e.y -= ny * 4;
      }
    }

    // separation
    const list = this.enemies;
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (a.dead) continue;
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        if (b.dead) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const min = (a.r + b.r) * 0.8;
        const dsq = dx * dx + dy * dy;
        if (dsq > 0 && dsq < min * min) {
          const d = Math.sqrt(dsq);
          const push = (min - d) * 0.25;
          const ux = dx / d;
          const uy = dy / d;
          const wa = a.kind === "boss" ? 0.1 : 1;
          const wb = b.kind === "boss" ? 0.1 : 1;
          a.x -= ux * push * wa;
          a.y -= uy * push * wa;
          b.x += ux * push * wb;
          b.y += uy * push * wb;
        }
      }
      for (const c of this.crates) {
        const dx = a.x - c.x;
        const dy = a.y - c.y;
        const d = Math.hypot(dx, dy) || 1;
        if (d < c.r + a.r) {
          a.x = c.x + (dx / d) * (c.r + a.r);
          a.y = c.y + (dy / d) * (c.r + a.r);
        }
      }
    }
  }

  private clampEnemy(e: Enemy) {
    e.x = clamp(e.x, A.x + e.r, AR - e.r);
    e.y = clamp(e.y, A.y + e.r, AB - e.r);
  }

  private teleport(e: Enemy) {
    const ox = e.x;
    const oy = e.y;
    for (let i = 0; i < 12; i++) {
      const x = rand(A.x + 20, AR - 20);
      const y = rand(A.y + 20, AB - 20);
      if (Math.hypot(x - this.player.x, y - this.player.y) > 80) {
        e.x = x;
        e.y = y;
        break;
      }
    }
    for (let i = 0; i <= 14; i++) {
      const t = i / 14;
      this.addP(ox + (e.x - ox) * t + rand(-3, 3), oy + (e.y - oy) * t + rand(-3, 3), 0, 0, rand(0.3, 0.6), pick(["#ff4fd8", "#4ff0ff", "#7a3cff"]), 2, 0);
    }
    this.sfx.play("teleport");
  }

  private updateBoss(e: Enemy, dt: number, d: number, nx: number, ny: number) {
    const ext = e as Enemy & { _mx?: number; _my?: number };
    ext._mx = 0;
    ext._my = 0;
    const p = this.player;
    if (e.phase === 1 && e.hp / e.maxHp <= 0.5) {
      e.phase = 2;
      e.speed *= 1.25;
      e.atkCd = 1;
      e.tele = 0;
      e.beamT = 0;
      this.setBanner("PHASE 2", "THE CORE IS UNSTABLE", "#ff3355", 1.8);
      this.sfx.play("alarm");
      this.shake = 7;
      this.effects.push({ t: "ring", x: e.x, y: e.y, r: 5, max: 70, life: 0.5, dur: 0.5, color: "#ff3355" });
      this.eShots = [];
    }
    if (e.phase === 2 && Math.random() < 0.3) this.addP(e.x + rand(-12, 12), e.y + rand(-10, 10), 0, -20, 0.4, pick(["#ff3355", "#ff7a2f"]), 2, 1);

    if (e.spiralN > 0) {
      e.spiralT -= dt;
      if (e.spiralT <= 0) {
        for (let i = 0; i < 8; i++) this.fireEShot(e.x, e.y, e.spiralA + (i / 8) * TAU, 75, 11, "#ff9a4d", 2.5);
        e.spiralA += 0.26;
        e.spiralN--;
        e.spiralT = 0.13;
        this.sfx.play("enemyShot");
      }
    }

    if (e.beamT > 0) {
      e.beamT -= dt;
      e.beamA += e.beamDir * dt * 1.2;
      const bx = Math.cos(e.beamA);
      const by = Math.sin(e.beamA);
      const t = (p.x - e.x) * bx + (p.y - e.y) * by;
      const perp = Math.abs((p.x - e.x) * by - (p.y - e.y) * bx);
      if (t > 0 && perp < 6) this.hurtPlayer(16);
      if (Math.random() < 0.6) this.addP(e.x + bx * 14, e.y + by * 14, bx * 60 + rand(-20, 20), by * 60 + rand(-20, 20), 0.3, "#ff6b8a", 2, 2);
      return;
    }
    if (e.tele > 0) {
      e.tele -= dt;
      if (e.tele <= 0) this.bossAttack(e);
      return;
    }
    if (d < 95) { ext._mx = -nx; ext._my = -ny; }
    else if (d > 140) { ext._mx = nx; ext._my = ny; }
    else { ext._mx = -ny * e.strafe * 0.6; ext._my = nx * e.strafe * 0.6; }
    e.atkCd -= dt;
    if (e.atkCd <= 0) {
      const list = this.stage.attacks[e.phase === 1 ? 0 : 1];
      e.teleKind = list[e.pattern % list.length];
      e.pattern++;
      e.tele = e.teleKind === "beam" ? 0.9 : 0.55;
      e.teleMax = e.tele;
      if (e.teleKind === "beam") {
        e.beamDir = Math.random() < 0.5 ? -1 : 1;
        e.beamA = Math.atan2(p.y - e.y, p.x - e.x) - e.beamDir * 0.85;
        this.sfx.play("laser");
      }
    }
  }

  private bossAttack(e: Enemy) {
    const p = this.player;
    const a = Math.atan2(p.y - e.y, p.x - e.x);
    const sp = 70 + this.level;
    switch (e.teleKind) {
      case "ring": {
        const n = e.phase === 2 ? 20 : 14;
        const off = rand(0, TAU);
        for (let i = 0; i < n; i++) this.fireEShot(e.x, e.y, off + (i / n) * TAU, sp, 12, "#ff3355", 2.5);
        this.shake = Math.max(this.shake, 2);
        this.sfx.play("enemyShot");
        break;
      }
      case "burst":
        for (let i = 0; i < 5; i++) this.fireEShot(e.x, e.y, a + (i - 2) * 0.12, 125, 12, "#ffd34d", 2);
        this.sfx.play("enemyShot");
        break;
      case "spiral":
        e.spiralN = e.phase === 2 ? 10 : 7;
        e.spiralT = 0;
        e.spiralA = a;
        break;
      case "summon":
        for (let i = 0; i < 3; i++) {
          const ang = (i / 3) * TAU + rand(-0.3, 0.3);
          this.queue.push(Object.assign(this.makeEnemy(i === 1 ? "bomber" : "runner", clamp(e.x + Math.cos(ang) * 22, A.x + 8, AR - 8), clamp(e.y + Math.sin(ang) * 22, A.y + 8, AB - 8), false), { points: 30 }));
        }
        this.burst(e.x, e.y, "#ff3355", 16, 60);
        this.sfx.play("teleport");
        break;
      case "beam":
        e.beamT = 1.4;
        this.shake = Math.max(this.shake, 3);
        this.sfx.play("rail");
        break;
    }
    e.atkCd = e.teleKind === "beam" ? 2 : e.phase === 1 ? 1.7 : 1.2;
  }

  /* ------------------------------ Waves & upgrades ------------------------------ */

  private updateWave(dt: number) {
    if (this.status !== "playing") return;
    if (this.clearTimer >= 0) {
      this.clearTimer -= dt;
      if (this.clearTimer >= 0) return;
      if (this.stage.waves && this.wave >= this.stage.waves) this.finish(true);
      else this.openUpgrades();
      return;
    }
    if (this.spawned >= this.toSpawn && this.bossPending <= 0 && this.enemies.length === 0 && this.queue.length === 0) {
      const bonus = this.level * 300;
      this.addScore(bonus);
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + 10);
      this.setBanner("WAVE CLEAR", `BONUS +${bonus} // +10 HP`, "#4dff88", 1.6);
      this.clearTimer = 1.5;
      this.eShots = [];
      this.sfx.play("waveClear");
      this.emit();
    }
  }

  private openUpgrades() {
    const pool = UPGRADES.filter((u) => this.levels[u.id] < u.max);
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    this.choices = pool.slice(0, 3).map((u) => ({ ...u, level: this.levels[u.id] }));
    if (!this.choices.length) {
      this.wave++;
      this.setupWave();
      return;
    }
    this.clearInputs();
    this.status = "upgrade";
    this.screenAt = performance.now();
    this.banner = null;
    this.emit();
  }

  private applyUpgrade(id: UpgradeId) {
    const p = this.player;
    const s = this.stats;
    this.levels[id]++;
    switch (id) {
      case "firerate": s.rate *= 1.2; break;
      case "vamp": s.vamp += 2; break;
      case "pierce": s.pierce += 1; break;
      case "recharge": s.cd *= 0.8; p.abilityCd = Math.min(p.abilityCd, p.abilityMax * 0.8); break;
      case "shield": p.maxShield += 25; p.shield = p.maxShield; break;
      case "twin": s.twin += 1; break;
      case "damage": s.dmg *= 1.15; break;
      case "speed": s.speed *= 1.1; p.speed = p.baseSpeed * s.speed; break;
      case "vital": p.maxHp += 25; p.hp = Math.min(p.maxHp, p.hp + 25); break;
      case "crit": s.crit += 0.07; break;
      case "ammo":
        s.ammo *= 1.3;
        for (const w of WEAPONS) if (this.inv[w.id].owned && w.ammo) this.inv[w.id].ammo = this.maxAmmo(w.id);
        break;
      case "magnet": s.magnet *= 1.5; break;
    }
  }

  /* ------------------------------ FX helpers ------------------------------ */

  private nearestEnemy(x: number, y: number, range: number) {
    let best: Enemy | null = null;
    let bd = range * range;
    for (const e of this.enemies) {
      if (e.dead || e.spawnT > 0) continue;
      const d = (e.x - x) ** 2 + (e.y - y) ** 2;
      if (d < bd) {
        bd = d;
        best = e;
      }
    }
    return best;
  }

  private addP(x: number, y: number, vx: number, vy: number, life: number, color: string, size: number, drag: number) {
    if (this.particles.length > (this.lowFx ? 160 : 900) || (this.lowFx && Math.random() < 0.45)) return;
    this.particles.push({ x, y, vx, vy, life, max: life, size, color, drag });
  }

  private burst(x: number, y: number, color: string, n: number, speed: number) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU);
      const sp = rand(speed * 0.25, speed);
      this.addP(x, y, Math.cos(a) * sp, Math.sin(a) * sp, rand(0.2, 0.6), color, Math.random() < 0.5 ? 1 : 2, 3);
    }
  }

  private addText(text: string, x: number, y: number, color: string, size: number) {
    if (this.texts.length > 70) this.texts.shift();
    this.texts.push({ text, x, y, color, life: 0.9, max: 0.9, size });
  }

  private updateFx(dt: number) {
    for (const p of this.particles) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const k = Math.max(0, 1 - p.drag * dt);
      p.vx *= k;
      p.vy *= k;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    for (const t of this.texts) {
      t.life -= dt;
      t.y -= 14 * dt;
    }
    this.texts = this.texts.filter((t) => t.life > 0);
    for (const f of this.effects) f.life -= dt;
    this.effects = this.effects.filter((f) => f.life > 0);
    for (const g of this.ghosts) g.life -= dt;
    this.ghosts = this.ghosts.filter((g) => g.life > 0);
    for (const d of this.decals) d.life -= dt;
    this.decals = this.decals.filter((d) => d.life > 0);
    for (const c of this.crates) c.flash = Math.max(0, c.flash - dt);
  }

  private emit() {
    const p = this.player;
    const weapon = WEAPON_BY_ID[this.current];
    const slot = this.inv[this.current];
    const left = weapon.ammo ? slot.ammo / this.maxAmmo(weapon.id) : 1 - slot.heat;
    const boss = this.enemies.find((e) => e.kind === "boss" && !e.dead);
    const hostiles = this.enemies.length + Math.max(0, this.toSpawn - this.spawned) + (this.bossPending > 0 ? 1 : 0);
    this.cb.onSnapshot({
      status: this.status,
      stage: this.stage.id,
      wave: this.wave,
      hostiles,
      waveDone: clamp(1 - hostiles / Math.max(1, this.toSpawn), 0, 1),
      score: this.score,
      best: Math.max(getSave().best[this.stage.id] ?? 0, this.score),
      newBest: this.newBest,
      kills: this.kills,
      maxCombo: this.maxCombo,
      combo: this.comboMult(),
      boss: boss ? { name: this.bossName, left: Math.max(0, boss.hp / boss.maxHp), phase: boss.phase } : null,
      character: this.character,
      hp: Math.ceil(p.hp),
      maxHp: p.maxHp,
      shield: Math.ceil(p.shield),
      maxShield: Math.max(p.maxShield, Math.ceil(p.shield)),
      abilityPct: p.abilityMax > 0 ? 1 - p.abilityCd / p.abilityMax : 1,
      abilityActive: p.overdrive > 0 || p.phase > 0 || p.barrier > 0 || p.nextCrit || this.drone !== null || this.beam !== null,
      soundOn: this.sfx.enabled,
      choices: this.choices,
      weapon: weapon.id,
      weaponTier: slot.tier,
      weaponLeft: left,
      weaponLow: slot.overheated || (weapon.ammo > 0 && left < 0.25),
      carried: WEAPONS.filter((w) => this.inv[w.id].owned).map((w) => ({ id: w.id, tier: this.inv[w.id].tier, empty: !this.usable(w.id) })),
      rival: (() => {
        const rivalEnemy = this.enemies.find((e) => e.kind === "rival" && !e.dead && e.rival);
        return rivalEnemy?.rival
          ? { name: rivalEnemy.rival.name, left: Math.max(0, rivalEnemy.hp / rivalEnemy.maxHp), phase: rivalEnemy.phase, color: rivalEnemy.rival.color }
          : null;
      })(),
      fps: Math.round(this.fps),
    });
  }

  /* ------------------------------ Rendering ------------------------------ */

  private render() {
    const { ctx, view } = this;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    this.drawBackdrop();
    ctx.translate(view.ox, view.oy);
    this.drawFloor();

    const sx = this.shake > 0 ? Math.round(rand(-this.shake, this.shake)) : 0;
    const sy = this.shake > 0 ? Math.round(rand(-this.shake, this.shake)) : 0;
    ctx.save();
    ctx.beginPath();
    ctx.rect(A.x, A.y, A.w, A.h);
    ctx.clip();
    ctx.translate(sx, sy);

    this.drawDecals();
    this.drawCrates();
    this.drawPickups();
    this.drawHoles();
    this.drawTelegraphs();
    this.drawRivalTelegraphs();
    this.drawGhosts();
    this.drawEnemies();
    this.drawShots();
    if (this.status === "menu") this.drawPatrol();
    else if (this.status !== "gameover") this.drawPlayer();
    this.drawBeam();
    this.drawDrone();
    this.drawMeteors();
    this.drawEffects();
    this.drawParticles();
    this.drawTexts();
    this.drawRivalFx();
    this.drawBubbles();
    ctx.restore();

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (!this.lowFx) ctx.drawImage(this.vignette, 0, 0);
    if (this.hurtFlash > 0) {
      ctx.fillStyle = "#ff2040";
      ctx.globalAlpha = this.hurtFlash * 1.6;
      ctx.fillRect(0, 0, view.w, 4);
      ctx.fillRect(0, view.h - 4, view.w, 4);
      ctx.fillRect(0, 0, 4, view.h);
      ctx.fillRect(view.w - 4, 0, 4, view.h);
      ctx.globalAlpha = this.hurtFlash * 0.25;
      ctx.fillRect(0, 0, view.w, view.h);
      ctx.globalAlpha = 1;
    }
    if (this.banner && this.status === "playing") {
      ctx.translate(view.ox, view.oy);
      this.drawBanner();
    }

    this.screen.imageSmoothingEnabled = false;
    this.screen.drawImage(this.world, 0, 0, view.w * view.scale, view.h * view.scale);
  }

  private drawBackdrop() {
    const { ctx, view, player: p } = this;
    const drift = this.status === "menu" ? Math.sin(this.time * 0.25) * 14 : (p.x - W / 2) * 0.07;
    const x = -32 - drift + Math.sin(this.time * 0.2) * 3;
    ctx.drawImage(this.deepLayer, Math.round(x), Math.round(-32 - (p.y - H / 2) * 0.07));
    if (this.lowFx) return;
    ctx.fillStyle = this.stage.theme.glow[0];
    for (const m of this.motes) {
      const mx = (((m.x - (p.x - W / 2) * m.s + this.time * m.v) % view.w) + view.w) % view.w;
      const my = (((m.y - (p.y - H / 2) * m.s - this.time * m.v * 0.4) % view.h) + view.h) % view.h;
      ctx.globalAlpha = 0.12 + m.s * 0.6;
      ctx.fillRect(Math.round(mx), Math.round(my), 1, 1);
    }
    ctx.globalAlpha = 1;
  }

  private drawFloor() {
    const { ctx } = this;
    ctx.drawImage(this.floorLayer, A.x - FRAME, A.y - FRAME);
    for (const l of this.lamps) {
      const pulse = 0.55 + 0.45 * Math.sin(this.time * 2.2 + l.ph);
      ctx.fillStyle = l.color;
      if (!this.lowFx) {
        ctx.globalAlpha = 0.18 * pulse;
        ctx.fillRect(l.x - 5, l.y - 3, 11, 7);
        ctx.globalAlpha = 0.35 * pulse;
        ctx.fillRect(l.x - 3, l.y - 2, 7, 5);
        ctx.globalAlpha = 1;
      }
      ctx.fillRect(l.x - 1, l.y, 3, 1);
    }
  }

  /** Behind the menus: enemies on patrol, purely for show. */
  private drawPatrol() {
    const kinds: EnemyKind[] = ["runner", "sniper", "splitter", "mage", "bomber", "brute", "support", "grunt"];
    kinds.forEach((kind, i) => {
      const t = this.time * (0.14 + i * 0.015) + i * 1.9;
      const x = W / 2 + Math.cos(t) * (100 + (i % 4) * 38);
      const y = A.y + A.h / 2 + Math.sin(t * 1.3 + i) * (48 + (i % 3) * 18);
      this.sprite(enemySprite(kind, false, false), x, y, Math.sin(t) > 0, 0.75);
    });
  }

  private drawMeteors() {
    const ctx = this.ctx;
    for (const m of this.meteors) {
      const falling = m.t / METEOR_FALL;
      ctx.globalAlpha = 0.5 + 0.5 * Math.sin(this.time * 30);
      this.pixelCircle(m.x, m.y, 40 * (0.45 + falling * 0.55), "#ff5a36", 1);
      ctx.globalAlpha = 1;
      const x = Math.round(m.x + falling * 230 * 0.35);
      const y = Math.round(m.y - falling * 230);
      for (const [size, color] of [[11, "#8f3418"], [9, "#ff5a36"], [5, "#ffe2b0"]] as const) {
        ctx.fillStyle = color;
        ctx.fillRect(x - (size >> 1), y - (size >> 1), size, size);
      }
    }
  }

  private sprite(img: HTMLCanvasElement, x: number, y: number, flip = false, alpha = 1) {
    const ctx = this.ctx;
    ctx.globalAlpha = alpha;
    if (flip) {
      ctx.save();
      ctx.translate(Math.round(x), 0);
      ctx.scale(-1, 1);
      ctx.drawImage(img, Math.round(-img.width / 2), Math.round(y - img.height / 2));
      ctx.restore();
    } else {
      ctx.drawImage(img, Math.round(x - img.width / 2), Math.round(y - img.height / 2));
    }
    ctx.globalAlpha = 1;
  }

  private pixelLine(x1: number, y1: number, x2: number, y2: number, color: string, size = 1, gap = 1, offset = 0) {
    const ctx = this.ctx;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    const steps = Math.max(1, Math.ceil(len / gap));
    const h = Math.floor(size / 2);
    // Beams and laser sights are aimed far past the arena; stop where they leave it.
    const exitX = dx > 0 ? (AR + 8 - x1) / dx : dx < 0 ? (A.x - 8 - x1) / dx : 1;
    const exitY = dy > 0 ? (AB + 8 - y1) / dy : dy < 0 ? (A.y - 8 - y1) / dy : 1;
    const end = Math.min(1, exitX, exitY);
    ctx.fillStyle = color;
    for (let i = 0; i <= steps; i++) {
      const t = (i + offset) / steps;
      if (t > end) break;
      ctx.fillRect(Math.round(x1 + dx * t) - h, Math.round(y1 + dy * t) - h, size, size);
    }
  }

  private pixelCircle(x: number, y: number, r: number, color: string, size = 1) {
    const ctx = this.ctx;
    ctx.fillStyle = color;
    const n = Math.max(10, Math.floor((r * TAU) / (size + 0.6)));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      ctx.fillRect(Math.round(x + Math.cos(a) * r - size / 2), Math.round(y + Math.sin(a) * r - size / 2), size, size);
    }
  }

  private text(t: string, x: number, y: number, color: string, size: number, align: "left" | "center" | "right" = "left") {
    // The small face sits 1px lower so it lines up with the bars beside it.
    drawPixelText(this.ctx, t, x, size < 7 ? y + 1 : y, color, size, align);
  }

  private drawDecals() {
    const ctx = this.ctx;
    for (const d of this.decals) {
      const a = Math.min(1, d.life / d.max) * 0.55;
      ctx.globalAlpha = a;
      ctx.fillStyle = "#050507";
      const r = Math.round(d.r);
      ctx.fillRect(Math.round(d.x - r), Math.round(d.y - r / 2), r * 2, r);
      ctx.fillRect(Math.round(d.x - r / 2), Math.round(d.y - r), r, r * 2);
      ctx.globalAlpha = a * 0.6;
      ctx.fillStyle = "#2a1a10";
      ctx.fillRect(Math.round(d.x - r * 0.7), Math.round(d.y - r * 0.7), Math.round(r * 1.4), Math.round(r * 1.4));
    }
    ctx.globalAlpha = 1;
  }

  private drawCrates() {
    for (const c of this.crates) {
      this.ctx.fillStyle = "rgba(0,0,0,0.35)";
      this.ctx.fillRect(Math.round(c.x - 6), Math.round(c.y + 5), 13, 3);
      this.sprite(crateSprite(c.flash > 0), c.x, c.y);
    }
  }

  private drawPickups() {
    const ctx = this.ctx;
    for (const k of this.pickups) {
      if (k.life < 3 && Math.floor(k.life * 8) % 2 === 0) continue;
      const bob = Math.round(Math.sin(k.age * 4) * 1.5);
      ctx.fillStyle = "rgba(0,0,0,0.35)";
      ctx.fillRect(Math.round(k.x - 5), Math.round(k.y + 5), 11, 2);
      if (k.kind === "weapon" && k.weapon) {
        const w = WEAPON_BY_ID[k.weapon];
        const col = RARITY[w.rarity].color;
        const pulse = 0.5 + 0.5 * Math.sin(k.age * 5);
        ctx.globalAlpha = 0.15 + pulse * 0.15;
        ctx.fillStyle = col;
        ctx.fillRect(Math.round(k.x - 2), Math.round(k.y - 26), 4, 24);
        ctx.fillRect(Math.round(k.x - 12), Math.round(k.y - 6 + bob), 24, 12);
        ctx.globalAlpha = 1;
        this.pixelCircle(k.x, k.y + bob, 11 + pulse, col, 1);
        this.sprite(weaponSprite(k.weapon, 1), k.x, k.y + bob);
      } else {
        const col = k.kind === "health" ? "#4dff88" : k.kind === "shield" ? "#4fc3ff" : "#ffd34d";
        ctx.globalAlpha = 0.2 + 0.1 * Math.sin(k.age * 5);
        ctx.fillStyle = col;
        ctx.fillRect(Math.round(k.x - 7), Math.round(k.y - 7 + bob), 14, 14);
        ctx.globalAlpha = 1;
        this.sprite(pickupSprite(k.kind === "weapon" ? "ammo" : k.kind), k.x, k.y + bob);
      }
    }
  }

  private drawHoles() {
    const ctx = this.ctx;
    for (const h of this.holes) {
      const t = 1 - h.life / h.max;
      const r = 6 + Math.sin(this.time * 20) * 1 + t * 3;
      ctx.globalAlpha = 0.25;
      this.pixelCircle(h.x, h.y, 85 * (0.6 + 0.4 * Math.sin(this.time * 6)), "#a35cff", 1);
      ctx.globalAlpha = 1;
      ctx.fillStyle = "#a35cff";
      ctx.fillRect(Math.round(h.x - r - 2), Math.round(h.y - r - 2), Math.round(r * 2 + 4), Math.round(r * 2 + 4));
      ctx.fillStyle = "#000000";
      ctx.fillRect(Math.round(h.x - r), Math.round(h.y - r), Math.round(r * 2), Math.round(r * 2));
      this.pixelCircle(h.x, h.y, r + 4, "#f0d9ff", 1);
    }
  }

  private drawTelegraphs() {
    const ctx = this.ctx;
    for (const e of this.enemies) {
      if (e.dead) continue;
      if (e.kind === "sniper" && e.tele > 0) {
        const blink = e.tele < 0.25 ? Math.floor(this.time * 30) % 2 === 0 : true;
        if (blink) {
          ctx.globalAlpha = 0.35 + (1 - e.tele / e.teleMax) * 0.6;
          this.pixelLine(e.x, e.y, e.x + Math.cos(e.aimA) * 520, e.y + Math.sin(e.aimA) * 520, "#ff2a4a", 1, 1);
          ctx.globalAlpha = 1;
        }
      }
      if (e.kind === "support") {
        for (const ally of e.links) {
          if (ally.dead) continue;
          ctx.globalAlpha = 0.75;
          this.pixelLine(e.x, e.y, ally.x, ally.y, "#4dff88", 1, 3, (this.time * 12) % 3);
          ctx.globalAlpha = 1;
        }
      }
      if (e.kind === "boss") {
        if (e.tele > 0 && e.teleKind === "beam") {
          if (Math.floor(this.time * 20) % 2 === 0) this.pixelLine(e.x, e.y, e.x + Math.cos(e.beamA) * 520, e.y + Math.sin(e.beamA) * 520, "#ff2a4a", 1, 2);
        }
        if (e.beamT > 0) {
          const x2 = e.x + Math.cos(e.beamA) * 520;
          const y2 = e.y + Math.sin(e.beamA) * 520;
          ctx.globalCompositeOperation = "lighter";
          ctx.globalAlpha = 0.5;
          this.pixelLine(e.x, e.y, x2, y2, "#ff2a4a", 9, 2);
          ctx.globalAlpha = 1;
          this.pixelLine(e.x, e.y, x2, y2, "#ff6b8a", 5, 2);
          this.pixelLine(e.x, e.y, x2, y2, "#ffffff", 2, 1);
          ctx.globalCompositeOperation = "source-over";
        }
      }
    }
  }

  private drawGhosts() {
    const spr = characterSprite(this.character);
    for (const g of this.ghosts) {
      this.ctx.globalCompositeOperation = "lighter";
      this.sprite(characterSprite(this.character, true), g.x, g.y - 1, g.flip, (g.life / 0.3) * 0.35);
      this.ctx.globalCompositeOperation = "source-over";
      this.sprite(spr, g.x, g.y - 1, g.flip, (g.life / 0.3) * 0.25);
    }
  }

  private drawEnemies() {
    const ctx = this.ctx;
    const p = this.player;
    for (const e of this.enemies) {
      if (e.dead) continue;
      const spawnA = e.spawnT > 0 ? 1 - e.spawnT / (e.kind === "boss" ? 0.8 : 0.45) : 1;
      if (e.spawnT > 0) {
        ctx.globalAlpha = 0.8;
        this.pixelCircle(e.x, e.y, e.r + 6 * (1 - spawnA) + 2, e.kind === "boss" ? "#ff3355" : "#4ff0ff", 1);
        ctx.globalAlpha = 1;
      }
      const hover = e.kind === "sniper" || e.kind === "support" ? Math.round(Math.sin(e.age * 4) * 1.5) : 0;
      ctx.fillStyle = "rgba(0,0,0,0.35)";
      ctx.fillRect(Math.round(e.x - e.r), Math.round(e.y + e.r - 1), e.r * 2 + 1, 2);

      if (e.kind === "bomber") {
        const rate = 4 + (1 - Math.min(e.dist, 150) / 150) * 16 + (e.fuse > 0 ? 20 : 0);
        const pulse = 0.5 + 0.5 * Math.sin(e.age * rate);
        ctx.globalAlpha = 0.15 + pulse * 0.35;
        ctx.fillStyle = "#ff3355";
        const s = e.r + 3 + Math.round(pulse * 2);
        ctx.fillRect(Math.round(e.x - s), Math.round(e.y - s), s * 2, s * 2);
        ctx.globalAlpha = 1;
      }

      if (e.kind === "rival" && e.rival) {
        // Flash only in the last moment before an attack, so the tell stays readable.
        const flash = e.flash > 0 || (e.tele > 0 && e.tele < 0.18 && Math.floor(this.time * 24) % 2 === 0);
        this.sprite(rivalSprite(e.rival.id, e.phase, flash), e.x, e.y + hover, p.x < e.x, spawnA);
        this.drawRivalExtras(e);
        continue;
      }
      const teleFlash = e.tele > 0 && Math.floor(this.time * 20) % 2 === 0;
      const fuseFlash = e.fuse > 0 && Math.floor(this.time * 30) % 2 === 0;
      const spr = enemySprite(e.kind, e.elite, e.flash > 0 || teleFlash || fuseFlash, e.kind === "boss" && this.stage.num ? this.stage.theme.glow[0] : "");
      const flip = p.x < e.x;
      if (e.kind === "mage" && e.tele > 0 && e.teleKind === "tp") {
        this.sprite(spr, e.x + rand(-3, 3), e.y + hover, flip, 0.5 * spawnA);
        ctx.globalCompositeOperation = "lighter";
        this.sprite(spr, e.x + rand(-3, 3), e.y + hover, flip, 0.4);
        ctx.globalCompositeOperation = "source-over";
      } else {
        this.sprite(spr, e.x, e.y + hover, flip, spawnA);
      }

      if (e.kind === "brute") {
        const pulse = 0.65 + 0.35 * Math.sin(this.time * 6);
        ctx.globalAlpha = pulse;
        ctx.fillStyle = "#6ff3ff";
        for (let a = -0.9; a <= 0.9; a += 0.14) {
          const ang = e.facing + a;
          ctx.fillRect(Math.round(e.x + Math.cos(ang) * (e.r + 4)) - 1, Math.round(e.y + Math.sin(ang) * (e.r + 4)) - 1, 2, 2);
        }
        ctx.globalAlpha = 1;
      }
      if (e.freeze > 0) {
        ctx.globalAlpha = 0.5;
        ctx.fillStyle = "#9fe6ff";
        ctx.fillRect(Math.round(e.x - e.r - 1), Math.round(e.y - e.r - 1), e.r * 2 + 2, e.r * 2 + 2);
        ctx.globalAlpha = 1;
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(Math.round(e.x - e.r), Math.round(e.y - e.r), 2, 1);
        ctx.fillRect(Math.round(e.x + e.r - 2), Math.round(e.y + 1), 1, 2);
      } else if (e.slow > 0) {
        ctx.fillStyle = "#bfefff";
        if (Math.floor(this.time * 8 + e.id) % 3 === 0) ctx.fillRect(Math.round(e.x + rand(-e.r, e.r)), Math.round(e.y - e.r), 1, 1);
      }
      if (e.shieldHp > 0.5) {
        ctx.globalAlpha = 0.6;
        this.pixelCircle(e.x, e.y + hover, e.r + 3, "#4dff88", 1);
        ctx.globalAlpha = 1;
      }
      if (e.hp < e.maxHp && e.kind !== "boss") {
        const w = Math.max(8, e.r * 2);
        ctx.fillStyle = "#0a0b10";
        ctx.fillRect(Math.round(e.x - w / 2), Math.round(e.y - e.r - 6), w, 2);
        ctx.fillStyle = e.elite ? "#ffcc33" : "#ff4a5a";
        ctx.fillRect(Math.round(e.x - w / 2), Math.round(e.y - e.r - 6), Math.ceil(w * Math.max(0, e.hp / e.maxHp)), 1);
      }
    }
  }

  private drawShots() {
    const ctx = this.ctx;
    ctx.globalCompositeOperation = "lighter";
    for (const s of this.shots) {
      const x = Math.round(s.x);
      const y = Math.round(s.y);
      switch (s.kind) {
        case "bullet":
        case "pellet":
        case "drone": {
          ctx.fillStyle = s.color;
          const tx = Math.round(s.x - s.vx * 0.012);
          const ty = Math.round(s.y - s.vy * 0.012);
          ctx.globalAlpha = 0.5;
          ctx.fillRect(tx, ty, 2, 2);
          ctx.globalAlpha = 1;
          ctx.fillRect(x - 1, y - 1, 2, 2);
          if (s.crit) {
            ctx.fillStyle = "#ffe14a";
            ctx.fillRect(x - 1, y - 1, 3, 3);
          }
          break;
        }
        case "plasma":
          ctx.fillStyle = "#2a8f22";
          ctx.fillRect(x - 3, y - 3, 7, 7);
          ctx.fillStyle = "#7dff6b";
          ctx.fillRect(x - 2, y - 2, 5, 5);
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(x - 1, y - 1, 2, 2);
          break;
        case "shard": {
          ctx.fillStyle = "#7fd8ff";
          const a = Math.atan2(s.vy, s.vx);
          for (let i = 0; i < 4; i++) ctx.fillRect(Math.round(s.x - Math.cos(a) * i), Math.round(s.y - Math.sin(a) * i), 1, 1);
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(x, y, 1, 1);
          break;
        }
        case "flame": {
          const t = 1 - s.life / s.max;
          const col = t < 0.3 ? "#fff1a8" : t < 0.6 ? "#ffb03a" : t < 0.85 ? "#ff5a2a" : "#6a2a2a";
          const sz = Math.max(1, Math.round(s.r));
          ctx.globalAlpha = 1 - t * 0.6;
          ctx.fillStyle = col;
          ctx.fillRect(x - Math.floor(sz / 2), y - Math.floor(sz / 2), sz, sz);
          ctx.globalAlpha = 1;
          break;
        }
        case "saw": {
          ctx.fillStyle = "#8b96a8";
          ctx.fillRect(x - 3, y - 3, 7, 7);
          ctx.fillStyle = "#ffffff";
          for (let i = 0; i < 4; i++) {
            const a = s.spin + (i * Math.PI) / 2;
            ctx.fillRect(Math.round(s.x + Math.cos(a) * 5) - 1, Math.round(s.y + Math.sin(a) * 5) - 1, 2, 2);
          }
          ctx.fillStyle = "#2b3040";
          ctx.fillRect(x - 1, y - 1, 2, 2);
          break;
        }
        case "rocket": {
          const a = Math.atan2(s.vy, s.vx);
          ctx.globalCompositeOperation = "source-over";
          for (let i = 0; i < 5; i++) {
            ctx.fillStyle = i === 0 ? "#ffffff" : i < 3 ? "#d0d4de" : "#ff4a4a";
            ctx.fillRect(Math.round(s.x - Math.cos(a) * i) - 1, Math.round(s.y - Math.sin(a) * i) - 1, 2, 2);
          }
          ctx.globalCompositeOperation = "lighter";
          ctx.fillStyle = "#ffc16b";
          ctx.fillRect(Math.round(s.x - Math.cos(a) * 6) - 1, Math.round(s.y - Math.sin(a) * 6) - 1, 3, 3);
          break;
        }
        case "orb":
          ctx.fillStyle = "#a35cff";
          ctx.fillRect(x - 4, y - 4, 9, 9);
          ctx.fillStyle = "#000000";
          ctx.globalCompositeOperation = "source-over";
          ctx.fillRect(x - 2, y - 2, 5, 5);
          ctx.globalCompositeOperation = "lighter";
          ctx.fillStyle = "#f0d9ff";
          ctx.fillRect(x - 4, y, 1, 1);
          ctx.fillRect(x + 4, y, 1, 1);
          break;
        case "slug":
          ctx.globalAlpha = 0.45;
          ctx.fillStyle = "#d9a066";
          for (let i = 1; i < 4; i++) ctx.fillRect(Math.round(s.x - s.vx * 0.012 * i) - 1, Math.round(s.y - s.vy * 0.012 * i) - 1, 3, 3);
          ctx.globalAlpha = 1;
          ctx.fillStyle = "#ffe6c4";
          ctx.fillRect(x - 2, y - 2, 4, 4);
          break;
        case "needle": {
          const a = Math.atan2(s.vy, s.vx);
          for (let i = 0; i < 6; i++) {
            ctx.fillStyle = i === 0 ? "#ffffff" : "#3dffb0";
            ctx.fillRect(Math.round(s.x - Math.cos(a) * i), Math.round(s.y - Math.sin(a) * i), 1, 1);
          }
          break;
        }
        case "grenade":
          ctx.globalCompositeOperation = "source-over";
          ctx.fillStyle = "#1c2612";
          ctx.fillRect(x - 3, y - 3, 7, 7);
          ctx.fillStyle = "#9bd14b";
          ctx.fillRect(x - 2, y - 2, 5, 5);
          ctx.fillStyle = Math.floor(s.life * 14) % 2 ? "#ffffff" : "#ff4a4a";
          ctx.fillRect(x - 1, y - 1, 2, 2);
          ctx.globalCompositeOperation = "lighter";
          break;
        case "missile": {
          const a = Math.atan2(s.vy, s.vx);
          for (let i = 0; i < 4; i++) {
            ctx.fillStyle = i === 0 ? "#ffffff" : "#ff6fa8";
            ctx.fillRect(Math.round(s.x - Math.cos(a) * i) - 1, Math.round(s.y - Math.sin(a) * i) - 1, 2, 2);
          }
          ctx.fillStyle = "#ffc16b";
          ctx.fillRect(Math.round(s.x - Math.cos(a) * 5) - 1, Math.round(s.y - Math.sin(a) * 5) - 1, 2, 2);
          break;
        }
        case "kiblast":
          ctx.fillStyle = "#ffd34d";
          ctx.fillRect(x - 3, y - 3, 7, 7);
          ctx.fillStyle = "#fff1c9";
          ctx.fillRect(x - 2, y - 2, 5, 5);
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(x - 1, y - 1, 3, 3);
          break;
        case "barrage":
          ctx.fillStyle = "#ffe14a";
          ctx.fillRect(x - 2, y - 2, 5, 5);
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(x - 1, y - 1, 3, 3);
          break;
        case "reflect":
          ctx.fillStyle = "#ffe36b";
          ctx.fillRect(x - 2, y - 2, 4, 4);
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(x - 1, y - 1, 2, 2);
          break;
      }
    }
    for (const b of this.eShots) {
      const x = Math.round(b.x);
      const y = Math.round(b.y);
      const s = Math.ceil(b.r * 2);
      ctx.fillStyle = b.color;
      ctx.fillRect(x - Math.floor(s / 2) - 1, y - Math.floor(s / 2) - 1, s + 2, s + 2);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(x - 1, y - 1, 2, 2);
    }
    ctx.globalCompositeOperation = "source-over";
  }

  private auraColors(): { main: string; glow: string } | null {
    if (this.character === "goku" && (this.beam || this.player.hp <= this.player.maxHp * 0.35)) {
      return { main: "#ffe14a", glow: "#00e5ff" };
    }
    if (this.character === "vegeta" && (this.beam || this.player.surge > 0)) {
      return { main: "#c026ff", glow: "#ff2a9d" };
    }
    return null;
  }

  private drawAura() {
    const aura = this.auraColors();
    if (!aura) return;
    const ctx = this.ctx;
    const p = this.player;
    const flicker = Math.sin(this.time * 18 + p.x) * 1.5;
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.35 + 0.15 * Math.sin(this.time * 22);
    this.pixelCircle(p.x, p.y, 11 + flicker, aura.main, 2);
    ctx.globalAlpha = 0.5 + 0.2 * Math.sin(this.time * 26);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU + this.time * 1.7;
      const x = p.x + Math.cos(a) * 9;
      const y = p.y + Math.sin(a) * 9 - 2;
      ctx.fillStyle = i % 2 ? aura.main : aura.glow;
      ctx.fillRect(Math.round(x), Math.round(y - 3), 2, 6);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  }

  private drawPlayer() {
    const ctx = this.ctx;
    const p = this.player;
    if (p.invuln > 0 && p.dashT <= 0 && Math.floor(this.time * 24) % 2 === 0) return;
    const flip = Math.cos(p.aim) < 0;
    const alpha = p.phase > 0 ? 0.35 + 0.15 * Math.sin(this.time * 20) : 1;
    const x = Math.round(p.x);
    const y = Math.round(p.y);
    const pal = CHARACTERS[this.character].palette;
    this.drawAura();

    ctx.fillStyle = "rgba(0,0,0,0.4)";
    ctx.fillRect(x - 5, y + 6, 11, 2);
    const step = p.moving ? Math.floor(p.walk * 10) % 2 : 0;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = "#0a0c12";
    ctx.fillRect(x - 4, y + 3, 4, 5 - step);
    ctx.fillRect(x + 1, y + 3, 4, 4 + step);
    ctx.fillStyle = pal.d;
    ctx.fillRect(x - 3, y + 3, 2, 4 - step);
    ctx.fillRect(x + 2, y + 3, 2, 3 + step);
    ctx.globalAlpha = 1;

    const aimBehind = Math.sin(p.aim) < -0.3;
    if (!this.beam && aimBehind) this.drawHeldWeapon();
    this.sprite(characterSprite(this.character), x, y - 2, flip, alpha);
    if (!this.beam && !aimBehind) this.drawHeldWeapon();
    if (this.beam) this.drawBeamHands();

    if (p.overdrive > 0) {
      ctx.globalAlpha = 0.5 + 0.3 * Math.sin(this.time * 18);
      this.pixelCircle(x, y, 10, "#ff7a2f", 1);
      ctx.globalAlpha = 1;
    }
    if (p.barrier > 0) {
      ctx.globalAlpha = p.barrier < 1 && Math.floor(this.time * 12) % 2 ? 0.3 : 0.9;
      this.pixelCircle(x, y, BARRIER_RADIUS, "#4fe08a", 2);
      ctx.globalAlpha = 0.12;
      ctx.fillStyle = "#8dffb8";
      ctx.fillRect(x - 15, y - 15, 31, 31);
      ctx.globalAlpha = 1;
    }
    if (p.shield > 0 && (p.shieldDelay > 2.6 || this.character === "volt")) {
      ctx.globalAlpha = this.character === "volt" ? 0.18 + (p.shield / Math.max(1, p.maxShield)) * 0.2 : 0.4;
      this.pixelCircle(x, y - 1, 9, "#4fc3ff", 1);
      ctx.globalAlpha = 1;
    }
  }

  /** Palms together at the side of the hero while charging, then one hand each side of the beam. */
  private drawBeamHands() {
    const ctx = this.ctx;
    const p = this.player;
    const beam = this.beam;
    if (!beam) return;
    const def = BEAMS[beam.kind];
    const origin = this.beamOrigin();
    const px = -Math.sin(p.aim);
    const py = Math.cos(p.aim);
    const hands = [-3.5, 3.5].map((side) => ({ x: origin.x + px * side, y: origin.y + py * side }));
    ctx.fillStyle = CHARACTERS[this.character].palette.a;
    for (const hand of hands) ctx.fillRect(Math.round(hand.x) - 1, Math.round(hand.y) - 1, 3, 3);
    if (beam.phase === "charge") {
      const progress = 1 - beam.t / beam.chargeTime;
      const r = 3 + progress * 3;
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = 0.45 + progress * 0.4;
      this.pixelCircle(origin.x, origin.y, r + 3, def.glow, 1);
      ctx.globalAlpha = 1;
      ctx.fillStyle = def.color;
      ctx.fillRect(Math.round(origin.x - r), Math.round(origin.y - r), Math.round(r * 2), Math.round(r * 2));
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(Math.round(origin.x) - 1, Math.round(origin.y) - 1, 3, 3);
      ctx.globalCompositeOperation = "source-over";
    }
  }

  private drawBeam() {
    const beam = this.beam;
    if (!beam || beam.phase !== "fire") return;
    const def = BEAMS[beam.kind];
    const ctx = this.ctx;
    const origin = this.beamOrigin();
    const tip = this.beamTip();
    const px = -Math.sin(this.player.aim);
    const py = Math.cos(this.player.aim);
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.28;
    this.pixelLine(origin.x, origin.y, tip.x, tip.y, def.glow, Math.round(beam.radius * 2 + 6), 2);
    ctx.globalAlpha = 0.75;
    this.pixelLine(origin.x, origin.y, tip.x, tip.y, def.color, Math.round(beam.radius * 2), 2);
    ctx.globalAlpha = 1;
    this.pixelLine(origin.x, origin.y, tip.x, tip.y, "#ffffff", Math.max(2, Math.round(beam.radius * 0.55)), 1);
    const segments = Math.max(4, Math.floor(tip.range / 24));
    for (let arc = 0; arc < 2; arc++) {
      let prev = { x: origin.x, y: origin.y };
      for (let i = 1; i <= segments; i++) {
        const t = i / segments;
        const off = Math.sin(this.time * 28 + i * 0.9 + arc * 2.3) * 3.2;
        const next = { x: origin.x + (tip.x - origin.x) * t + px * off, y: origin.y + (tip.y - origin.y) * t + py * off };
        this.pixelLine(prev.x, prev.y, next.x, next.y, arc === 0 ? def.glow : "#ffffff", 1, 1);
        prev = next;
      }
    }
    const flare = 5 + Math.sin(this.time * 30) * 1.5;
    ctx.globalAlpha = 0.7;
    this.pixelCircle(tip.x, tip.y, flare, def.color, 1);
    ctx.globalAlpha = 1;
    this.pixelCircle(tip.x, tip.y, 3, "#ffffff", 1);
    ctx.globalCompositeOperation = "source-over";
  }

  private drawHeldWeapon() {
    const ctx = this.ctx;
    const p = this.player;
    const tier = this.inv[this.current].tier;
    const spr = weaponSprite(this.current, tier);
    ctx.save();
    ctx.translate(Math.round(p.x), Math.round(p.y + 1));
    ctx.rotate(p.aim);
    if (Math.cos(p.aim) < 0) ctx.scale(1, -1);
    ctx.globalAlpha = p.phase > 0 ? 0.5 : 1;
    ctx.drawImage(spr, Math.round(1 - p.kick), Math.round(-spr.height / 2));
    ctx.restore();
    ctx.globalAlpha = 1;
    if (this.railCharge >= 0) {
      const mz = this.muzzle();
      const t = this.railCharge / 0.35;
      ctx.globalCompositeOperation = "lighter";
      ctx.fillStyle = "#ffe14a";
      const s = Math.round(2 + t * 5);
      ctx.fillRect(Math.round(mz.x - s / 2), Math.round(mz.y - s / 2), s, s);
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 0.25 + t * 0.4;
      this.pixelLine(mz.x, mz.y, mz.x + Math.cos(p.aim) * 520, mz.y + Math.sin(p.aim) * 520, "#ffe14a", 1, 3);
      ctx.globalAlpha = 1;
    }
  }

  private drawDrone() {
    const d = this.drone;
    if (!d) return;
    const ctx = this.ctx;
    const x = Math.round(d.x);
    const y = Math.round(d.y + Math.sin(this.time * 8));
    if (d.t < 2 && Math.floor(this.time * 10) % 2 === 0) return;
    ctx.fillStyle = "#0a0c12";
    ctx.fillRect(x - 4, y - 2, 9, 5);
    ctx.fillStyle = "#ffe14a";
    ctx.fillRect(x - 3, y - 1, 7, 3);
    ctx.fillStyle = "#7dfcff";
    ctx.fillRect(x, y - 1, 2, 2);
    const blade = Math.floor(this.time * 30) % 2 === 0;
    ctx.fillStyle = "#e9fbff";
    ctx.fillRect(blade ? x - 6 : x - 4, y - 3, blade ? 4 : 2, 1);
    ctx.fillRect(blade ? x + 3 : x + 3, y - 3, blade ? 4 : 2, 1);
  }

  private drawEffects() {
    const ctx = this.ctx;
    ctx.globalCompositeOperation = "lighter";
    for (const f of this.effects) {
      const t = 1 - f.life / f.dur;
      ctx.globalAlpha = Math.max(0, f.life / f.dur);
      switch (f.t) {
        case "ring":
          this.pixelCircle(f.x, f.y, f.r + (f.max - f.r) * t, f.color, 2);
          break;
        case "flash": {
          const s = Math.max(1, Math.round(f.size));
          ctx.fillStyle = f.color;
          ctx.fillRect(Math.round(f.x - s), Math.round(f.y) - 1, s * 2 + 1, 3);
          ctx.fillRect(Math.round(f.x) - 1, Math.round(f.y - s), 3, s * 2 + 1);
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(Math.round(f.x) - 1, Math.round(f.y) - 1, 3, 3);
          break;
        }
        case "beam":
          this.pixelLine(f.x1, f.y1, f.x2, f.y2, f.color, f.size + 2, 2);
          this.pixelLine(f.x1, f.y1, f.x2, f.y2, "#ffffff", Math.max(1, f.size - 1), 1);
          break;
        case "arc":
          for (let i = 0; i < f.pts.length - 1; i++) {
            const [x1, y1] = f.pts[i];
            const [x2, y2] = f.pts[i + 1];
            let px = x1;
            let py = y1;
            const segs = 5;
            for (let s = 1; s <= segs; s++) {
              const nx = s === segs ? x2 : x1 + ((x2 - x1) * s) / segs + rand(-4, 4);
              const ny = s === segs ? y2 : y1 + ((y2 - y1) * s) / segs + rand(-4, 4);
              this.pixelLine(px, py, nx, ny, f.color, 2, 1);
              this.pixelLine(px, py, nx, ny, "#ffffff", 1, 1);
              px = nx;
              py = ny;
            }
          }
          break;
        case "slash":
          for (let a = -1.1; a <= 1.1; a += 0.05) {
            const ang = f.a + a;
            const edge = 1 - Math.abs(a) / 1.1;
            for (let k = 0; k < 3; k++) {
              const rr = f.r - k * 2 - t * 2;
              ctx.fillStyle = k === 0 ? "#ffffff" : f.color;
              if (edge * 3 > k) ctx.fillRect(Math.round(f.x + Math.cos(ang) * rr), Math.round(f.y + Math.sin(ang) * rr), 2, 2);
            }
          }
          break;
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  }

  private drawParticles() {
    const ctx = this.ctx;
    for (const p of this.particles) {
      ctx.globalAlpha = clamp(p.life / p.max, 0, 1);
      ctx.fillStyle = p.color;
      if (p.casing) ctx.fillRect(Math.round(p.x), Math.round(p.y), 2, 1);
      else ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
    }
    ctx.globalAlpha = 1;
  }

  private drawTexts() {
    for (const t of this.texts) {
      this.ctx.globalAlpha = clamp((t.life / t.max) * 2, 0, 1);
      const pop = t.size >= 9 && t.life > t.max - 0.12 ? 2 : 0;
      // One font step larger on phones, and never cut off by the arena edge.
      const size = t.size + pop + (this.touchUi ? 1.6 : 0);
      const half = measurePixelText(t.text, size) / 2 + 2;
      this.text(t.text, clamp(t.x, A.x + half, AR - half), t.y, t.color, size, "center");
    }
    this.ctx.globalAlpha = 1;
  }

  /** Telegraph durations, one beat long enough to read on a phone. */
  private static RIVAL_TELE: Record<string, number> = {
    pistol: 0.55, gatling: 0.65, whip: 0.5, combo: 0.5, skywalk: 0.55, diable: 0.7,
    onigiri: 0.6, phoenix: 0.6, tatsumaki: 0.55, room: 0.6, shambles: 0.45, takt: 0.6,
    gamma: 0.55, elthor: 0.7, blink: 0.3, vari: 0.6, raigo: 0.6, kurouzu: 0.6,
    absorb: 0.55, quake: 0.75, gag: 0.5,
  };

  private updateRival(e: Enemy, dt: number, d: number, nx: number, ny: number) {
    const r = e.rival!;
    const ext = e as Enemy & { _mx?: number; _my?: number };
    ext._mx = 0;
    ext._my = 0;
    if (e.phase === 1 && e.hp <= e.maxHp * r.phaseAt) {
      e.phase = 2;
      e.speed *= 1.3;
      e.beamT = 0;
      this.say(e, r.phase2Text, r.color, 2.2);
      this.setBanner("RIVAL POWER-UP", `${r.name} // PHASE 2`, r.color, 1.8);
      this.sfx.play("rivalIn");
      this.effects.push({ t: "ring", x: e.x, y: e.y, r: 4, max: 52, life: 0.5, dur: 0.5, color: r.color });
      this.shake = Math.max(this.shake, 5);
    }
    if (e.tele > 0) {
      e.tele -= dt;
      if (e.tele <= 0) {
        const name = e.teleKind;
        e.teleKind = "";
        this.rivalAttack(e, name);
      }
      return;
    }
    if (e.beamT > 0) {
      // Tatsumaki: spins in place, slicing close targets and swatting small shots away.
      e.beamT -= dt;
      e.rivalCd = Math.max(e.rivalCd, 0.8);
      if (Math.random() < 0.6) this.addP(e.x + rand(-15, 15), e.y + rand(-18, 12), rand(-30, 30), rand(-40, 0), 0.3, "#7dffcf", 1, 1);
      for (const shot of this.shots) {
        if (!shot.dead && Math.hypot(shot.x - e.x, shot.y - e.y) < 16) {
          shot.dead = true;
          this.burst(shot.x, shot.y, "#7dffcf", 3, 40);
        }
      }
      if (Math.random() < 0.25 && d < 34) this.hurtPlayer(e.dmg * 0.3);
      return;
    }
    e.rivalCd -= dt;
    if (e.rivalCd <= 0) {
      const list = e.phase >= 2 ? r.attacks2 : r.attacks;
      let name = list[e.pattern % list.length];
      e.pattern++;
      if (r.id === "zoro" && Math.random() < 0.12) name = "gag";
      e.teleKind = name;
      e.tele = e.teleMax = Engine.RIVAL_TELE[name] ?? 0.55;
      e.rivalCd = (e.phase >= 2 ? 1.2 : 2.3) * rand(0.9, 1.15);
      this.rivalTelegraph(e, name);
      return;
    }
    // Movement: hold a fighting range and drift sideways; Luffy bounces as he closes in.
    const want = r.id === "teach" ? 70 : r.id === "law" || r.id === "enel" ? 130 : 95;
    if (d > want + 20) { ext._mx = nx; ext._my = ny; }
    else if (d < want - 20) { ext._mx = -nx; ext._my = -ny; }
    else { ext._mx = -ny * e.strafe; ext._my = nx * e.strafe; }
    if (r.id === "luffy") {
      ext._mx += Math.sin(e.age * 7) * -ny * 0.5;
      ext._my += Math.sin(e.age * 7) * nx * 0.5;
    }
  }

  /** Shows the dodgeable warning shape for an attack, and remembers where it will land. */
  private rivalTelegraph(e: Enemy, name: string) {
    const r = e.rival!;
    const p = this.player;
    const a = Math.atan2(p.y - e.y, p.x - e.x);
    e.aimA = a;
    e.dist = Math.hypot(p.x - e.x, p.y - e.y);
    const color = r.color;
    const warn = (kind: string, x: number, y: number, ang: number, rad: number) =>
      this.warnings.push({ kind, x, y, a: ang, r: rad, life: e.teleMax, max: e.teleMax, color });
    if (name === "elthor" || name === "raigo" || name === "kurouzu") e.zone = { x: p.x, y: p.y };
    switch (name) {
      case "pistol": case "gamma": case "combo": case "onigiri": case "blink":
        warn("line", e.x, e.y, a, name === "gamma" ? 4 : 6);
        break;
      case "gatling": case "phoenix": case "vari": case "takt":
        warn("cone", e.x, e.y, a, 44);
        break;
      case "whip": warn("arc", e.x, e.y, a, 48); break;
      case "diable": case "tatsumaki": warn("arc", e.x, e.y, a, 32); break;
      case "skywalk": warn("ring", e.x, e.y, 0, 24); break;
      case "room": warn("dome", e.x, e.y, 0, e.phase >= 2 ? 110 : 85); break;
      case "elthor": warn("zone", p.x, p.y, 0, 26); break;
      case "raigo": warn("zone", p.x, p.y, 0, 30); break;
      case "kurouzu": warn("vortex", p.x, p.y, 0, 34); break;
      case "quake": warn("fist", e.x, e.y, 0, 40); break;
      case "absorb": warn("palm", e.x, e.y, a, 18); break;
      case "gag": this.say(e, "?", "#ffe14a", 0.7); break;
    }
    const sound: Record<string, SfxName> = {
      pistol: "rivalPistol", gatling: "rivalGatling", whip: "rivalWhip", combo: "sanjiKick",
      skywalk: "skywalk", diable: "diable", onigiri: "onigiri", phoenix: "phoenix", tatsumaki: "tatsumaki",
      room: "room", shambles: "shambles", takt: "takt", gamma: "gamma", elthor: "elthor", blink: "enelBlink",
      vari: "vari", raigo: "raigo", kurouzu: "kurouzu", absorb: "absorb", quake: "quake",
    };
    this.sfx.play(sound[name] ?? "laser");
  }

  private rivalAttack(e: Enemy, name: string) {
    const r = e.rival!;
    const p = this.player;
    const a = e.aimA;
    const two = e.phase >= 2;
    const dirX = Math.cos(a);
    const dirY = Math.sin(a);
    const lineHit = (x2: number, y2: number, radius: number, dmg: number, knock = 120) => {
      if (this.segmentDistance(p.x, p.y, e.x, e.y, x2, y2) > radius + p.r) return;
      this.hurtPlayer(dmg);
      p.x = clamp(p.x + dirX * knock * 0.12, A.x + p.r, AR - p.r);
      p.y = clamp(p.y + dirY * knock * 0.12, A.y + p.r, AB - p.r);
    };
    const near = (x: number, y: number, radius: number) => Math.hypot(p.x - x, p.y - y) < radius + p.r;
    const stepTo = (x: number, y: number) => {
      e.x = clamp(x, A.x + e.r, AR - e.r);
      e.y = clamp(y, A.y + e.r, AB - e.r);
    };
    switch (name) {
      case "gag":
        this.say(e, "I'M NOT LOST!", r.color, 1.2);
        break;
      // Luffy
      case "pistol": {
        const tip = { x: e.x + dirX * Math.max(40, e.dist), y: e.y + dirY * Math.max(40, e.dist) };
        this.limbs.push({ x1: e.x, y1: e.y, x2: tip.x, y2: tip.y, r: 4, life: 0.34, max: 0.34, color: r.color });
        this.burst(tip.x, tip.y, "#ffd34d", 6, 60);
        lineHit(tip.x, tip.y, 9, e.dmg, 150);
        break;
      }
      case "gatling": {
        const n = two ? 8 : 6;
        for (let i = 0; i < n; i++) {
          const ang = a + (i - (n - 1) / 2) * 0.16;
          const tip = { x: e.x + Math.cos(ang) * (120 + i * 12), y: e.y + Math.sin(ang) * (120 + i * 12) };
          this.limbs.push({ x1: e.x, y1: e.y, x2: tip.x, y2: tip.y, r: 2, life: 0.18 + i * 0.02, max: 0.34, color: r.color });
          lineHit(tip.x, tip.y, 8, e.dmg * 0.5, 40);
        }
        break;
      }
      case "whip": {
        this.effects.push({ t: "ring", x: e.x, y: e.y, r: 8, max: 48, life: 0.3, dur: 0.3, color: r.color });
        if (near(e.x, e.y, 52)) {
          this.hurtPlayer(e.dmg);
          p.x = clamp(p.x + dirX * 26, A.x + p.r, AR - p.r);
          p.y = clamp(p.y + dirY * 26, A.y + p.r, AB - p.r);
        }
        break;
      }
      // Sanji
      case "combo": {
        const trail = two ? "#ff7a2f" : "#bfefff";
        for (let i = 0; i < 3; i++) {
          this.effects.push({ t: "slash", x: e.x + (p.x - e.x) * (i / 3), y: e.y + (p.y - e.y) * (i / 3), a: a + rand(-0.5, 0.5), r: 20, life: 0.16, dur: 0.16, color: trail });
        }
        stepTo(p.x - dirX * 12, p.y - dirY * 12);
        if (near(e.x, e.y, 22)) this.hurtPlayer(e.dmg);
        break;
      }
      case "skywalk": {
        for (let i = 0; i < 3; i++) this.effects.push({ t: "ring", x: e.x, y: e.y - i * 5, r: 3 + i * 2, max: 18 + i * 4, life: 0.25, dur: 0.25, color: "#ffffff" });
        stepTo(p.x + rand(-30, 30), p.y + rand(-24, 10));
        this.effects.push({ t: "ring", x: e.x, y: e.y, r: 4, max: 30, life: 0.3, dur: 0.3, color: "#ffffff" });
        this.shake = Math.max(this.shake, 4);
        if (near(e.x, e.y, 30)) this.hurtPlayer(e.dmg);
        break;
      }
      case "diable": {
        e.beamT = 0.9;
        for (let i = -1; i <= 1; i++) this.fireEShot(e.x, e.y, a + i * 0.28, 120, e.dmg * 0.8, "#ff7a2f", 4);
        for (let i = 0; i < 4; i++) this.streaks.push({ x: e.x + rand(-14, 14), y: e.y + rand(-10, 10), a: a + rand(-0.6, 0.6), life: 3, max: 3, color: "#ff7a2f" });
        this.say(e, "MOUTON SHOT!", r.color, 1.2);
        break;
      }
      // Zoro
      case "onigiri": {
        for (let i = 0; i < 3; i++) {
          this.effects.push({ t: "slash", x: e.x + (p.x - e.x) * (i / 3), y: e.y + (p.y - e.y) * (i / 3), a: a + (i - 1) * 0.4, r: 24, life: 0.2, dur: 0.2, color: "#7dffcf" });
        }
        stepTo(p.x + dirX * 34, p.y + dirY * 34);
        if (near(e.x, e.y, 26)) this.hurtPlayer(e.dmg * (two ? 1.2 : 1));
        break;
      }
      case "phoenix":
        for (let i = -1; i <= 1; i++) this.fireEShot(e.x, e.y, a + i * 0.3, 130, e.dmg * 0.7, "#7dffcf", 5);
        break;
      case "tatsumaki":
        e.beamT = 1.1;
        this.say(e, "TATSUMAKI!", r.color, 1.2);
        break;
      // Law
      case "room":
        this.domes.push({ x: e.x, y: e.y, r: two ? 110 : 85, life: 7, max: 7 });
        break;
      case "shambles": {
        if (!this.domes.some((dm) => this.inDome(dm, e.x, e.y))) break;
        const ang = a + (Math.random() < 0.5 ? 1.3 : -1.3);
        const tx = p.x + Math.cos(ang) * 42;
        const ty = p.y + Math.sin(ang) * 42;
        for (let i = 0; i <= 8; i++) this.addP(e.x + (tx - e.x) * (i / 8), e.y + (ty - e.y) * (i / 8), 0, 0, 0.3, "#22d3ee", 2, 0);
        stepTo(tx, ty);
        this.say(e, "SHAMBLES!", r.color, 1.2);
        break;
      }
      case "takt": {
        const n = two ? 4 : 2;
        for (let i = 0; i < n; i++) this.fireEShot(e.x, e.y, a + rand(-0.4, 0.4), 105, e.dmg * 0.7, "#8b96a8", 4);
        break;
      }
      case "gamma": {
        const tip = { x: e.x + dirX * 130, y: e.y + dirY * 130 };
        this.effects.push({ t: "beam", x1: e.x, y1: e.y, x2: tip.x, y2: tip.y, life: 0.14, dur: 0.14, color: "#22d3ee", size: 3 });
        for (let i = 0; i < 4; i++) {
          this.effects.push({ t: "arc", pts: [[tip.x + rand(-8, 8), tip.y + rand(-8, 8)], [tip.x + rand(-18, 18), tip.y + rand(-18, 18)]], life: 0.18, dur: 0.18, color: "#7dfcff" });
        }
        lineHit(tip.x, tip.y, 7, e.dmg, 60);
        if (this.segmentDistance(p.x, p.y, e.x, e.y, tip.x, tip.y) < 10 + p.r) p.slow = 1.2;
        stepTo(e.x + dirX * 30, e.y + dirY * 30);
        break;
      }
      // Enel
      case "elthor": {
        const zx = e.zone?.x ?? p.x;
        const zy = e.zone?.y ?? p.y;
        e.zone = null;
        this.pillars.push({ x: zx, y: zy, life: 0.35, max: 0.35 });
        this.effects.push({ t: "ring", x: zx, y: zy, r: 3, max: 26, life: 0.3, dur: 0.3, color: "#7dfcff" });
        for (let i = 0; i < 14; i++) this.addP(zx + rand(-10, 10), zy + rand(-10, 10), rand(-70, 70), rand(-70, 70), 0.3, pick(["#7dfcff", "#ffffff"]), 2, 2);
        this.shake = Math.max(this.shake, 6);
        if (near(zx, zy, 26)) this.hurtPlayer(e.dmg * 1.2);
        break;
      }
      case "blink": {
        const ox = e.x;
        const oy = e.y;
        const ang = a + (Math.random() < 0.5 ? 1.4 : -1.4);
        stepTo(p.x + Math.cos(ang) * 46, p.y + Math.sin(ang) * 46);
        this.bolt(ox, oy, e.x, e.y, "#7dfcff");
        if (near(e.x, e.y, 24)) this.hurtPlayer(e.dmg * 0.6);
        break;
      }
      case "vari": {
        const n = two ? 8 : 6;
        for (let i = 0; i < n; i++) {
          const ang = (i / n) * TAU + rand(-0.1, 0.1);
          this.eShots.push({ x: e.x, y: e.y, vx: Math.cos(ang) * 110, vy: Math.sin(ang) * 110, r: 3, life: 2.4, dmg: e.dmg * 0.6, color: "#7dfcff", dead: false, fork: two ? 1 : 0 });
        }
        break;
      }
      case "raigo": {
        const zx = e.zone?.x ?? p.x;
        const zy = e.zone?.y ?? p.y;
        e.zone = null;
        this.orbs.push({ x: zx, y: zy, vx: 0, vy: 0, life: 4.5, max: 4.5, tick: 0.6, dmg: e.dmg * 0.5 });
        break;
      }
      // Teach
      case "kurouzu": {
        const zx = e.zone?.x ?? p.x;
        const zy = e.zone?.y ?? p.y;
        e.zone = null;
        this.vortexes.push({ x: zx, y: zy, r: 34, life: 2.2, max: 2.2, dmg: e.dmg * 0.5 });
        break;
      }
      case "absorb": {
        e.shieldHp += two ? 20 : 14;
        for (const shot of this.shots) {
          if (Math.hypot(shot.x - e.x, shot.y - e.y) < 70) {
            shot.vx *= 0.45;
            shot.vy *= 0.45;
          }
        }
        this.effects.push({ t: "ring", x: e.x, y: e.y, r: 6, max: 40, life: 0.4, dur: 0.4, color: "#c026ff" });
        for (let i = -1; i <= 1; i++) this.fireEShot(e.x, e.y, a + i * 0.3, 95, e.dmg * 0.6, "#c026ff", 3);
        break;
      }
      case "quake": {
        const segs: [number, number][][] = [];
        for (let k = 0; k < 5; k++) {
          const line: [number, number][] = [];
          let x = e.x;
          let y = e.y;
          const ang = rand(0, TAU);
          for (let i = 0; i < 7; i++) {
            x += Math.cos(ang + rand(-0.5, 0.5)) * 58;
            y += Math.sin(ang + rand(-0.5, 0.5)) * 58;
            line.push([x, y]);
          }
          segs.push(line);
        }
        this.cracks.push({ x: e.x, y: e.y, life: 1.1, max: 1.1, segs });
        this.shocks.push({ x: e.x, y: e.y, r: 6, max: 190, life: 0.75, dur: 0.75, dmg: e.dmg * 1.3, hit: false });
        this.shake = Math.max(this.shake, 11);
        this.hitstop = Math.max(this.hitstop, 0.04);
        this.say(e, "QUAKE!", r.color, 1.4);
        break;
      }
    }
  }

  private inDome(dome: Dome, x: number, y: number) {
    const rx = (x - dome.x) / dome.r;
    const ry = (y - dome.y) / (dome.r * 0.42);
    return rx * rx + ry * ry <= 1;
  }

  private updateRivalFx(dt: number) {
    const p = this.player;
    for (const w of this.warnings) w.life -= dt;
    this.warnings = this.warnings.filter((w) => w.life > 0);
    for (const b of this.bubbles) b.life -= dt;
    this.bubbles = this.bubbles.filter((b) => b.life > 0);
    for (const l of this.limbs) l.life -= dt;
    this.limbs = this.limbs.filter((l) => l.life > 0);
    for (const d of this.domes) d.life -= dt;
    this.domes = this.domes.filter((d) => d.life > 0);
    for (const pl of this.pillars) pl.life -= dt;
    this.pillars = this.pillars.filter((pl) => pl.life > 0);
    for (const st of this.streaks) st.life -= dt;
    this.streaks = this.streaks.filter((st) => st.life > 0);
    for (const c of this.cracks) c.life -= dt;
    this.cracks = this.cracks.filter((c) => c.life > 0);
    for (const v of this.vortexes) {
      v.life -= dt;
      const dx = v.x - p.x;
      const dy = v.y - p.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d < v.r + 30) {
        const pull = (1 - d / (v.r + 30)) * 130;
        p.x = clamp(p.x + (dx / d) * pull * dt, A.x + p.r, AR - p.r);
        p.y = clamp(p.y + (dy / d) * pull * dt, A.y + p.r, AB - p.r);
      }
      if (Math.random() < 0.5) {
        const ang = rand(0, TAU);
        this.addP(v.x + Math.cos(ang) * v.r, v.y + Math.sin(ang) * v.r, -Math.cos(ang) * 45, -Math.sin(ang) * 45, 0.35, pick(["#c026ff", "#4a1d9e"]), 2, 1);
      }
      if (v.life <= 0) {
        this.effects.push({ t: "ring", x: v.x, y: v.y, r: 4, max: 48, life: 0.35, dur: 0.35, color: "#c026ff" });
        for (let i = 0; i < 18; i++) {
          const ang = rand(0, TAU);
          this.addP(v.x, v.y, Math.cos(ang) * rand(40, 140), Math.sin(ang) * rand(40, 140), 0.45, pick(["#c026ff", "#2a2333", "#ffffff"]), 2, 2);
        }
        if (near(p.x, p.y, v.x, v.y, 48)) this.hurtPlayer(v.dmg);
        this.shake = Math.max(this.shake, 4);
      }
    }
    this.vortexes = this.vortexes.filter((v) => v.life > 0);
    for (const o of this.orbs) {
      o.life -= dt;
      const dx = p.x - o.x;
      const dy = p.y - o.y;
      const d = Math.hypot(dx, dy) || 1;
      o.vx += (dx / d) * 26 * dt;
      o.vy += (dy / d) * 26 * dt;
      o.x += o.vx * dt;
      o.y += o.vy * dt;
      o.tick -= dt;
      if (o.tick <= 0) {
        o.tick = 0.75;
        this.fireEShot(o.x, o.y, Math.PI / 2 + rand(-0.5, 0.5), 130, o.dmg, "#ffe14a", 2);
        this.sfx.play("vari");
      }
      if (Math.random() < 0.4) this.addP(o.x + rand(-10, 10), o.y + rand(-10, 10), rand(-10, 10), rand(-30, -10), 0.4, pick(["#3a3f4f", "#7dfcff"]), 2, 1);
      if (o.life <= 0) {
        this.effects.push({ t: "ring", x: o.x, y: o.y, r: 4, max: 30, life: 0.3, dur: 0.3, color: "#7dfcff" });
        this.burst(o.x, o.y, "#7dfcff", 12, 70);
      }
    }
    this.orbs = this.orbs.filter((o) => o.life > 0);
    for (const sh of this.shocks) {
      sh.life -= dt;
      sh.r = sh.max * (1 - sh.life / sh.dur);
      if (!sh.hit && Math.abs(Math.hypot(p.x - sh.x, p.y - sh.y) - sh.r) < 10) {
        sh.hit = true;
        this.hurtPlayer(sh.dmg);
      }
    }
    this.shocks = this.shocks.filter((sh) => sh.life > 0);

    function near(px: number, py: number, x: number, y: number, radius: number) {
      return Math.hypot(px - x, py - y) < radius + 5;
    }
  }

  /* ------------------------------ Rival rendering ------------------------------ */

  private pixelCapsule(x1: number, y1: number, x2: number, y2: number, radius: number, color: string) {
    const ctx = this.ctx;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / Math.max(1, radius)));
    ctx.fillStyle = color;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = Math.round(x1 + dx * t);
      const y = Math.round(y1 + dy * t);
      ctx.fillRect(x - radius, y - radius, radius * 2 + 1, radius * 2 + 1);
    }
  }

  private pixelArc(x: number, y: number, r: number, a0: number, a1: number, color: string, size = 2) {
    const ctx = this.ctx;
    ctx.fillStyle = color;
    const n = Math.max(8, Math.floor((Math.abs(a1 - a0) * r) / (size + 0.6)));
    for (let i = 0; i <= n; i++) {
      const ang = a0 + ((a1 - a0) * i) / n;
      ctx.fillRect(Math.round(x + Math.cos(ang) * r - size / 2), Math.round(y + Math.sin(ang) * r - size / 2), size, size);
    }
  }

  /** Flat ground dome (Law's ROOM) drawn as an ellipse ring with a faint grid. */
  private pixelDome(x: number, y: number, r: number, color: string) {
    const ry = r * 0.42;
    this.pixelArc(x, y, r, 0, TAU, color, 1);
    this.pixelArc(x, y, r * 0.66, 0, TAU, color, 1);
    for (let gx = -r; gx <= r; gx += 14) {
      const lift = Math.sqrt(Math.max(0, 1 - (gx / r) ** 2)) * ry;
      this.pixelLine(x + gx, y - lift, x + gx, y + lift, color, 1, 4);
    }
  }

  /** Jagged lightning streak between two points. */
  private bolt(x1: number, y1: number, x2: number, y2: number, color: string) {
    const n = 8;
    let px = x1;
    let py = y1;
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      const nx = x1 + (x2 - x1) * t + (i < n ? rand(-9, 9) : 0);
      const ny = y1 + (y2 - y1) * t + (i < n ? rand(-9, 9) : 0);
      this.pixelLine(px, py, nx, ny, color, 2, 1);
      this.pixelLine(px, py, nx, ny, "#ffffff", 1, 1);
      px = nx;
      py = ny;
    }
  }

  private drawRivalTelegraphs() {
    const ctx = this.ctx;
    for (const w of this.warnings) {
      const pulse = 0.35 + 0.45 * (1 - w.life / w.max) + 0.15 * Math.sin(this.time * 22);
      ctx.globalAlpha = Math.min(0.95, pulse);
      const len = 330;
      switch (w.kind) {
        case "line":
          this.pixelLine(w.x, w.y, w.x + Math.cos(w.a) * len, w.y + Math.sin(w.a) * len, w.color, 1, 5);
          break;
        case "cone":
          for (let i = -2; i <= 2; i++) {
            const ang = w.a + i * 0.22;
            this.pixelLine(w.x, w.y, w.x + Math.cos(ang) * len * 0.6, w.y + Math.sin(ang) * len * 0.6, w.color, 1, 6);
          }
          break;
        case "arc":
          this.pixelArc(w.x, w.y, w.r, w.a - 1.1, w.a + 1.1, w.color, 2);
          break;
        case "ring":
          this.pixelCircle(w.x, w.y, w.r, w.color, 1);
          break;
        case "dome":
          this.pixelDome(w.x, w.y, w.r, w.color);
          break;
        case "zone":
          this.pixelCircle(w.x, w.y, w.r, w.color, 1);
          this.pixelCircle(w.x, w.y, w.r * 0.55, w.color, 1);
          break;
        case "vortex":
          for (let i = 0; i < 3; i++) this.pixelArc(w.x, w.y, w.r - i * 8, this.time * 3 + i, this.time * 3 + i + 5, w.color, 1);
          break;
        case "fist":
          this.pixelCircle(w.x, w.y, w.r, w.color, 2);
          this.pixelCircle(w.x, w.y, w.r * 0.6, "#ffffff", 1);
          break;
        case "palm":
          this.pixelCircle(w.x + Math.cos(w.a) * 12, w.y + Math.sin(w.a) * 12, w.r, w.color, 1);
          break;
      }
      ctx.globalAlpha = 1;
    }
  }

  private drawRivalFx() {
    const ctx = this.ctx;
    // Stretching limbs: extend out, then snap back.
    for (const l of this.limbs) {
      const t = l.life / l.max;
      const reach = t > 0.5 ? (1 - t) * 2 : t * 2;
      const x2 = l.x1 + (l.x2 - l.x1) * reach;
      const y2 = l.y1 + (l.y2 - l.y1) * reach;
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = 0.5;
      this.pixelCapsule(l.x1, l.y1, x2, y2, l.r + 1, l.color);
      ctx.globalAlpha = 1;
      this.pixelCapsule(l.x1, l.y1, x2, y2, Math.max(1, l.r - 2), "#ffffff");
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = l.color;
      ctx.fillRect(Math.round(x2 - 3), Math.round(y2 - 3), 7, 7);
    }
    for (const d of this.domes) {
      const fade = Math.min(1, d.life / 1.2);
      ctx.globalAlpha = 0.4 * fade;
      this.pixelDome(d.x, d.y, d.r, "#22d3ee");
      ctx.globalAlpha = 0.14 * fade;
      ctx.fillStyle = "#22d3ee";
      ctx.fillRect(Math.round(d.x - d.r), Math.round(d.y - d.r * 0.42), Math.round(d.r * 2), Math.round(d.r * 0.84));
      ctx.globalAlpha = 1;
    }
    for (const v of this.vortexes) {
      const fade = Math.min(1, v.life / 0.6);
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = 0.5 * fade;
      for (let i = 0; i < 3; i++) this.pixelArc(v.x, v.y, v.r - i * 9, this.time * 4 + i * 2, this.time * 4 + i * 2 + 4.4, "#c026ff", 2);
      ctx.globalAlpha = 0.85 * fade;
      ctx.fillStyle = "#1b0d33";
      ctx.fillRect(Math.round(v.x - 8), Math.round(v.y - 8), 17, 17);
      ctx.fillStyle = "#000000";
      ctx.fillRect(Math.round(v.x - 5), Math.round(v.y - 5), 11, 11);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
    }
    for (const o of this.orbs) {
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = 0.35 + 0.15 * Math.sin(this.time * 12);
      this.pixelCircle(o.x, o.y, 13, "#3a3f4f", 2);
      ctx.globalAlpha = 0.8;
      ctx.fillStyle = "#1b1f2e";
      ctx.fillRect(Math.round(o.x - 7), Math.round(o.y - 7), 15, 15);
      ctx.fillStyle = "#7dfcff";
      ctx.fillRect(Math.round(o.x - 2), Math.round(o.y - 2), 5, 5);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
    }
    for (const pl of this.pillars) {
      const t = pl.life / pl.max;
      const w = Math.round(9 + Math.sin(this.time * 40) * 2);
      const top = A.y - 6;
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = 0.3 * t;
      ctx.fillStyle = "#7dfcff";
      ctx.fillRect(Math.round(pl.x - w), top, w * 2, Math.round(pl.y - top));
      ctx.globalAlpha = 0.8 * t;
      ctx.fillStyle = "#00e5ff";
      ctx.fillRect(Math.round(pl.x - w / 2), top, w, Math.round(pl.y - top));
      ctx.globalAlpha = t;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(Math.round(pl.x - 2), top, 4, Math.round(pl.y - top));
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
    }
    for (const c of this.cracks) {
      const t = c.life / c.max;
      ctx.globalAlpha = Math.min(1, t * 1.6);
      for (const line of c.segs) {
        for (let i = 1; i < line.length; i++) {
          this.pixelLine(line[i - 1][0], line[i - 1][1], line[i][0], line[i][1], "#ffffff", 2, 1);
        }
      }
      ctx.globalAlpha = 1;
    }
    for (const st of this.streaks) {
      ctx.globalAlpha = Math.min(0.75, st.life / st.max + 0.25);
      this.pixelLine(st.x, st.y, st.x + Math.cos(st.a) * 26, st.y + Math.sin(st.a) * 26, st.color, 3, 2);
      ctx.globalAlpha = 1;
    }
    for (const sh of this.shocks) {
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = Math.max(0, sh.life / sh.dur);
      this.pixelCircle(sh.x, sh.y, sh.r, "#ffffff", 2);
      this.pixelCircle(sh.x, sh.y, Math.max(1, sh.r - 6), "#c026ff", 2);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
    }
  }

  /** Rival-only details: aura props, phase-2 tells and the floating HP bar. */
  private drawRivalExtras(e: Enemy) {
    const ctx = this.ctx;
    const r = e.rival!;
    const x = Math.round(e.x);
    const y = Math.round(e.y);
    const two = e.phase >= 2;
    if (r.id === "enel") {
      // Four Tomoe drums fanned out behind his back, above and to the sides.
      for (let i = 0; i < 4; i++) {
        const ang = -Math.PI * 0.78 + (i - 1.5) * 0.32;
        const dx = x + Math.cos(ang) * 13;
        const dy = y + Math.sin(ang) * 13;
        ctx.fillStyle = "#8a6b1a";
        ctx.fillRect(Math.round(dx - 4), Math.round(dy - 4), 9, 9);
        ctx.fillStyle = "#c9a227";
        ctx.fillRect(Math.round(dx - 4), Math.round(dy - 4), 9, 1);
        ctx.fillStyle = "#f2d24d";
        ctx.fillRect(Math.round(dx - 3), Math.round(dy - 2), 7, 5);
        ctx.fillStyle = "#7dfcff";
        ctx.fillRect(Math.round(dx - 1), Math.round(dy - 1), 3, 3);
      }
    }
    if (r.id === "law") {
      const flip = Math.cos(e.facing) < 0 ? -1 : 1;
      this.pixelLine(x - 2 * flip, y - 12, x + 13 * flip, y + 2, "#dfe6f0", 2, 1);
      ctx.fillStyle = "#c9a227";
      ctx.fillRect(Math.round(x - 3 * flip), Math.round(y - 13), 3, 3);
    }
    if (r.id === "teach") {
      for (let i = 0; i < 4; i++) {
        const ang = (i / 4) * TAU + this.time * 1.6;
        const dx = x + Math.cos(ang) * (e.r + 7 + Math.sin(this.time * 3 + i) * 2);
        const dy = y + Math.sin(ang) * (e.r + 5);
        ctx.fillStyle = i % 2 ? "#4a1d9e" : "#2a2333";
        ctx.fillRect(Math.round(dx - 2), Math.round(dy - 2), 5, 5);
      }
    }
    if (r.id === "luffy" && two) {
      for (let i = 0; i < 2; i++) {
        if (Math.random() < 0.6) {
          const sx = x + rand(-9, 9);
          this.addP(sx, y - 8, rand(-6, 6), rand(-40, -18), 0.5, "#ffffff", 3, 1);
        }
      }
    }
    if (r.id === "sanji") {
      if (Math.random() < 0.25) this.addP(x + 4, y - 10, rand(-4, 4), rand(-16, -6), 0.7, "#9aa4b8", 1, 1);
      if (two) {
        const bob = Math.sin(this.time * 6) > 0 ? -1 : 0;
        ctx.fillStyle = "#ff3355";
        ctx.fillRect(x - 5, y - 16 + bob, 3, 3);
        ctx.fillRect(x + 2, y - 16 + bob, 3, 3);
        ctx.fillRect(x - 2, y - 14 + bob, 4, 2);
        this.pixelLine(x, y + e.r, x + Math.cos(Math.PI / 2) * 4, y + e.r + 10, "#ff7a2f", 3, 1);
      }
    }
    if (e.beamT > 0) {
      ctx.globalCompositeOperation = "lighter";
      for (let i = 0; i < 3; i++) {
        this.pixelArc(x, y, 14 + i * 5, this.time * 9 + i * 2, this.time * 9 + i * 2 + 4.6, i === 0 ? "#ffffff" : "#7dffcf", 2);
      }
      ctx.globalCompositeOperation = "source-over";
    }
    // Compact floating HP bar with a thin border, wider than the plain enemy bar.
    const w = 30;
    ctx.fillStyle = "#0a0b10";
    ctx.fillRect(x - w / 2 - 1, y - e.r - 11, w + 2, 5);
    ctx.fillStyle = two ? "#ffcc33" : r.color;
    ctx.fillRect(x - w / 2, y - e.r - 10, Math.ceil(w * Math.max(0, e.hp / e.maxHp)), 3);
    if (e.shieldHp > 0.5) {
      ctx.fillStyle = "#4dff88";
      ctx.fillRect(x - w / 2, y - e.r - 12, Math.ceil(w * Math.min(1, e.shieldHp / (e.maxHp * 0.3 + 2))), 1);
    }
  }

  private drawBubbles() {
    for (const b of this.bubbles) {
      const text = b.text;
      const w = measurePixelText(text, 7) + 10;
      const bx = clamp(Math.round(b.e.x - w / 2), A.x + 2, AR - w - 2);
      const by = Math.round(b.e.y + b.dy - 8);
      const alpha = Math.min(1, b.life / 0.3);
      this.ctx.globalAlpha = alpha;
      this.ctx.fillStyle = "#0a0c14";
      this.ctx.fillRect(bx - 1, by - 1, w + 2, 16);
      this.ctx.fillStyle = b.color;
      this.ctx.fillRect(bx, by, w, 14);
      this.ctx.fillStyle = "#f4f7ff";
      this.ctx.fillRect(bx + 1, by + 1, w - 2, 12);
      this.ctx.fillStyle = b.color;
      this.ctx.fillRect(Math.round(b.e.x) - 1, by + 14, 3, 3);
      drawPixelText(this.ctx, text, bx + 5, by + 4, "#10131c", 7);
      this.ctx.globalAlpha = 1;
    }
  }

  private drawBanner() {
    const b = this.banner;
    if (!b) return;
    const ctx = this.ctx;
    const t = b.max - b.t;
    const alpha = Math.min(1, b.t * 2.5, t * 6);
    ctx.globalAlpha = alpha;
    const y = A.y + 62;
    // Runs the full width of the screen, past the arena on both sides.
    const x0 = -this.view.ox;
    const w = this.view.w;
    ctx.fillStyle = "rgba(6,7,12,0.88)";
    ctx.fillRect(x0, y, w, 46);
    if (b.color === "#ff3355") {
      ctx.fillStyle = "rgba(255,51,85,0.25)";
      for (let x = x0 - 20 + ((this.time * 40) % 20); x < x0 + w; x += 20) {
        ctx.fillRect(Math.round(x), y, 8, 3);
        ctx.fillRect(Math.round(x) + 6, y + 43, 8, 3);
      }
    }
    ctx.fillStyle = b.color;
    ctx.fillRect(x0, y, w, 1);
    ctx.fillRect(x0, y + 45, w, 1);
    const slide = Math.max(0, 1 - t * 5) * 40;
    const flicker = b.color === "#ff3355" && Math.floor(this.time * 8) % 2 === 0 ? "#ffffff" : b.color;
    this.text(b.text, W / 2 - slide, y + 8, flicker, 18, "center");
    this.text(b.sub, W / 2 + slide, y + 31, "#c8d0e0", 7, "center");
    ctx.globalAlpha = 1;
  }
}

import { Music, Sfx, type SfxName } from "./audio";
import { CHARACTERS, H, RARITY, STAGES, STAGE_BY_ID, UPGRADES, W, WAVES_PER_STAGE, WEAPONS, WEAPON_BY_ID } from "./data";
import {
  characterSprite,
  crateSprite,
  enemySprite,
  hazardSprite,
  iconSprite,
  pickupSprite,
  turretSprite,
  weaponMeta,
  weaponSprite,
} from "./sprites";
import type {
  CharacterId,
  DamageKind,
  EnemyKind,
  GameSnapshot,
  GameStatus,
  Hazard,
  HazardKind,
  Rarity,
  StageDef,
  StageId,
  Turret,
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
const BTN: Record<"mute" | "pause" | "full", { x: number; y: number }> = {
  mute: { x: 426, y: 7 },
  pause: { x: 443, y: 7 },
  full: { x: 460, y: 7 },
};
const BTN_SIZE = 14;
const BLOCKABLE = new Set<DamageKind>(["basic", "cryo", "fire", "saw"]);
const FONT = 'ui-monospace, "Courier New", monospace';
const TAU = Math.PI * 2;

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const pick = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)];
/** Converts "#rrggbb" to an rgba() string with the given alpha. */
function hexAlpha(hex: string, alpha: number) {
  const h = hex.replace("#", "");
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${Math.max(0, Math.min(1, alpha))})`;
}

/** Per-archetype hazard tuning: size, toughness and lifetime. */
const HAZARD_SPEC: Record<
  HazardKind,
  { r: number; hp: number; life: number; solid: boolean }
> = {
  barrel: { r: 6, hp: 2, life: 0, solid: false },
  icepillar: { r: 7, hp: 5, life: 0, solid: true },
  icicle: { r: 4, hp: 1, life: 0, solid: false },
  vent: { r: 9, hp: 99, life: 0, solid: false },
  toxic: { r: 13, hp: 99, life: 0, solid: false },
  glass: { r: 7, hp: 3, life: 0, solid: true },
  gust: { r: 1, hp: 0, life: 0, solid: false },
  well: { r: 1, hp: 0, life: 0, solid: false },
};
function angDiff(a: number, b: number) {
  let d = a - b;
  while (d > Math.PI) d -= TAU;
  while (d < -Math.PI) d += TAU;
  return d;
}
function readStore(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function writeStore(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* storage unavailable */
  }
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
  faceX: number; faceY: number; ghostT: number;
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
  burn: number; burnDps: number; dotAcc: number; dotT: number;
  kx: number; ky: number; strafe: number; fuse: number; dist: number;
  phase: number; summonCd: number; beamA: number; beamT: number; beamDir: number;
  spiralN: number; spiralT: number; spiralA: number; pattern: number;
  shieldHp: number; contactCd: number; tpCd: number; dashT: number;
  links: Enemy[]; dead: boolean;
}

type ShotKind =
  | "bullet" | "pellet" | "plasma" | "shard" | "flame" | "saw" | "rocket"
  | "orb" | "reflect" | "drone"
  | "disc"    // boomerang: flies out, then curves home
  | "grenade" // cluster mortar shell
  | "mini"    // cluster bomblet that bounces
  | "mirror"  // ricocheting laser
  | "blob"    // acid glob that leaves a puddle
  | "arrow"   // singularity bow bolt
  | "star"    // homing star-shard
  | "hammer"; // gravity hammer shockwave wavefront

interface Shot {
  kind: ShotKind; x: number; y: number; vx: number; vy: number; r: number;
  life: number; max: number; dmg: number; dk: DamageKind; pierce: number; bounces: number;
  hit: Map<number, number>; crit: boolean; critMul: number; knock: number; color: string;
  spin: number; dead: boolean;
  /** Boomerang phase: 1 = outbound, -1 = returning to the player. */
  phase?: number;
  /** travelled distance, used by boomerang + homing shots. */
  dist?: number;
  /** charge time for bow-type shots. */
  charge?: number;
}

interface EShot { x: number; y: number; vx: number; vy: number; r: number; life: number; dmg: number; color: string; dead: boolean }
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
interface Ghost { x: number; y: number; life: number; flip: boolean }
interface Drone { x: number; y: number; t: number; cd: number; ang: number }
interface Banner { text: string; sub: string; color: string; t: number; max: number }
interface Lamp { x: number; y: number; color: string; ph: number }
interface Mote { x: number; y: number; s: number; v: number }

export interface EngineCallbacks {
  onSnapshot: (s: GameSnapshot) => void;
  onFullscreen: () => void;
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
};

const baseStats = (): Stats => ({ rate: 1, dmg: 1, pierce: 0, twin: 0, vamp: 0, cd: 1, speed: 1, crit: 0, ammo: 1, magnet: 1 });
const baseLevels = () => Object.fromEntries(UPGRADES.map((u) => [u.id, 0])) as Record<UpgradeId, number>;

/* ------------------------------------------------------------------ */
/* Engine                                                              */
/* ------------------------------------------------------------------ */

export class Engine {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly cb: EngineCallbacks;
  private readonly sfx: Sfx;
  private readonly music: Music;

  private status: GameStatus = "menu";
  private character: CharacterId;
  private player: Player;
  private stats: Stats = baseStats();
  private levels = baseLevels();
  private inv: Record<WeaponId, InvSlot>;
  private current: WeaponId = "pistol";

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
  private ghosts: Ghost[] = [];
  private drone: Drone | null = null;
  private choices: UpgradeChoice[] = [];
  private banner: Banner | null = null;

  private score = 0;
  private best = Number(readStore("xywar-best") ?? 0) || 0;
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
  private smgSide = 1;
  private nextId = 1;
  private emitTimer = 0;
  private bossName = "OMEGA WARDEN";
  private stage: StageId = "foundry";
  private endless = false;
  private hazards: Hazard[] = [];
  private turrets: Turret[] = [];
  private unlocked: StageId[] = ["foundry"];
  private stageCleared = false;
  /** Slow field from Nova's Time Field. */
  private timeField = { x: 0, y: 0, r: 0, t: 0 };
  /** Aegis Barrier Wall: vertical span that blocks enemy shots. */
  private barrier = { x1: 0, x2: 0, y: 0, t: 0 };
  private bioBurst = 0;
  private orbital = { x: 0, y: 0, t: -1, phase: 0 };
  private windPhase = 0;
  private lightning = 0;
  private floorSeed = 0;

  private keys = new Set<string>();
  private mouse = { x: W / 2, y: H / 2, down: false, active: false, moveAt: -99 };
  private touchMove = { x: 0, y: 0 };
  private aimStick = { x: 0, y: -1, mag: 0, active: false };
  private touchFire = false;
  private touchActive = false;
  /** Touch devices get a compact bottom HUD so thumbs never cover it. */
  private touchHud = false;
  private unlockOff: (() => void) | null = null;
  private wheelAt = 0;
  private pressedBtn: keyof typeof BTN | null = null;

  private raf = 0;
  private last = performance.now();
  private destroyed = false;

  private deepLayer!: HTMLCanvasElement;
  private floorLayer!: HTMLCanvasElement;
  private vignette: HTMLCanvasElement;
  private lamps: Lamp[] = [];
  private motes: Mote[] = [];
  private parallax: HTMLCanvasElement[] = [];
  private stageKey: StageId | null = null;

  constructor(canvas: HTMLCanvasElement, cb: EngineCallbacks) {
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D unavailable");
    this.canvas = canvas;
    this.ctx = ctx;
    this.cb = cb;
    canvas.width = W;
    canvas.height = H;
    ctx.imageSmoothingEnabled = false;
    this.touchHud =
      typeof window.matchMedia === "function" && window.matchMedia("(any-pointer: coarse)").matches;

    this.sfx = new Sfx(readStore("xywar-sound") !== "off");
    const savedChar = readStore("xywar-char") as CharacterId | null;
    this.character = savedChar && CHARACTERS[savedChar] ? savedChar : "vector";
    const savedStage = readStore("xywar-stage") as StageId | null;
    if (savedStage && STAGE_BY_ID[savedStage]) this.stage = savedStage;
    const savedUnlocked = readStore("xywar-unlocked");
    if (savedUnlocked === "all") this.unlocked = STAGES.map((s) => s.id);
    this.player = this.makePlayer();
    this.inv = this.makeInventory();
    this.music = new Music(readStore("xywar-music") !== "off");

    this.vignette = this.buildVignette();
    this.buildStageLayers();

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

    // Mobile browsers only allow audio to start inside a user gesture, so
    // unlock on the very first tap anywhere and block iOS pinch/zoom gestures.
    let done = false;
    const unlockOnce = () => {
      if (done) return;
      done = true;
      this.sfx.unlock();
      this.unlockOff?.();
      this.unlockOff = null;
    };
    const opts = { capture: true, passive: true } as AddEventListenerOptions;
    const stopGesture = (e: Event) => e.preventDefault();
    document.addEventListener("pointerdown", unlockOnce, opts);
    document.addEventListener("touchstart", unlockOnce, opts);
    document.addEventListener("gesturestart", stopGesture);
    this.unlockOff = () => {
      document.removeEventListener("pointerdown", unlockOnce, opts);
      document.removeEventListener("touchstart", unlockOnce, opts);
      document.removeEventListener("gesturestart", stopGesture);
    };

    this.emit();
    this.raf = requestAnimationFrame(this.loop);
  }

  /* ------------------------------ Public API ------------------------------ */

  /** Clears every battle system so restarts and stage swaps start from zero. */
  private resetBattle() {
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
    this.ghosts = [];
    this.hazards = [];
    this.turrets = [];
    this.drone = null;
    this.choices = [];
    this.banner = null;
    this.timeField = { x: 0, y: 0, r: 0, t: 0 };
    this.barrier = { x1: 0, x2: 0, y: 0, t: 0 };
    this.orbital = { x: 0, y: 0, t: -1, phase: 0 };
    this.bioBurst = 0;
    this.lightning = 0;
    this.windPhase = 0;
    this.score = 0;
    this.wave = 1;
    this.kills = 0;
    this.streak = 0;
    this.comboTimer = 0;
    this.maxCombo = 0;
    this.newBest = false;
    this.stageCleared = false;
    this.elapsed = 0;
    this.shake = 0;
    this.hitstop = 0;
    this.hurtFlash = 0;
    this.fireCd = 0;
    this.railCharge = -1;
    this.stats = baseStats();
    this.levels = baseLevels();
    this.player = this.makePlayer();
    this.inv = this.makeInventory();
    this.current = "pistol";
    this.clearInputs();
    this.buildStageLayers();
    this.spawnStageHazards();
  }

  /** Campaign start: five waves then the stage boss. */
  start = () => {
    this.sfx.unlock();
    this.endless = false;
    this.resetBattle();
    this.setupWave();
    this.status = "playing";
    this.last = performance.now();
    this.music.setStage(this.stage);
    this.sfx.play("upgrade");
    this.emit();
  };

  /** Endless Mode: never-ending waves with a random boss every fifth. */
  startEndless = () => {
    this.sfx.unlock();
    this.endless = true;
    this.resetBattle();
    this.setupWave();
    this.status = "playing";
    this.last = performance.now();
    this.music.setStage(this.stage);
    this.sfx.play("upgrade");
    this.emit();
  };

  setStage = (id: StageId) => {
    this.stage = id;
    writeStore("xywar-stage", id);
    // Layers rebuild whenever the menu is not mid-run.
    if (this.status !== "playing" && this.status !== "upgrade") this.buildStageLayers();
    this.sfx.play("select");
    this.emit();
  };

  toggleEndless = () => {
    this.endless = !this.endless;
    this.sfx.play("select");
    this.emit();
  };

  nextStage = () => {
    if (this.endless) return;
    const i = STAGES.findIndex((s) => s.id === this.stage);
    const next = STAGES[(i + 1) % STAGES.length].id;
    this.stage = next;
    writeStore("xywar-stage", next);
    this.resetBattle();
    this.setupWave();
    this.status = "playing";
    this.last = performance.now();
    this.music.setStage(next);
    this.emit();
  };

  /** Dev/testing helper: expose every stage without playing through the campaign. */
  unlockAllStages = (on: boolean) => {
    this.unlocked = on ? STAGES.map((s) => s.id) : ["foundry"];
    writeStore("xywar-unlocked", on ? "all" : "foundry");
    this.sfx.play("select");
    this.emit();
  };

  toggleMusic = () => {
    this.music.toggle();
    writeStore("xywar-music", this.music.on ? "on" : "off");
    this.emit();
  };

  setCharacter = (id: CharacterId) => {
    if (this.status === "playing" || this.status === "upgrade") return;
    this.character = id;
    writeStore("xywar-char", id);
    if (this.status === "menu") this.player = this.makePlayer();
    this.sfx.play("select");
    this.emit();
  };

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

  quitToMenu = () => {
    this.status = "menu";
    this.enemies = [];
    this.shots = [];
    this.eShots = [];
    this.pickups = [];
    this.crates = [];
    this.holes = [];
    this.effects = [];
    this.particles = [];
    this.texts = [];
    this.decals = [];
    this.ghosts = [];
    this.drone = null;
    this.banner = null;
    this.player = this.makePlayer();
    this.clearInputs();
    this.emit();
  };

  toggleSound = () => {
    this.sfx.setEnabled(!this.sfx.enabled);
    writeStore("xywar-sound", this.sfx.enabled ? "on" : "off");
    this.sfx.play("select");
    this.emit();
  };

  chooseUpgrade = (index: number) => {
    if (this.status !== "upgrade") return;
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
    if (len > 0.05) {
      this.touchActive = true;
      this.touchHud = true;
    }
  };

  /** Right stick: sets the aim direction and auto-fires while pushed. */
  setTouchAim = (x: number, y: number) => {
    const len = Math.hypot(x, y);
    this.aimStick.x = x;
    this.aimStick.y = y;
    this.aimStick.mag = len;
    this.aimStick.active = len > 0.02;
    if (this.aimStick.active) {
      this.touchActive = true;
      this.touchHud = true;
      this.sfx.unlock();
    }
  };

  setTouchFire = (on: boolean) => {
    this.touchFire = on;
    this.touchActive = true;
    if (on) this.sfx.unlock();
  };

  triggerAbility = () => this.useAbility();
  cycleWeapon = (dir: number) => this.cycle(dir);

  destroy = () => {
    this.destroyed = true;
    cancelAnimationFrame(this.raf);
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
    this.unlockOff?.();
    this.unlockOff = null;
    this.sfx.close();
    this.music.close();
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
      shieldDelay: 0, kick: 0, moving: false, walk: 0, faceX: 0, faceY: -1, ghostT: 0,
    };
  }

  private makeInventory() {
    const inv = {} as Record<WeaponId, InvSlot>;
    for (const w of WEAPONS) inv[w.id] = { owned: w.id === "pistol", ammo: 0, tier: 1, heat: 0, overheated: false };
    return inv;
  }

  private maxAmmo(id: WeaponId) {
    const w = WEAPON_BY_ID[id];
    if (!w.ammo) return 0;
    return Math.round(w.ammo * this.stats.ammo * (1 + 0.25 * (this.inv[id].tier - 1)));
  }

  private setupWave() {
    const boss = !this.endless && this.wave === WAVES_PER_STAGE
      ? true
      : this.wave % WAVES_PER_STAGE === 0;
    this.toSpawn = boss ? 3 + Math.floor(this.wave / 2) : Math.round(7 + this.wave * 2.3);
    this.spawned = 0;
    this.spawnTimer = 1.3;
    this.bossPending = boss ? 2.6 : -1;
    this.clearTimer = -1;
    this.eShots = [];
    if (boss) {
      this.bossName = this.endless
        ? pick(["OMEGA WARDEN", "IRON HYDRA", "NULL TITAN", "CRIMSON ENGINE", STAGE_BY_ID[this.stage].bossName])
        : STAGE_BY_ID[this.stage].bossName;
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
      this.setBanner(`WAVE ${this.wave}`, tips[(this.wave - 1) % tips.length], "#4ff0ff", 2);
    }
    const crateCount = 1 + (this.wave % 2 === 0 ? 1 : 0) + (this.wave > 6 ? 1 : 0);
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
      this.crates.push({ id: this.nextId++, x, y, r: 7, hp: 4 + this.wave * 0.4, flash: 0, dead: false });
      return;
    }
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
    if (code === "KeyN") this.toggleMusic();
    if (code === "KeyF") this.cb.onFullscreen();
    if ((code === "KeyP" || code === "Escape") && (this.status === "playing" || this.status === "paused")) {
      e.preventDefault();
      this.togglePause();
      return;
    }
    if (code === "Enter" && (this.status === "menu" || this.status === "gameover")) {
      e.preventDefault();
      this.start();
      return;
    }
    if (code === "Enter" && this.status === "stageclear") {
      e.preventDefault();
      this.nextStage();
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
    const slotKeys = [
      "Digit1", "Digit2", "Digit3", "Digit4", "Digit5", "Digit6", "Digit7", "Digit8", "Digit9",
      "Digit0", "Minus", "Equal", "Backquote", "BracketLeft", "BracketRight", "Semicolon",
      "Quote", "Comma", "Period", "Slash",
    ];
    const slot = slotKeys.indexOf(code);
    if (slot >= 0 && slot < WEAPONS.length) this.switchWeapon(WEAPONS[slot].id);
    this.keys.add(code);
  };

  private onKeyUp = (e: KeyboardEvent) => this.keys.delete(e.code);
  private onBlur = () => this.clearInputs();
  private onVisibility = () => {
    if (document.hidden && this.status === "playing") this.togglePause();
    // Mobile WebViews suspend audio while backgrounded; resume on return.
    if (!document.hidden) this.sfx.unlock();
  };
  private onContext = (e: Event) => e.preventDefault();

  private toCanvas(e: PointerEvent | WheelEvent) {
    const r = this.canvas.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
  }

  private buttonAt(x: number, y: number): keyof typeof BTN | null {
    if (this.status !== "playing" && this.status !== "paused") return null;
    for (const key of Object.keys(BTN) as (keyof typeof BTN)[]) {
      const b = BTN[key];
      if (x >= b.x - 2 && x <= b.x + BTN_SIZE + 2 && y >= b.y - 4 && y <= b.y + BTN_SIZE + 4) return key;
    }
    return null;
  }

  private onPointerMove = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    const p = this.toCanvas(e);
    this.mouse.x = p.x;
    this.mouse.y = p.y;
    this.mouse.active = true;
    this.mouse.moveAt = this.elapsed;
    this.touchActive = false;
  };

  private onPointerDown = (e: PointerEvent) => {
    this.sfx.unlock();
    const p = this.toCanvas(e);
    const btn = this.buttonAt(p.x, p.y);
    if (btn) {
      this.pressedBtn = btn;
      return;
    }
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
    if (this.pressedBtn) {
      const p = this.toCanvas(e);
      const btn = this.buttonAt(p.x, p.y);
      if (btn === this.pressedBtn) {
        if (btn === "mute") this.toggleSound();
        if (btn === "pause") this.togglePause();
        if (btn === "full") this.cb.onFullscreen();
      }
      this.pressedBtn = null;
    }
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
    this.touchFire = false;
    this.touchMove.x = 0;
    this.touchMove.y = 0;
    this.aimStick.x = 0;
    this.aimStick.y = -1;
    this.aimStick.mag = 0;
    this.aimStick.active = false;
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

  private loop = (now: number) => {
    if (this.destroyed) return;
    const dt = Math.min(0.033, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    this.time += dt;
    if (this.status === "playing") this.update(dt);
    this.music.tick();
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

    const firing =
      this.mouse.down ||
      this.touchFire ||
      (this.aimStick.active && this.aimStick.mag > 0.2) ||
      this.keys.has("KeyJ") ||
      this.keys.has("KeyK");
    if (firing) this.fire();
    this.updateRail(dt);

    this.updateSpawning(dt);
    this.updateEnemies(dt);
    this.updateShots(dt);
    this.updateEShots(dt);
    this.updateHoles(dt);
    this.updateHazards(dt);
    this.updateTurrets(dt);
    this.updateFields(dt);
    this.updateOrbital(dt);
    this.updateDrone(dt);
    this.updatePickups(dt);
    this.updateFx(dt);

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

  /* ------------------------------ Player ------------------------------ */

  private updatePlayer(dt: number) {
    const p = this.player;
    p.invuln = Math.max(0, p.invuln - dt);
    p.abilityCd = Math.max(0, p.abilityCd - dt);
    p.overdrive = Math.max(0, p.overdrive - dt);
    p.phase = Math.max(0, p.phase - dt);
    p.kick = Math.max(0, p.kick - dt * 30);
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
      p.x += mv.x * p.speed * dt;
      p.y += mv.y * p.speed * dt;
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

    // Aim — right stick first, then mouse, otherwise auto-aim (keyboard / d-pad).
    const usingMouse = this.mouse.active && !this.touchActive && (this.mouse.down || this.elapsed - this.mouse.moveAt < 2.5);
    if (this.aimStick.active && this.aimStick.mag > 0.18) {
      const raw = Math.atan2(this.aimStick.y, this.aimStick.x);
      const target = this.nearestEnemy(p.x, p.y, 250);
      if (target) {
        const diff = angDiff(Math.atan2(target.y - p.y, target.x - p.x), raw);
        // Gentle magnetism keeps thumb aiming accurate without taking over.
        p.aim = Math.abs(diff) < 0.42 ? raw + diff : raw;
      } else {
        p.aim = raw;
      }
    } else if (usingMouse) {
      p.aim = Math.atan2(this.mouse.y - (p.y + 1), this.mouse.x - p.x);
    } else {
      const t = this.nearestEnemy(p.x, p.y, 230);
      if (t) p.aim = Math.atan2(t.y - p.y, t.x - p.x);
      else if (p.moving) p.aim = Math.atan2(mv.y, mv.x);
    }
  }

  private useAbility() {
    if (this.status !== "playing") return;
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
    } else if (this.character === "titan") {
      // Ground Slam: leap forward then stun everything nearby.
      const mv = this.getMovement();
      const ang = Math.hypot(mv.x, mv.y) > 0.1 ? Math.atan2(mv.y, mv.x) : p.aim;
      p.dashX = Math.cos(ang);
      p.dashY = Math.sin(ang);
      p.dashT = 0.12;
      p.invuln = Math.max(p.invuln, 0.3);
      const sx = p.x + p.dashX * 22;
      const sy = p.y + p.dashY * 22;
      this.effects.push({ t: "ring", x: sx, y: sy, r: 4, max: 46, life: 0.3, dur: 0.3, color: "#ff9a4d" });
      for (let i = 0; i < 20; i++) {
        const a2 = (i / 20) * TAU;
        this.addP(sx, sy, Math.cos(a2) * 150, Math.sin(a2) * 150, 0.3, "#ffe6c4", 2, 3);
      }
      for (const e of this.enemies) {
        if (e.dead || e.spawnT > 0) continue;
        const d = Math.hypot(e.x - sx, e.y - sy);
        if (d > 46 + e.r) continue;
        const nd = d || 1;
        this.damageEnemy(e, 6 * this.stats.dmg, { dk: "shock", knock: 220, dirX: (e.x - sx) / nd, dirY: (e.y - sy) / nd });
        e.freeze = Math.max(e.freeze, 1.1);
        this.addText("STUN", e.x, e.y - e.r - 8, "#ffe14a", 6);
      }
      for (const b of this.eShots) if (Math.hypot(b.x - sx, b.y - sy) < 46) b.dead = true;
      this.shake = Math.max(this.shake, 4);
      this.sfx.play("explosion");
    } else if (this.character === "nova") {
      // Time Field: dome that slows enemies and their projectiles.
      this.timeField = { x: p.x, y: p.y, r: 62, t: 3.5 };
      this.effects.push({ t: "ring", x: p.x, y: p.y, r: 5, max: 62, life: 0.4, dur: 0.4, color: "#4fd8ff" });
      this.addText("TIME FIELD", p.x, p.y - 14, "#4fd8ff", 7);
      this.sfx.play("phase");
    } else if (this.character === "viper") {
      // Bio-Burst: toxic nova that poisons and weakens.
      this.bioBurst = 0.5;
      this.effects.push({ t: "ring", x: p.x, y: p.y, r: 5, max: 58, life: 0.45, dur: 0.45, color: "#7dff5c" });
      for (const e of this.enemies) {
        if (e.dead || e.spawnT > 0) continue;
        const d = Math.hypot(e.x - p.x, e.y - p.y);
        if (d > 58 + e.r) continue;
        e.burn = 3;
        e.burnDps = 3.2;
        e.slow = 1.5;
        this.damageEnemy(e, 4 * this.stats.dmg, { dk: "acid", knock: 60, dirX: (e.x - p.x) / (d || 1), dirY: (e.y - p.y) / (d || 1) });
      }
      for (let i = 0; i < 22; i++) {
        const a2 = (i / 22) * TAU;
        this.addP(p.x, p.y, Math.cos(a2) * 120, Math.sin(a2) * 120, 0.5, "#a8ff3d", 2, 3);
      }
      this.sfx.play("freeze");
    } else {
      p.phase = 2;
      p.nextCrit = true;
      this.burst(p.x, p.y, "#b48cff", 14, 45);
      this.addText("PHASE", p.x, p.y - 14, "#d2b8ff", 7);
      this.sfx.play("phase");
    }
    if (this.character === "aegis") {
      // Barrier Wall: horizontal energy wall in front of the player.
      const y = clamp(p.y, A.y + 20, AB - 20);
      this.barrier = { x1: A.x, x2: AR, y, t: 4 };
      this.addText("BARRIER UP", p.x, p.y - 14, "#ffd34d", 7);
      this.sfx.play("weapon");
    }
    p.abilityCd = cd;
    p.abilityMax = cd;
  }

  private updateFields(dt: number) {
    if (this.timeField.t > 0) {
      this.timeField.t -= dt;
      const f = this.timeField;
      for (const e of this.enemies) {
        if (e.dead || e.spawnT > 0) continue;
        if (Math.hypot(e.x - f.x, e.y - f.y) < f.r) e.slow = Math.max(e.slow, 0.2);
      }
      for (const b of this.eShots) {
        if (Math.hypot(b.x - f.x, b.y - f.y) < f.r) {
          b.x -= b.vx * dt * 0.45;
          b.y -= b.vy * dt * 0.45;
        }
      }
      if (Math.random() < 0.3) {
        const a = rand(0, TAU);
        this.addP(f.x + Math.cos(a) * f.r, f.y + Math.sin(a) * f.r, 0, -14, 0.5, "#4fd8ff", 1, 0);
      }
    }
    if (this.barrier.t > 0) {
      this.barrier.t -= dt;
      if (Math.random() < 0.4) {
        this.addP(rand(A.x + 8, AR - 8), this.barrier.y, 0, rand(-6, 6), 0.4, "#ffd34d", 1, 0);
      }
    }
    if (this.bioBurst > 0) this.bioBurst -= dt;
  }

  /** Blocks enemy fire at the Barrier Wall while the player's shots pass. */
  private updateOrbital(dt: number) {
    const o = this.orbital;
    if (o.t < 0) return;
    o.t -= dt;
    if (o.phase === 0) {
      if (o.t <= 0) {
        o.phase = 1;
        o.t = 1.1;
        this.shake = Math.max(this.shake, 6);
        this.hitstop = Math.max(this.hitstop, 0.03);
        this.sfx.play("rail");
      }
      return;
    }
    // X and Y beams: diagonal cross through the marked point.
    const dmg = WEAPON_BY_ID.orbital.damage * this.stats.dmg * (1 + 0.25 * (this.inv.orbital.tier - 1));
    const { crit, mul } = this.rollCrit();
    for (const sign of [1, -1]) {
      const dx = sign * 0.6;
      const dy = sign * 0.8;
      const t = (o.x - dx * 400 - o.x) * 0;
      void t;
      for (const e of this.enemies) {
        if (e.dead || e.spawnT > 0) continue;
        const px = e.x - o.x;
        const py = e.y - o.y;
        const along = px * dx + py * dy;
        const perp = Math.abs(px * dy - py * dx);
        if (perp < e.r + 7 && along > -400 && along < 400) {
          this.damageEnemy(e, dmg, { dk: "beam", crit, critMul: mul, knock: 140, dirX: dy, dirY: dx });
        }
      }
    }
    for (const c of this.crates) {
      if (Math.hypot(c.x - o.x, c.y - o.y) < 40) this.damageCrate(c, dmg);
    }
    for (let i = 0; i < 4; i++) {
      const sign = Math.random() < 0.5 ? 1 : -1;
      const d = rand(0, 300);
      this.addP(o.x + sign * 0.6 * d, o.y + sign * 0.8 * d, rand(-30, 30), rand(-30, 30), 0.3, pick(["#ff4fd8", "#ffffff", "#ffe14a"]), 2, 3);
    }
    this.shake = Math.max(this.shake, 3);
    if (o.t <= 0) {
      this.effects.push({ t: "ring", x: o.x, y: o.y, r: 5, max: 70, life: 0.4, dur: 0.4, color: "#ff4fd8" });
      this.orbital = { x: 0, y: 0, t: -1, phase: 0 };
    }
  }

  private hurtPlayer(amount: number, raw = false) {
    const p = this.player;
    if (p.invuln > 0 || p.dashT > 0 || p.phase > 0 || this.status !== "playing") return;
    // Titan's armor soak and Viper's hazard immunity.
    let dmg = raw ? amount : Math.max(1, Math.round(amount));
    if (raw && this.character === "viper") dmg *= 0.5;
    if (this.character === "titan") dmg *= 0.75;
    if (p.shield > 0) {
      const absorb = Math.min(p.shield, dmg);
      p.shield -= absorb;
      dmg -= absorb;
      this.burst(p.x, p.y, "#4fc3ff", 6, 40);
      if (p.shield <= 0) this.sfx.play("shieldBreak");
    }
    p.hp = Math.max(0, p.hp - dmg);
    p.shieldDelay = 3;
    if (raw) p.invuln = Math.max(p.invuln, 0.1);
    else p.invuln = 0.55;
    this.shake = Math.max(this.shake, 4);
    this.hurtFlash = 0.28;
    this.addText(`-${Math.round(amount)}`, p.x, p.y - 12, "#ff4a5a", 7);
    this.burst(p.x, p.y, "#ff4a5a", 8, 55);
    this.sfx.play("hurt");
    if (p.hp <= 0) this.gameOver();
  }

  private gameOver() {
    this.status = "gameover";
    this.clearInputs();
    if (this.score >= this.best && this.score > 0) {
      this.best = this.score;
      this.newBest = true;
      writeStore("xywar-best", String(this.best));
    }
    this.burst(this.player.x, this.player.y, "#ff9a4d", 34, 100);
    this.sfx.play("gameOver");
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

  private rollCrit() {
    const p = this.player;
    if (p.nextCrit) {
      p.nextCrit = false;
      return { crit: true, mul: 3 };
    }
    const chance = CHARACTERS[this.character].crit + this.stats.crit;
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

  private fire() {
    if (this.fireCd > 0 || this.railCharge >= 0) return;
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
    this.fireCd = w.rate / (this.stats.rate * (this.player.overdrive > 0 ? 1.8 : 1));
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
    knock?: number; color: string; x?: number; y?: number; phase?: number; charge?: number; dist?: number;
  }, twinOk = true) {
    const mz = o.x !== undefined && o.y !== undefined ? { x: o.x, y: o.y } : this.muzzle();
    const offs = twinOk && this.stats.twin > 0 ? (this.stats.twin === 1 ? [-2.5, 2.5] : [-4, 0, 4]) : [0];
    const px = -Math.sin(o.angle);
    const py = Math.cos(o.angle);
    const pierceBonus = ["bullet", "pellet", "plasma", "shard"].includes(o.kind) ? this.stats.pierce : 0;
    for (const off of offs) {
      const life = o.life ?? 1.2;
      this.shots.push({
        kind: o.kind, x: mz.x + px * off, y: mz.y + py * off,
        vx: Math.cos(o.angle) * o.speed, vy: Math.sin(o.angle) * o.speed,
        r: o.r ?? 1.5, life, max: life, dmg: o.dmg * (offs.length > 1 ? 0.8 : 1), dk: o.dk,
        pierce: (o.pierce ?? 0) + pierceBonus, bounces: o.bounces ?? 0, hit: new Map(),
        crit: o.crit ?? false, critMul: o.critMul ?? 1, knock: o.knock ?? 40, color: o.color,
        spin: 0, dead: false, phase: o.phase, dist: o.dist ?? 0, charge: o.charge,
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
    const { crit, mul } = this.rollCrit();
    const mz = this.muzzle();
    p.kick = w.recoil;
    this.shake = Math.max(this.shake, w.shake);
    if (w.id !== "katana" && w.id !== "flame") {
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
      case "hammer":
        this.hammerSlam(dmg, crit, mul, tier);
        break;
      case "disc":
        this.spawnShot({ ...base, kind: "disc", angle: a, speed: w.speed, r: 5, life: 3, pierce: 99, knock: 70, color: "#4fe0ff", phase: 1, dist: 0 }, false);
        break;
      case "mortar":
        this.spawnShot({ ...base, kind: "grenade", angle: a, speed: w.speed, r: 3, life: 1.5, color: "#d9ff5c" }, false);
        break;
      case "mirror":
        this.spawnShot({ ...base, kind: "mirror", angle: a, speed: w.speed, r: 2.5, life: 2.2, pierce: 2, bounces: 3 + tier, color: "#7dfcff" }, false);
        break;
      case "acid":
        this.spawnShot({ ...base, kind: "blob", angle: a + rand(-0.14, 0.14), speed: w.speed * rand(0.85, 1.1), r: 2.5, life: 0.55, pierce: 99, knock: 4, color: "#a8ff3d" }, false);
        break;
      case "tesla":
        this.deployTurret(tier);
        break;
      case "bow":
        this.spawnShot({ ...base, kind: "arrow", angle: a, speed: w.speed, r: 3, life: 1.6, pierce: 1, knock: 40, color: "#ffd166", charge: 0.18 }, false);
        break;
      case "orbital":
        this.orbital = { x: mz.x + Math.cos(a) * 90, y: mz.y + Math.sin(a) * 90, t: 1.05, phase: 0 };
        void w;
        this.effects.push({ t: "ring", x: this.orbital.x, y: this.orbital.y, r: 3, max: 22, life: 0.5, dur: 0.5, color: "#ff4fd8" });
        break;
      default:
        break;
    }
  }

  /** Gravity Hammer: radial shockwave that also shatters front shields. */
  private hammerSlam(dmg: number, crit: boolean, mul: number, tier: number) {
    const p = this.player;
    const radius = 40 + tier * 6;
    this.effects.push({ t: "ring", x: p.x, y: p.y, r: 5, max: radius, life: 0.3, dur: 0.3, color: "#ff8c3d" });
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * TAU;
      this.addP(p.x + Math.cos(a) * 8, p.y + Math.sin(a) * 8, Math.cos(a) * 130, Math.sin(a) * 130, 0.3, "#ffd9a8", 2, 3);
    }
    for (const e of this.enemies) {
      if (e.dead || e.spawnT > 0) continue;
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      if (d > radius + e.r) continue;
      const nd = d || 1;
      const res = this.damageEnemy(e, dmg * (1 - 0.45 * Math.min(1, d / radius)), {
        dk: "shock", crit, critMul: mul, knock: 260, dirX: (e.x - p.x) / nd, dirY: (e.y - p.y) / nd,
      });
      // The slam crushes shield brutes regardless of facing.
      if (res === "blocked" && e.kind === "brute") {
        e.shieldHp = 0;
        this.damageEnemy(e, dmg, { dk: "melee", crit, critMul: mul, knock: 180, dirX: (e.x - p.x) / nd, dirY: (e.y - p.y) / nd });
        this.addText("SHATTER", e.x, e.y - e.r - 8, "#ff8c3d", 7);
      }
    }
    for (const c of this.crates) if (Math.hypot(c.x - p.x, c.y - p.y) < radius) this.damageCrate(c, dmg);
    for (const h of this.hazards) if (h.kind === "barrel" && Math.hypot(h.x - p.x, h.y - p.y) < radius) this.hurtHazard(h, dmg);
    // clears close enemy fire
    for (const b of this.eShots) if (Math.hypot(b.x - p.x, b.y - p.y) < radius) { b.dead = true; this.burst(b.x, b.y, "#ffd9a8", 3, 30); }
    this.shake = Math.max(this.shake, 3.5);
    this.sfx.play("explosion");
  }

  /** Tesla Coil Turret: deploys an auto-zapping coil, capped at two. */
  private deployTurret(tier: number) {
    if (this.turrets.length >= 2) {
      const oldest = this.turrets[0];
      this.burst(oldest.x, oldest.y, "#9d7dff", 10, 40);
      this.turrets.shift();
    }
    const p = this.player;
    const a = rand(0, TAU);
    const x = clamp(p.x + Math.cos(a) * 22, A.x + 10, AR - 10);
    const y = clamp(p.y + Math.sin(a) * 22, A.y + 10, AB - 10);
    this.turrets.push({ x, y, life: 12 + tier * 4, cd: 0.4, ang: 0, hp: 20, zap: 0, dead: false });
    this.burst(x, y, "#9d7dff", 14, 55);
    this.effects.push({ t: "ring", x, y, r: 3, max: 26, life: 0.35, dur: 0.35, color: "#9d7dff" });
    this.addText("TURRET ONLINE", x, y - 14, "#9d7dff", 7);
    this.sfx.play("weapon");
  }

  private updateTurrets(dt: number) {
    const bonus = this.character === "aegis" ? 1.2 : 1;
    for (const t of this.turrets) {
      t.life -= dt;
      t.zap = Math.max(0, t.zap - dt);
      if (t.life <= 0) {
        t.dead = true;
        this.burst(t.x, t.y, "#9d7dff", 12, 45);
        continue;
      }
      t.cd -= dt;
      if (t.cd > 0) continue;
      const target = this.nearestEnemy(t.x, t.y, 130);
      if (!target) {
        t.cd = 0.2;
        continue;
      }
      t.ang = Math.atan2(target.y - t.y, target.x - t.x);
      t.cd = 0.42;
      t.zap = 0.14;
      const dmg = 4.5 * this.stats.dmg * bonus * (1 + 0.3 * (this.inv.tesla.tier - 1));
      const { crit, mul } = this.rollCrit();
      this.chainFrom(t.x, t.y, dmg, crit, mul, 2 + this.inv.tesla.tier, target);
    }
    this.turrets = this.turrets.filter((t) => !t.dead);
  }

  /** Chain lightning starting from an arbitrary point (shared by gun + turret). */
  private chainFrom(
    x: number, y: number, dmg: number, crit: boolean, mul: number, jumps: number, first: Enemy,
  ) {
    const pts: [number, number][] = [[x, y]];
    const hit = new Set<number>();
    let cur: Enemy | null = first;
    for (let i = 0; i < jumps && cur; i++) {
      const target: Enemy = cur;
      pts.push([target.x, target.y]);
      hit.add(target.id);
      const prev = pts[pts.length - 2];
      const d = Math.hypot(target.x - prev[0], target.y - prev[1]) || 1;
      this.damageEnemy(target, dmg * (1 - i * 0.12), {
        dk: "lightning", crit, critMul: mul, knock: 26, dirX: (target.x - prev[0]) / d, dirY: (target.y - prev[1]) / d,
      });
      this.burst(target.x, target.y, "#8af7ff", 4, 40);
      let next: Enemy | null = null;
      let nd = 70;
      for (const e of this.enemies) {
        if (e.dead || hit.has(e.id) || e.spawnT > 0) continue;
        const dd = Math.hypot(e.x - target.x, e.y - target.y);
        if (dd < nd) { nd = dd; next = e; }
      }
      cur = next;
    }
    this.effects.push({ t: "arc", pts, life: 0.15, dur: 0.15, color: "#8af7ff" });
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
    const inLine = (x: number, y: number, r: number) => {
      const t = (x - mz.x) * dx + (y - mz.y) * dy;
      if (t < -4) return false;
      return Math.abs((x - mz.x) * dy - (y - mz.y) * dx) < r + 3;
    };
    for (const e of this.enemies) {
      if (e.dead || e.spawnT > 0) continue;
      if (inLine(e.x, e.y, e.r)) this.damageEnemy(e, dmg, { dk: "rail", crit, critMul: mul, knock: 120, dirX: dx, dirY: dy });
    }
    for (const c of this.crates) if (inLine(c.x, c.y, c.r)) this.damageCrate(c, dmg);
    for (const b of this.eShots) if (inLine(b.x, b.y, 2)) b.dead = true;
    const x2 = mz.x + dx * 600;
    const y2 = mz.y + dy * 600;
    this.effects.push({ t: "beam", x1: mz.x, y1: mz.y, x2, y2, life: 0.3, dur: 0.3, color: "#ffe14a", size: 3 });
    for (let i = 0; i < 30; i++) {
      const t = rand(0, 400);
      this.addP(mz.x + dx * t, mz.y + dy * t, rand(-20, 20), rand(-20, 20), 0.4, pick(["#ffe14a", "#ffffff"]), 1, 3);
    }
    p.kick = w.recoil;
    this.shake = Math.max(this.shake, w.shake);
    this.sfx.play("rail");
    if (s.ammo <= 0) this.switchWeapon("pistol");
  }

  private chainLightning(dmg: number, crit: boolean, mul: number, tier: number) {
    const p = this.player;
    const mz = this.muzzle();
    let best: Enemy | null = null;
    let bestScore = Infinity;
    for (const e of this.enemies) {
      if (e.dead || e.spawnT > 0) continue;
      const dx = e.x - p.x;
      const dy = e.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d > 150) continue;
      const ad = Math.abs(angDiff(Math.atan2(dy, dx), p.aim));
      if (ad > 0.7) continue;
      const sc = d + ad * 60;
      if (sc < bestScore) {
        bestScore = sc;
        best = e;
      }
    }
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
      const sp = Math.hypot(b.vx, b.vy) * 1.6 + 60;
      this.shots.push({
        kind: "reflect", x: b.x, y: b.y, vx: Math.cos(p.aim) * sp, vy: Math.sin(p.aim) * sp, r: 2,
        life: 1.2, max: 1.2, dmg: Math.max(3, dmg * 0.7), dk: "melee", pierce: 0, bounces: 0, hit: new Map(),
        crit: false, critMul: 1, knock: 60, color: "#ffe36b", spin: 0, dead: false,
      });
      this.burst(b.x, b.y, "#ffe36b", 4, 40);
    }
    if (deflected) {
      this.sfx.play("block");
      this.addText("DEFLECT", p.x, p.y - 14, "#ffe36b", 6);
    }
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
      } else if (s.kind === "disc") {
        // Boomerang: outbound until out of steam, then curves back home.
        s.dist = (s.dist ?? 0) + Math.hypot(s.vx, s.vy) * dt;
        if (s.phase === 1 && s.dist > 150) s.phase = -1;
        if (s.phase === -1) {
          const dx = this.player.x - s.x;
          const dy = this.player.y - s.y;
          const d = Math.hypot(dx, dy) || 1;
          const steer = Math.min(1, dt * 7);
          s.vx += (dx / d) * 900 * steer;
          s.vy += (dy / d) * 900 * steer;
          const sp = Math.hypot(s.vx, s.vy) || 1;
          s.vx = (s.vx / sp) * 205;
          s.vy = (s.vy / sp) * 205;
          if (d < 10) {
            s.dead = true;
            break;
          }
        }
        s.hit.clear();
        if (Math.random() < 0.5) this.addP(s.x, s.y, rand(-8, 8), rand(-8, 8), 0.2, "#4fe0ff", 1, 2);
      } else if (s.kind === "grenade") {
        s.vx *= 1 - Math.min(1, dt * 1.3);
        s.vy *= 1 - Math.min(1, dt * 1.3);
        if (Math.random() < 0.6) this.addP(s.x, s.y, rand(-10, 10), rand(-10, 4), 0.3, "#9aa4b8", 2, 2);
      } else if (s.kind === "mini") {
        s.vx *= 1 - Math.min(1, dt * 2.4);
        s.vy *= 1 - Math.min(1, dt * 2.4);
        s.spin += dt * 12;
      } else if (s.kind === "blob") {
        if (Math.random() < 0.45) this.addP(s.x, s.y, rand(-14, 14), rand(-14, 14), 0.3, "#a8ff3d", 1, 3);
      } else if (s.kind === "mirror") {
        if (Math.random() < 0.7) this.addP(s.x, s.y, 0, 0, 0.18, "#7dfcff", 2, 0);
      } else if (s.kind === "arrow") {
        if (Math.random() < 0.6) this.addP(s.x, s.y, -s.vx * 0.08, -s.vy * 0.08, 0.22, "#ffd166", 1, 2);
      } else if (s.kind === "star") {
        // Homing star-shard: bends toward the nearest living enemy.
        s.dist = (s.dist ?? 0) + 1;
        const t = this.nearestEnemy(s.x, s.y, 150);
        if (t) {
          const dx = t.x - s.x;
          const dy = t.y - s.y;
          const d = Math.hypot(dx, dy) || 1;
          s.vx += (dx / d) * 480 * dt;
          s.vy += (dy / d) * 480 * dt;
          const sp = Math.hypot(s.vx, s.vy) || 1;
          const cap = 190;
          if (sp > cap) {
            s.vx = (s.vx / sp) * cap;
            s.vy = (s.vy / sp) * cap;
          }
        }
        if (Math.random() < 0.7) this.addP(s.x, s.y, rand(-10, 10), rand(-10, 10), 0.2, "#fff4cf", 1, 2);
      } else if (s.kind === "hammer") {
        s.r += dt * 130;
        s.hit.clear();
      }
      s.x += s.vx * dt;
      s.y += s.vy * dt;

      const out = s.x < A.x || s.x > AR || s.y < A.y || s.y > AB;
      const canBounce = (s.kind === "saw" || s.kind === "mirror" || s.kind === "mini" || s.kind === "disc") && s.bounces > 0;
      if (out) {
        if (canBounce) {
          if (s.x < A.x || s.x > AR) s.vx = -s.vx;
          if (s.y < A.y || s.y > AB) s.vy = -s.vy;
          s.x = clamp(s.x, A.x, AR);
          s.y = clamp(s.y, A.y, AB);
          s.bounces--;
          s.hit.clear();
          this.burst(s.x, s.y, s.kind === "mirror" ? "#7dfcff" : "#ffffff", 5, 50);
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
        if (s.kind === "rocket" || s.kind === "orb" || s.kind === "grenade" || s.kind === "mini") {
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
        if (s.kind === "rocket" || s.kind === "orb" || s.kind === "grenade" || s.kind === "mini") {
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
        if (s.pierce > 0) s.pierce--;
        else {
          s.dead = true;
          break;
        }
      }
    }
    this.shots = this.shots.filter((s) => !s.dead);
  }

  private endShot(s: Shot) {
    if (s.dead) return;
    s.dead = true;
    if (s.kind === "rocket") {
      const tier = this.inv.rocket.tier;
      this.explosion(s.x, s.y, 32 + tier * 3, s.dmg, { crit: s.crit, critMul: s.critMul });
    } else if (s.kind === "orb") {
      this.holes.push({ x: s.x, y: s.y, life: 1.4, max: 1.4, dmg: s.dmg, tick: 0, crit: s.crit, critMul: s.critMul });
      this.sfx.play("blackhole");
    } else if (s.kind === "grenade") {
      // Cluster Mortar: shell splits into five bouncing bomblets.
      const tier = this.inv.mortar.tier;
      const n = 5;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + rand(-0.2, 0.2);
        const sp = rand(70, 120);
        this.shots.push({
          kind: "mini", x: s.x, y: s.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: 2.5,
          life: 1.5, max: 1.5, dmg: s.dmg * 0.62 * (1 + 0.18 * (tier - 1)), dk: "explosive",
          pierce: 0, bounces: 1, hit: new Map(), crit: s.crit, critMul: s.critMul,
          knock: 90, color: "#d9ff5c", spin: rand(0, TAU), dead: false, dist: 0,
        });
      }
      this.effects.push({ t: "flash", x: s.x, y: s.y, life: 0.07, dur: 0.07, size: 7, color: "#d9ff5c" });
      this.sfx.play("explosion");
      this.shake = Math.max(this.shake, 2);
    } else if (s.kind === "blob") {
      // Acid Sprayer: leave a sizzling puddle that shreds armored foes.
      this.hazards.push({
        kind: "toxic", id: this.nextId++, x: s.x, y: s.y, r: 10, hp: 99, maxHp: 99,
        life: 4.5, max: 4.5, fuse: 0, armed: true, dead: false, flash: 0, seed: rand(0, TAU),
      });
      this.burst(s.x, s.y, "#a8ff3d", 4, 25);
    } else if (s.kind === "arrow") {
      // Singularity Bow: burst into homing star-shards.
      const tier = this.inv.bow.tier;
      const n = 6 + tier * 2;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + rand(-0.25, 0.25);
        this.shots.push({
          kind: "star", x: s.x, y: s.y, vx: Math.cos(a) * 120, vy: Math.sin(a) * 120, r: 2,
          life: 1.8, max: 1.8, dmg: s.dmg * 0.45 * (1 + 0.2 * (tier - 1)), dk: "plasma",
          pierce: 0, bounces: 0, hit: new Map(), crit: s.crit, critMul: s.critMul,
          knock: 30, color: "#ffd166", spin: rand(0, TAU), dead: false, dist: 0,
        });
      }
      this.effects.push({ t: "ring", x: s.x, y: s.y, r: 4, max: 30, life: 0.3, dur: 0.3, color: "#ffd166" });
      this.sfx.play("plasma");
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
      // Aegis Barrier Wall stops enemy fire (but not the player's own shots).
      if (this.barrier.t > 0 && Math.abs(b.y - this.barrier.y) < 5) {
        b.dead = true;
        this.burst(b.x, b.y, "#ffd34d", 5, 40);
        this.sfx.play("block");
        continue;
      }
      if (b.life <= 0 || b.x < A.x - 4 || b.x > AR + 4 || b.y < A.y - 4 || b.y > AB + 4) {
        b.dead = true;
        continue;
      }
      const rr = p.r + b.r;
      if ((p.x - b.x) ** 2 + (p.y - b.y) ** 2 < rr * rr) {
        if (p.phase > 0) continue;
        b.dead = true;
        this.hurtPlayer(b.dmg);
      }
    }
    this.eShots = this.eShots.filter((b) => !b.dead);
  }

  /** Damages a destructible hazard; barrels chain-detonate. */
  private hurtHazard(h: Hazard, dmg: number) {
    if (h.dead || h.maxHp <= 1) return;
    h.hp -= dmg;
    h.flash = 0.08;
    if (h.hp > 0) return;
    h.dead = true;
    if (h.kind === "barrel") {
      this.explosion(h.x, h.y, 40, 11, { playerDmg: 12, enemyDmg: 11 });
      // Chain reaction into neighbouring barrels.
      for (const o of this.hazards) {
        if (o !== h && !o.dead && o.kind === "barrel" && Math.hypot(o.x - h.x, o.y - h.y) < 60) {
          o.hp = 0;
          o.dead = true;
        }
      }
    } else if (h.kind === "icepillar") {
      for (let i = 0; i < 14; i++) {
        const a = rand(0, TAU);
        this.addP(h.x, h.y, Math.cos(a) * rand(20, 70), Math.sin(a) * rand(20, 70), rand(0.3, 0.7), "#bfefff", 2, 3);
      }
      this.sfx.play("freeze");
    } else if (h.kind === "glass") {
      for (let i = 0; i < 14; i++) {
        const a = rand(0, TAU);
        this.addP(h.x, h.y, Math.cos(a) * rand(20, 70), Math.sin(a) * rand(20, 70), rand(0.25, 0.55), "#cfd8ff", 2, 3);
      }
      this.sfx.play("block");
    }
    this.addScore(20);
  }

  /** Advances stage hazards and applies their gameplay effects. */
  private updateHazards(dt: number) {
    const p = this.player;
    const immune = this.character === "viper";
    for (const h of this.hazards) {
      h.flash = Math.max(0, h.flash - dt);
      if (h.max > 0) {
        h.life -= dt;
        if (h.life <= 0) h.dead = true;
      }
      if (h.kind === "icicle" && !h.dead) {
        h.fuse -= dt;
        if (h.fuse <= 0.8 && !h.armed) h.armed = true;
        if (h.fuse <= 0) {
          h.dead = true;
          // Icicle lands: damages anything standing beneath it.
          for (const e of this.enemies) {
            if (e.dead || e.spawnT > 0) continue;
            if (Math.hypot(e.x - h.x, e.y - h.y) < e.r + 12) {
              this.damageEnemy(e, 6, { dk: "cryo", knock: 60, dirX: 0, dirY: 1 });
              e.freeze = Math.max(e.freeze, 0.6);
            }
          }
          if (Math.hypot(p.x - h.x, p.y - h.y) < p.r + 12) this.hurtPlayer(10);
          for (let i = 0; i < 12; i++) {
            this.addP(h.x + rand(-6, 6), h.y, rand(-25, 25), rand(10, 60), 0.4, "#bfefff", 2, 3);
          }
          this.effects.push({ t: "flash", x: h.x, y: h.y, life: 0.07, dur: 0.07, size: 6, color: "#c6f4ff" });
          this.sfx.play("freeze");
          continue;
        }
      }
      if (h.kind === "vent" && !h.dead) {
        h.fuse -= dt;
        if (h.fuse <= 0.7 && !h.armed) {
          h.armed = true;
          this.sfx.play("fuse");
        }
        if (h.fuse <= 0) {
          h.armed = false;
          h.fuse = rand(3.5, 7);
          // Eruption: lava column burns everything on the vent.
          for (const e of this.enemies) {
            if (e.dead || e.spawnT > 0) continue;
            if (Math.hypot(e.x - h.x, e.y - h.y) < e.r + h.r) this.damageEnemy(e, 9, { dk: "fire", knock: 50, dirX: 0, dirY: -1 });
          }
          if (Math.hypot(p.x - h.x, p.y - h.y) < p.r + h.r && !immune) this.hurtPlayer(14);
          for (let i = 0; i < 26; i++) {
            this.addP(h.x + rand(-6, 6), h.y + rand(-4, 4), rand(-40, 40), rand(-160, -70), rand(0.4, 0.9), pick(["#ff7a2f", "#ffd34d", "#ff3b2f"]), pick([1, 2, 3]), 2);
          }
          this.effects.push({ t: "ring", x: h.x, y: h.y, r: 4, max: h.r + 8, life: 0.35, dur: 0.35, color: "#ff7a2f" });
          this.shake = Math.max(this.shake, 3);
          this.sfx.play("explosion");
        }
        continue;
      }
      if (h.kind === "toxic" && !h.dead) {
        const inPuddle = Math.hypot(p.x - h.x, p.y - h.y) < h.r;
        if (inPuddle && !immune) {
          p.speed = p.baseSpeed * this.stats.speed * 0.55;
          this.hurtPlayer(1.2 * dt * 10, true);
          if (Math.random() < 0.14) this.addP(p.x, p.y - 6, 0, -20, 0.4, "#a8ff3d", 1, 2);
        } else if (inPuddle) {
          p.speed = p.baseSpeed * this.stats.speed * 0.85;
        }
        for (const e of this.enemies) {
          if (e.dead || e.spawnT > 0) continue;
          if (Math.hypot(e.x - h.x, e.y - h.y) < e.r + h.r * 0.8) {
            e.slow = Math.max(e.slow, 0.35);
            if (e.kind !== "boss") {
              this.damageEnemy(e, 1.6 * dt, { dk: "acid", silent: true });
              e.burn = Math.max(e.burn, 0.2);
              e.burnDps = Math.max(e.burnDps, 1.4);
            }
          }
        }
        continue;
      }
    }
    this.hazards = this.hazards.filter((h) => !h.dead);
    // Wind gusts push projectiles on Skyline Spire.
    const def = STAGE_BY_ID[this.stage];
    if (def.wind > 0) {
      this.windPhase += dt;
      const gust = Math.sin(this.windPhase * 0.7) * def.wind;
      for (const s of this.shots) {
        if (s.kind === "hammer" || s.kind === "orb") continue;
        s.vx += gust * 26 * dt;
        s.vy += gust * 9 * dt;
      }
      for (const b of this.eShots) {
        b.vx += gust * 22 * dt;
        b.vy += gust * 8 * dt;
      }
    }
    if (this.stage === "voidrift" && Math.random() < dt * 0.6) {
      this.hazards.push({
        kind: "well", id: this.nextId++, x: rand(A.x + 40, AR - 40), y: rand(A.y + 40, AB - 40),
        r: 34, hp: 0, maxHp: 0, life: rand(4, 7), max: 6, fuse: 0, armed: true, dead: false, flash: 0, seed: rand(0, TAU),
      });
    }
    for (const h of this.hazards) {
      if (h.kind !== "well") continue;
      const pull = Math.min(1, h.life / h.max);
      for (const e of this.enemies) {
        if (e.dead || e.spawnT > 0) continue;
        const dx = h.x - e.x;
        const dy = h.y - e.y;
        const d = Math.hypot(dx, dy);
        if (d < h.r * 2.2 && d > 2) {
          const f = (1 - d / (h.r * 2.2)) * 120 * pull;
          e.x += (dx / d) * f * dt;
          e.y += (dy / d) * f * dt;
        }
      }
      for (const b of this.eShots) {
        const dx = h.x - b.x;
        const dy = h.y - b.y;
        const d = Math.hypot(dx, dy);
        if (d < h.r * 2 && d > 2) {
          b.vx += (dx / d) * 140 * pull * dt;
          b.vy += (dy / d) * 140 * pull * dt;
        }
      }
    }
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
    o: { crit?: boolean; critMul?: number; playerDmg?: number; palette?: "fire" | "void"; enemyDmg?: number } = {},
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
    const cols = o.palette === "void" ? ["#a35cff", "#f0d9ff", "#4a1d9e", "#ffffff"] : ["#ffd34d", "#ff7a2f", "#ff3b2f", "#fff1a8"];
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
    if (Math.random() < 0.42) this.dropPickup("weapon", c.x, c.y, this.rollWeapon(this.wave >= 4));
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
      const pts = Math.round((e.points + (this.wave - 1) * 10) * mult);
      this.addScore(pts);
      this.addText(`+${pts}`, e.x, e.y - e.r - 12, "#ffd34d", 6);
      if (mult > prevMult) {
        this.addText(`x${mult} COMBO!`, this.player.x, this.player.y - 20, "#ff4fd8", 9);
        this.sfx.play("pickup");
      }
    }
    if (this.stats.vamp > 0) this.player.hp = Math.min(this.player.maxHp, this.player.hp + this.stats.vamp);

    const colors: Record<EnemyKind, string> = {
      grunt: "#c2463c", runner: "#ff8a3d", sniper: "#8c96a8", brute: "#6f7d5a", splitter: "#4fd17a",
      mini: "#7dffa3", bomber: "#ff3355", mage: "#7a3cff", support: "#4dff88", boss: "#ff7a2f",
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
    const w = this.wave;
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
    const w = this.wave;
    const hpMul = kind === "boss" ? 1 + (w / 5 - 1) * 0.7 : 1 + (w - 1) * 0.14;
    const spdMul = 1 + Math.min(0.4, (w - 1) * 0.025);
    const dmgMul = 1 + (w - 1) * 0.04;
    const hp = b.hp * hpMul * (elite ? 2.6 : 1);
    return {
      id: this.nextId++, kind, x, y, r: b.r + (elite ? 1 : 0), hp, maxHp: hp,
      speed: b.speed * spdMul * rand(0.92, 1.08), dmg: Math.round(b.dmg * dmgMul * (elite ? 1.2 : 1)),
      points: b.points * (elite ? 3 : 1), elite, age: 0, spawnT: 0.45, flash: 0,
      atkCd: rand(1, 2.2), tele: 0, teleMax: 0, teleKind: "", aimA: 0, facing: Math.atan2(this.player.y - y, this.player.x - x),
      slow: 0, freeze: 0, chill: 0, burn: 0, burnDps: 0, dotAcc: 0, dotT: 0.45, kx: 0, ky: 0,
      strafe: Math.random() < 0.5 ? -1 : 1, fuse: 0, dist: 999, phase: 1, summonCd: 4, beamA: 0, beamT: 0, beamDir: 1,
      spiralN: 0, spiralT: 0, spiralA: 0, pattern: 0, shieldHp: 0, contactCd: 0, tpCd: rand(2, 3.5), dashT: 0,
      links: [], dead: false,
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
    const canElite = !["mini", "runner", "boss"].includes(kind) && this.wave >= 2;
    const elite = canElite && Math.random() < Math.min(0.22, 0.04 + this.wave * 0.015);
    const e = this.makeEnemy(kind, pt.x, pt.y, elite);
    this.enemies.push(e);
    this.burst(pt.x, pt.y, kind === "boss" ? "#ff3355" : "#4ff0ff", 6, 30);
    return e;
  }

  private pickKind(): EnemyKind {
    const w = this.wave;
    const supports = this.enemies.filter((e) => e.kind === "support").length;
    const table: [EnemyKind, number][] = [
      ["grunt", 10], ["runner", 7], ["splitter", w >= 2 ? 5 : 0], ["sniper", w >= 3 ? 4 : 0],
      ["bomber", w >= 3 ? 4 : 0], ["brute", w >= 4 ? 3.5 : 0], ["support", w >= 6 && supports < 2 ? 2.2 : 0],
      ["mage", w >= 7 ? 3 : 0],
    ];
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
    const cap = Math.min(18, 5 + this.wave);
    if (this.spawnTimer <= 0 && this.enemies.length < cap) {
      const kind = this.pickKind();
      if (kind === "runner") {
        const pt = this.edgePoint();
        const n = 3 + (this.wave > 5 ? 1 : 0);
        for (let i = 0; i < n; i++) this.spawnEnemy("runner", clamp(pt.x + rand(-12, 12), A.x + 6, AR - 6), clamp(pt.y + rand(-12, 12), A.y + 6, AB - 6));
      } else this.spawnEnemy(kind);
      this.spawned++;
      this.spawnTimer = Math.max(0.3, 1.05 - this.wave * 0.04) * rand(0.75, 1.25);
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
          mx = nx; my = ny;
          break;
        case "runner":
        case "mini": {
          const wob = Math.sin(e.age * 6 + e.id) * 0.5;
          mx = nx * Math.cos(wob) - ny * Math.sin(wob);
          my = nx * Math.sin(wob) + ny * Math.cos(wob);
          break;
        }
        case "sniper":
          if (e.tele > 0) {
            e.tele -= dt;
            if (e.tele > 0.18) e.aimA = Math.atan2(dy, dx);
            if (e.tele <= 0) {
              this.fireEShot(e.x, e.y, e.aimA, 220, e.dmg, "#ff3355", 2);
              this.sfx.play("enemyShot");
              e.atkCd = Math.max(1, rand(1.7, 2.5) - this.wave * 0.03);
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
                for (let i = 0; i < 5; i++) this.fireEShot(e.x, e.y, a + (i - 2) * 0.22, 80 + this.wave, e.dmg, "#ff5cf0", 2.5);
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
      }

      e.x += mx * spd * dt;
      e.y += my * spd * dt;
      this.clampEnemy(e);

      if (e.kind !== "sniper" && e.kind !== "bomber" && d < p.r + e.r + 1 && e.contactCd <= 0 && p.phase <= 0) {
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
      const p1 = ["ring", "burst", "ring", "spiral"];
      const p2 = ["beam", "ring", "summon", "burst", "beam", "spiral"];
      const list = e.phase === 1 ? p1 : p2;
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
    const sp = 70 + this.wave;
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
      if (this.clearTimer < 0) this.openUpgrades();
      return;
    }
    if (this.spawned >= this.toSpawn && this.bossPending <= 0 && this.enemies.length === 0 && this.queue.length === 0) {
      const bonus = this.wave * 300;
      this.addScore(bonus);
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + 10);
      // Campaign: beating the boss wave clears the whole stage.
      const wasBoss = this.wave % WAVES_PER_STAGE === 0;
      if (!this.endless && wasBoss) {
        this.stageCleared = true;
        const idx = STAGES.findIndex((s) => s.id === this.stage);
        const next = STAGES[idx + 1];
        if (next && !this.unlocked.includes(next.id)) {
          this.unlocked.push(next.id);
          writeStore("xywar-unlocked", this.unlocked.length >= STAGES.length ? "all" : this.unlocked[this.unlocked.length - 1]);
        }
        this.setBanner(`${STAGE_BY_ID[this.stage].name} CLEARED`, next ? `UNLOCKED: ${next.name}` : "ALL STAGES COMPLETE", "#ffe14a", 3);
        this.clearTimer = 2.6;
        this.status = "stageclear";
        this.sfx.play("waveClear");
        this.sfx.play("legendary");
        this.emit();
        return;
      }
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
    if (this.particles.length > 900) return;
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
    this.cb.onSnapshot({
      status: this.status,
      score: this.score,
      best: Math.max(this.best, this.status === "gameover" ? this.best : 0),
      wave: this.wave,
      kills: this.kills,
      maxCombo: this.maxCombo,
      character: this.character,
      soundOn: this.sfx.enabled,
      musicOn: this.music.on,
      stage: this.stage,
      stageIndex: Math.max(0, STAGES.findIndex((s) => s.id === this.stage)),
      stageCount: STAGES.length,
      wavesPerStage: WAVES_PER_STAGE,
      endless: this.endless,
      stageClear: this.stageCleared,
      unlocked: [...this.unlocked],
      choices: this.choices,
      newBest: this.newBest,
      abilityPct: p.abilityMax > 0 ? 1 - p.abilityCd / p.abilityMax : 1,
      weaponsOwned: WEAPONS.filter((w) => this.inv[w.id].owned).length,
    });
  }

  /* ------------------------------ Background layers ------------------------------ */

  /** Rebuilds all stage art when the arena changes. */
  private buildStageLayers() {
    if (this.stageKey === this.stage && this.parallax.length) return;
    this.stageKey = this.stage;
    const def = STAGE_BY_ID[this.stage];
    this.floorSeed = this.stage.length * 7919 + this.stage.charCodeAt(0);
    this.deepLayer = this.buildDeepLayer(def);
    this.floorLayer = this.buildFloorLayer(def);
    this.parallax = [this.buildParallaxA(def), this.buildParallaxB(def)];
    this.lamps = [];
    const cols = [def.palette.accent, def.palette.glow, def.palette.accent];
    for (let i = 0; i < 9; i++) this.lamps.push({ x: A.x + 26 + i * 52, y: A.y + 1, color: cols[i % 3], ph: i * 0.7 });
    for (let i = 0; i < 9; i++) this.lamps.push({ x: A.x + 26 + i * 52, y: AB - 2, color: cols[(i + 1) % 3], ph: i * 0.5 + 2 });
    for (let i = 0; i < 4; i++) this.lamps.push({ x: A.x + 1, y: A.y + 30 + i * 50, color: cols[i % 3], ph: i });
    for (let i = 0; i < 4; i++) this.lamps.push({ x: AR - 2, y: A.y + 30 + i * 50, color: cols[(i + 2) % 3], ph: i + 1 });
    this.motes = Array.from({ length: 40 }, () => ({ x: rand(0, W), y: rand(0, H), s: rand(0.1, 0.25), v: rand(2, 7) }));
  }

  private buildDeepLayer(def: StageDef) {
    const c = document.createElement("canvas");
    c.width = W + 64;
    c.height = H + 64;
    const g = c.getContext("2d");
    if (!g) return c;
    g.fillStyle = def.palette.deep;
    g.fillRect(0, 0, c.width, c.height);
    const p = def.palette;
    const blobs: [number, number, number, string][] = [
      [90, 80, 110, p.accent],
      [400, 210, 130, p.glow],
      [300, 60, 80, p.accent],
      [120, 260, 90, p.glow],
    ];
    blobs.forEach(([x, y, r, col], i) => {
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, hexAlpha(col, 0.14 - i * 0.015));
      gr.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = gr;
      g.fillRect(0, 0, c.width, c.height);
    });
    g.fillStyle = hexAlpha(p.accent, 0.12);
    for (let x = 0; x < c.width; x += 24) g.fillRect(x, 0, 1, c.height);
    for (let y = 0; y < c.height; y += 24) g.fillRect(0, y, c.width, 1);
    g.fillStyle = hexAlpha(p.glow, 0.3);
    for (let x = 0; x < c.width; x += 24) {
      for (let y = 0; y < c.height; y += 24) {
        if ((x * 7 + y * 3) % 5 === 0) g.fillRect(x - 1, y - 1, 3, 3);
      }
    }
    return c;
  }

  /** Far parallax band: skyline silhouettes or machinery behind the arena. */
  private buildParallaxA(def: StageDef) {
    const c = document.createElement("canvas");
    c.width = W + 120;
    c.height = H;
    const g = c.getContext("2d");
    if (!g) return c;
    let seed = this.floorSeed + 11;
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const p = def.palette;
    for (let x = 0; x < c.width; x += 18) {
      const h = 26 + Math.floor(rnd() * 74);
      const y = AB - h;
      g.fillStyle = hexAlpha(p.floor, 0.9);
      g.fillRect(x, y, 17, h);
      g.fillStyle = hexAlpha(p.accent, 0.16);
      g.fillRect(x, y, 17, 1);
      // lit windows
      for (let wy = y + 5; wy < AB - 4; wy += 7) {
        if (rnd() < 0.34) g.fillStyle = hexAlpha(rnd() < 0.5 ? p.accent : p.glow, 0.55);
        else g.fillStyle = hexAlpha(p.floorAlt, 0.6);
        g.fillRect(x + 2, wy, 3, 2);
        g.fillRect(x + 9, wy, 3, 2);
      }
    }
    return c;
  }

  /** Near parallax band: pipes, conduits and stage-specific silhouettes. */
  private buildParallaxB(def: StageDef) {
    const c = document.createElement("canvas");
    c.width = W + 120;
    c.height = H;
    const g = c.getContext("2d");
    if (!g) return c;
    let seed = this.floorSeed + 97;
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const p = def.palette;
    for (let i = 0; i < 26; i++) {
      const x = Math.floor(rnd() * c.width);
      const y = A.y + Math.floor(rnd() * (A.h - 40));
      const w = 10 + Math.floor(rnd() * 40);
      g.fillStyle = hexAlpha(p.floorAlt, 0.85);
      g.fillRect(x, y, w, 4);
      g.fillStyle = hexAlpha(p.glow, 0.5);
      g.fillRect(x + 1, y + 1, Math.max(2, w - 6), 1);
    }
    return c;
  }

  private buildFloorLayer(def: StageDef) {
    const c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    const g = c.getContext("2d");
    if (!g) return c;
    let seed = this.floorSeed;
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const p = def.palette;
    const slip = this.stage === "cryo";
    const glitch = this.stage === "voidrift";
    for (let y = A.y; y < AB; y += 16) {
      for (let x = A.x; x < AR; x += 16) {
        const alt = (((x - A.x) / 16 + (y - A.y) / 16) & 1) === 0;
        g.fillStyle = alt ? p.floor : p.floorAlt;
        g.fillRect(x, y, 15, 15);
        g.fillStyle = "rgba(255,255,255,0.045)";
        g.fillRect(x, y, 15, 1);
        g.fillStyle = "rgba(0,0,0,0.3)";
        g.fillRect(x, y + 14, 15, 1);
        if (slip && alt) {
          // glossy ice sheen
          g.fillStyle = "rgba(220,245,255,0.13)";
          g.fillRect(x + 1, y + 2, 12, 1);
          g.fillRect(x + 3, y + 6, 8, 1);
        }
        if (glitch && rnd() < 0.14) {
          // pulsing glitch seam
          g.fillStyle = hexAlpha(rnd() < 0.5 ? p.accent : p.glow, 0.22);
          g.fillRect(x, y + Math.floor(rnd() * 14), 15, 1);
        }
        if (rnd() < 0.12) {
          g.fillStyle = "rgba(6,8,14,0.9)";
          g.fillRect(x + 2, y + 2, 2, 2);
          g.fillRect(x + 11, y + 2, 2, 2);
          g.fillRect(x + 2, y + 11, 2, 2);
          g.fillRect(x + 11, y + 11, 2, 2);
        }
        if (rnd() < 0.06) {
          g.fillStyle = hexAlpha(p.accent, 0.3);
          g.fillRect(x + 4 + Math.floor(rnd() * 6), y + 4 + Math.floor(rnd() * 6), 2, 2);
        }
      }
    }
    // stage-specific wall dressing
    for (let x = A.x + 2; x < AR - 2; x += 6) {
      g.fillStyle = hexAlpha(p.accent, 0.2);
      g.fillRect(x, A.y + 1, 3, 2);
      g.fillRect(x, AB - 3, 3, 2);
    }
    g.fillStyle = hexAlpha(p.glow, 0.1);
    for (let a = 0; a < TAU; a += 0.05) {
      g.fillRect(Math.round(W / 2 + Math.cos(a) * 38), Math.round(A.y + A.h / 2 + Math.sin(a) * 38), 1, 1);
      g.fillRect(Math.round(W / 2 + Math.cos(a) * 24), Math.round(A.y + A.h / 2 + Math.sin(a) * 24), 1, 1);
    }
    g.fillStyle = "#05060a";
    g.fillRect(0, A.y - 2, W, 2);
    g.fillRect(0, AB, W, 2);
    g.fillRect(A.x - 2, A.y, 2, A.h);
    g.fillRect(AR, A.y, 2, A.h);
    g.fillStyle = p.floorAlt;
    g.fillRect(A.x, A.y - 1, A.w, 1);
    g.fillStyle = hexAlpha(p.accent, 0.55);
    g.fillRect(A.x, A.y - 2, A.w, 1);
    return c;
  }

  /** Seeds the stage's environmental hazards. */
  private spawnStageHazards() {
    const def = STAGE_BY_ID[this.stage];
    this.hazards = [];
    for (const kind of def.hazard) {
      const count = kind === "toxic" ? 4 : kind === "gust" ? 2 : 3;
      for (let i = 0; i < count; i++) this.addHazard(kind);
    }
  }

  private addHazard(kind: HazardKind) {
    if (this.hazards.length > 14) return;
    for (let tries = 0; tries < 24; tries++) {
      const x = rand(A.x + 24, AR - 24);
      const y = rand(A.y + 24, AB - 24);
      if (Math.hypot(x - this.player.x, y - this.player.y) < 46) continue;
      if (this.hazards.some((h) => Math.hypot(h.x - x, h.y - y) < 34)) continue;
      if (this.crates.some((c) => Math.hypot(c.x - x, c.y - y) < 30)) continue;
      const spec = HAZARD_SPEC[kind];
      this.hazards.push({
        kind, id: this.nextId++, x, y, r: spec.r, hp: spec.hp, maxHp: spec.hp,
        life: spec.life, max: spec.life, fuse: kind === "vent" ? rand(3, 7) : kind === "icicle" ? rand(2.5, 6) : 0,
        armed: false, dead: false, flash: 0, seed: rand(0, TAU),
      });
      return;
    }
  }

  private buildVignette() {
    const c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    const g = c.getContext("2d");
    if (!g) return c;
    const gr = g.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.95);
    gr.addColorStop(0, "rgba(0,0,0,0)");
    gr.addColorStop(1, "rgba(0,0,0,0.55)");
    g.fillStyle = gr;
    g.fillRect(0, 0, W, H);
    return c;
  }

  /* ------------------------------ Rendering ------------------------------ */

  private render() {
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    this.drawBackground();

    const sx = this.shake > 0 ? Math.round(rand(-this.shake, this.shake)) : 0;
    const sy = this.shake > 0 ? Math.round(rand(-this.shake, this.shake)) : 0;
    ctx.save();
    ctx.beginPath();
    ctx.rect(A.x, A.y, A.w, A.h);
    ctx.clip();
    ctx.translate(sx, sy);

    this.drawHazards();
    this.drawFields();
    this.drawTurrets();
    this.drawDecals();
    this.drawCrates();
    this.drawPickups();
    this.drawHoles();
    this.drawTelegraphs();
    this.drawGhosts();
    this.drawEnemies();
    this.drawShots();
    if (this.status !== "menu" && (this.status !== "gameover" || this.player.hp > 0)) this.drawPlayer();
    this.drawDrone();
    this.drawEffects();
    this.drawParticles();
    this.drawTexts();
    ctx.restore();

    ctx.drawImage(this.vignette, 0, 0);
    if (this.hurtFlash > 0) {
      ctx.globalAlpha = this.hurtFlash * 1.6;
      ctx.fillStyle = "#ff2040";
      ctx.fillRect(0, 0, W, 4);
      ctx.fillRect(0, H - 4, W, 4);
      ctx.fillRect(0, 0, 4, H);
      ctx.fillRect(W - 4, 0, 4, H);
      ctx.globalAlpha = this.hurtFlash * 0.25;
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;
    }
    if (this.status !== "menu") {
      this.drawHud();
      if (this.banner && this.status === "playing") this.drawBanner();
    }
  }

  private drawBackground() {
    const ctx = this.ctx;
    const p = this.player;
    const def = STAGE_BY_ID[this.stage];
    const ox = Math.round(-32 - (p.x - W / 2) * 0.07 + Math.sin(this.time * 0.2) * 3);
    const oy = Math.round(-32 - (p.y - H / 2) * 0.07);
    ctx.drawImage(this.deepLayer, ox, oy);
    // Two parallax bands with different scroll depth.
    if (this.parallax[0]) {
      const bx = Math.round(-60 - (p.x - W / 2) * 0.14);
      const by = Math.round(-18 - (p.y - H / 2) * 0.1);
      ctx.globalAlpha = 0.85;
      ctx.drawImage(this.parallax[0], bx, by);
      ctx.globalAlpha = 0.6;
      ctx.drawImage(this.parallax[1], Math.round(-60 - (p.x - W / 2) * 0.26), Math.round(-10 - (p.y - H / 2) * 0.16));
      ctx.globalAlpha = 1;
    }
    ctx.drawImage(this.floorLayer, 0, 0);
    // Stage lighting tint over the arena.
    ctx.fillStyle = def.palette.tint;
    ctx.fillRect(0, 0, W, H);
    if (this.stage === "spire") {
      // Rain streaks plus lightning flashes.
      this.lightning -= 0.016;
      if (this.lightning <= 0 && Math.random() < 0.004) this.lightning = 0.14;
      if (this.lightning > 0) {
        ctx.fillStyle = `rgba(200,215,255,${0.32 * Math.min(1, this.lightning / 0.14)})`;
        ctx.fillRect(0, 0, W, H);
      }
      ctx.strokeStyle = "rgba(180,205,255,0.5)";
      ctx.lineWidth = 1;
      for (let i = 0; i < 34; i++) {
        const rx = (this.time * 130 + i * 61) % (W + 40) - 20;
        const ry = (this.time * 460 + i * 97) % (H + 30);
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 3, ry + 9);
        ctx.stroke();
      }
    }
    if (this.stage === "magma") {
      // Drifting embers rising from below.
      for (let i = 0; i < 18; i++) {
        const ex = (Math.sin(this.time * 0.6 + i) * 60 + i * 27) % W;
        const ey = AB - ((this.time * 26 + i * 43) % (A.h + 20));
        ctx.fillStyle = i % 3 ? "#ff7a2f" : "#ffd34d";
        ctx.fillRect(Math.round(ex), Math.round(ey), 1, 2);
      }
    }
    if (this.stage === "voidrift") {
      // Slow glitch bands sweeping the screen.
      for (let i = 0; i < 3; i++) {
        const gy = Math.round((this.time * 40 + i * 90) % H);
        ctx.fillStyle = i % 2 ? "rgba(255,79,216,0.07)" : "rgba(255,225,74,0.06)";
        ctx.fillRect(0, gy, W, 2);
      }
    }
    for (const l of this.lamps) {
      const pulse = 0.55 + 0.45 * Math.sin(this.time * 2.2 + l.ph);
      ctx.globalAlpha = 0.18 * pulse;
      ctx.fillStyle = l.color;
      ctx.fillRect(l.x - 5, l.y - 3, 11, 7);
      ctx.globalAlpha = 0.35 * pulse;
      ctx.fillRect(l.x - 3, l.y - 2, 7, 5);
      ctx.globalAlpha = 1;
      ctx.fillRect(l.x - 1, l.y, 3, 1);
    }
    ctx.fillStyle = "#9fdcff";
    for (const m of this.motes) {
      const mx = (((m.x - (p.x - W / 2) * m.s + this.time * m.v) % W) + W) % W;
      const my = (((m.y - (p.y - H / 2) * m.s - this.time * m.v * 0.4) % H) + H) % H;
      ctx.globalAlpha = 0.12 + m.s * 0.6;
      ctx.fillRect(Math.round(mx), Math.round(my), 1, 1);
    }
    ctx.globalAlpha = 1;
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
    ctx.fillStyle = color;
    for (let i = 0; i <= steps; i++) {
      const t = (i + offset) / steps;
      if (t > 1) break;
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

  private text(t: string, x: number, y: number, color: string, size: number, align: CanvasTextAlign = "left") {
    const ctx = this.ctx;
    ctx.font = `bold ${size}px ${FONT}`;
    ctx.textAlign = align;
    ctx.textBaseline = "top";
    ctx.fillStyle = "#05060a";
    ctx.fillText(t, Math.round(x) + 1, Math.round(y) + 1);
    ctx.fillStyle = color;
    ctx.fillText(t, Math.round(x), Math.round(y));
  }

  private drawHazards() {
    const ctx = this.ctx;
    for (const h of this.hazards) {
      if (h.kind === "toxic") {
        const t = h.max > 0 ? h.life / h.max : 1;
        ctx.globalAlpha = 0.42 * (h.max > 0 ? Math.min(1, t * 3) : 1);
        ctx.fillStyle = "#5c9c1f";
        ctx.beginPath();
        ctx.arc(h.x, h.y, h.r, 0, TAU);
        ctx.fill();
        ctx.globalAlpha = 0.5;
        ctx.fillStyle = "#a8ff3d";
        for (let i = 0; i < 6; i++) {
          const a = h.seed + i * 1.05 + this.time * 0.6;
          ctx.fillRect(Math.round(h.x + Math.cos(a) * h.r * 0.6), Math.round(h.y + Math.sin(a) * h.r * 0.6), 2, 2);
        }
        ctx.globalAlpha = 1;
        continue;
      }
      if (h.kind === "well") {
        ctx.globalAlpha = 0.25;
        this.pixelCircle(h.x, h.y, h.r * (0.8 + 0.2 * Math.sin(this.time * 4)), "#a35cff", 1);
        ctx.globalAlpha = 0.55;
        this.pixelCircle(h.x, h.y, h.r * 0.4, "#f0d9ff", 1);
        ctx.globalAlpha = 1;
        continue;
      }
      if (h.kind === "gust") {
        ctx.globalAlpha = 0.18;
        for (let i = 0; i < 5; i++) {
          const gy = Math.round(h.y + Math.sin(this.time * 2 + i) * 10);
          this.pixelLine(A.x + i * 90, gy, A.x + i * 90 + 60, gy, "#cfd8ff", 1, 4, (this.time * 14) % 4);
        }
        ctx.globalAlpha = 1;
        continue;
      }
      if (h.kind === "icicle") {
        // Telegraph: shadow grows, then a warning line flashes.
        if (h.armed) {
          const blink = Math.floor(this.time * 16) % 2 === 0;
          ctx.globalAlpha = 0.3 + (h.fuse > 0.4 ? 0.15 : 0.4);
          if (blink) {
            this.pixelLine(h.x - 7, A.y, h.x - 7, h.y, "#ff2a4a", 1, 3);
            this.pixelLine(h.x + 7, A.y, h.x + 7, h.y, "#ff2a4a", 1, 3);
          }
          ctx.fillStyle = "rgba(150,200,255,0.35)";
          ctx.fillRect(Math.round(h.x - 7), Math.round(h.y - 2), 15, 4);
          ctx.globalAlpha = 1;
        } else {
          ctx.globalAlpha = 0.25;
          ctx.fillStyle = "#7fd8ff";
          ctx.fillRect(Math.round(h.x - 3), Math.round(h.y - 3), 7, 3);
          ctx.globalAlpha = 1;
        }
        continue;
      }
      if (h.kind === "vent") {
        ctx.fillStyle = "#3a1a12";
        ctx.fillRect(Math.round(h.x - h.r), Math.round(h.y - h.r), h.r * 2, h.r * 2);
        ctx.fillStyle = "#ff7a2f";
        ctx.fillRect(Math.round(h.x - h.r + 2), Math.round(h.y - h.r + 2), h.r * 2 - 4, h.r * 2 - 4);
        ctx.fillStyle = "#ffd34d";
        ctx.fillRect(Math.round(h.x - 3), Math.round(h.y - 3), 6, 6);
        if (h.armed) {
          const blink = Math.floor(this.time * 18) % 2 === 0;
          ctx.globalAlpha = blink ? 0.8 : 0.3;
          this.pixelCircle(h.x, h.y, h.r + 3 + Math.sin(this.time * 14) * 2, "#ff3b2f", 1);
          ctx.globalAlpha = 1;
          this.text("ERUPT", h.x, h.y - h.r - 10, "#ff6b4a", 6, "center");
        }
        continue;
      }
      const spr = hazardSprite(h.kind, h.flash > 0);
      ctx.fillStyle = "rgba(0,0,0,0.35)";
      ctx.fillRect(Math.round(h.x - h.r), Math.round(h.y + h.r - 1), h.r * 2, 2);
      this.sprite(spr, h.x, h.y);
      if (h.kind === "barrel" && h.maxHp > 1) {
        const w = 12;
        ctx.fillStyle = "#0a0b10";
        ctx.fillRect(Math.round(h.x - w / 2), Math.round(h.y - h.r - 6), w, 2);
        ctx.fillStyle = "#ff8c3d";
        ctx.fillRect(Math.round(h.x - w / 2), Math.round(h.y - h.r - 6), Math.ceil(w * Math.max(0, h.hp / h.maxHp)), 1);
      }
    }
  }

  private drawTurrets() {
    const ctx = this.ctx;
    for (const t of this.turrets) {
      if (t.life < 1.5 && Math.floor(this.time * 8) % 2 === 0) continue;
      ctx.fillStyle = "rgba(0,0,0,0.35)";
      ctx.fillRect(Math.round(t.x - 6), Math.round(t.y + 5), 13, 2);
      this.sprite(turretSprite(t.zap > 0 ? 1 : 0), t.x, t.y);
      ctx.fillStyle = "#9d7dff";
      ctx.fillRect(Math.round(t.x), Math.round(t.y - 9), 1, 2);
      if (t.zap > 0) {
        const x2 = t.x + Math.cos(t.ang) * 60;
        const y2 = t.y + Math.sin(t.ang) * 60;
        ctx.globalCompositeOperation = "lighter";
        this.pixelLine(t.x, t.y, x2, y2, "#8af7ff", 2, 2);
        this.pixelLine(t.x, t.y, x2, y2, "#ffffff", 1, 1);
        ctx.globalCompositeOperation = "source-over";
      }
      const w = 14;
      ctx.fillStyle = "#0a0b10";
      ctx.fillRect(Math.round(t.x - w / 2), Math.round(t.y - 13), w, 2);
      ctx.fillStyle = "#9d7dff";
      ctx.fillRect(Math.round(t.x - w / 2), Math.round(t.y - 13), Math.ceil(w * Math.max(0, t.life / 16)), 1);
    }
  }

  private drawFields() {
    const ctx = this.ctx;
    if (this.timeField.t > 0) {
      const f = this.timeField;
      const a = Math.min(0.4, f.t / 3.5 * 0.4);
      ctx.globalAlpha = a;
      this.pixelCircle(f.x, f.y, f.r, "#4fd8ff", 2);
      this.pixelCircle(f.x, f.y, f.r * 0.72, "#c06bff", 1);
      ctx.globalAlpha = a * 0.35;
      ctx.fillStyle = "#4fd8ff";
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    if (this.barrier.t > 0) {
      const b = this.barrier;
      const blink = b.t < 1 && Math.floor(this.time * 10) % 2 === 0;
      ctx.globalAlpha = blink ? 0.35 : 0.75;
      for (let x = b.x1; x < b.x2; x += 3) {
        const h = 4 + Math.sin(this.time * 8 + x) * 2;
        ctx.fillStyle = "#ffd34d";
        ctx.fillRect(Math.round(x), Math.round(b.y - h / 2), 2, Math.round(h));
        ctx.fillStyle = "#fff6d0";
        ctx.fillRect(Math.round(x), Math.round(b.y), 2, 1);
      }
      ctx.globalAlpha = 1;
    }
    const o = this.orbital;
    if (o.t >= 0) {
      // Painted crosshair, then the crossed X/Y beams.
      if (o.phase === 0) {
        const p = 1 - o.t / 1.05;
        ctx.globalAlpha = 0.5 + 0.5 * Math.sin(this.time * 20);
        this.pixelLine(o.x - 10, o.y - 10, o.x + 10, o.y + 10, "#ff4fd8", 1, 2);
        this.pixelLine(o.x + 10, o.y - 10, o.x - 10, o.y + 10, "#4ff0ff", 1, 2);
        ctx.globalAlpha = 1;
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(Math.round(o.x), Math.round(o.y), 2, 2);
        ctx.globalAlpha = p;
        this.pixelCircle(o.x, o.y, 16 * (1 - p) + 6, "#ffe14a", 1);
        ctx.globalAlpha = 1;
      } else {
        const a = Math.min(1, o.t / 1.1);
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = a * 0.85;
        for (const sign of [1, -1]) {
          const dx = sign * 0.6 * 400;
          const dy = sign * 0.8 * 400;
          this.pixelLine(o.x - dx, o.y - dy, o.x + dx, o.y + dy, "#ff4fd8", 11, 2);
          this.pixelLine(o.x - dx, o.y - dy, o.x + dx, o.y + dy, "#ffffff", 4, 1);
        }
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = "source-over";
      }
    }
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

      const teleFlash = e.tele > 0 && Math.floor(this.time * 20) % 2 === 0;
      const fuseFlash = e.fuse > 0 && Math.floor(this.time * 30) % 2 === 0;
      const spr = enemySprite(e.kind, e.elite, e.flash > 0 || teleFlash || fuseFlash);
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

  private drawPlayer() {
    const ctx = this.ctx;
    const p = this.player;
    if (p.invuln > 0 && p.dashT <= 0 && Math.floor(this.time * 24) % 2 === 0) return;
    const flip = Math.cos(p.aim) < 0;
    const alpha = p.phase > 0 ? 0.35 + 0.15 * Math.sin(this.time * 20) : 1;
    const x = Math.round(p.x);
    const y = Math.round(p.y);
    const pal = CHARACTERS[this.character].palette;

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
    if (aimBehind) this.drawHeldWeapon();
    this.sprite(characterSprite(this.character), x, y - 2, flip, alpha);
    if (!aimBehind) this.drawHeldWeapon();

    if (p.overdrive > 0) {
      ctx.globalAlpha = 0.5 + 0.3 * Math.sin(this.time * 18);
      this.pixelCircle(x, y, 10, "#ff7a2f", 1);
      ctx.globalAlpha = 1;
    }
    if (p.shield > 0 && (p.shieldDelay > 2.6 || this.character === "volt")) {
      ctx.globalAlpha = this.character === "volt" ? 0.18 + (p.shield / Math.max(1, p.maxShield)) * 0.2 : 0.4;
      this.pixelCircle(x, y - 1, 9, "#4fc3ff", 1);
      ctx.globalAlpha = 1;
    }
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
      this.text(t.text, t.x, t.y, t.color, t.size + pop, "center");
    }
    this.ctx.globalAlpha = 1;
  }

  private drawHud() {
    const ctx = this.ctx;
    const p = this.player;
    const c = CHARACTERS[this.character];

    // Top bar
    ctx.fillStyle = "rgba(7,8,14,0.94)";
    ctx.fillRect(0, 0, W, 27);
    ctx.fillStyle = "#4ff0ff";
    ctx.fillRect(0, 27, W / 2, 1);
    ctx.fillStyle = "#ff4fd8";
    ctx.fillRect(W / 2, 27, W / 2, 1);

    ctx.fillStyle = "#141826";
    ctx.fillRect(2, 2, 24, 23);
    ctx.fillStyle = c.palette.m;
    ctx.fillRect(2, 2, 24, 1);
    ctx.fillRect(2, 24, 24, 1);
    const cs = characterSprite(this.character);
    ctx.drawImage(cs, Math.round(14 - cs.width / 2), Math.round(13 - cs.height / 2) - 1);
    if (p.abilityCd > 0) {
      ctx.fillStyle = "rgba(0,0,0,0.6)";
      const h = Math.round(21 * (p.abilityCd / p.abilityMax));
      ctx.fillRect(3, 3 + (21 - h), 22, h);
    }

    this.text("HP", 30, 3, "#8b96a8", 6);
    ctx.fillStyle = "#2a1218";
    ctx.fillRect(42, 4, 96, 6);
    ctx.fillStyle = p.hp / p.maxHp > 0.3 ? "#4dff88" : Math.floor(this.time * 6) % 2 ? "#ff4a5a" : "#ff8a8a";
    ctx.fillRect(42, 4, Math.round(96 * Math.max(0, p.hp / p.maxHp)), 6);
    ctx.fillStyle = "rgba(255,255,255,0.3)";
    ctx.fillRect(42, 4, Math.round(96 * Math.max(0, p.hp / p.maxHp)), 1);
    this.text(`${Math.ceil(p.hp)}/${p.maxHp}`, 142, 3, "#e8f0f8", 6);

    this.text("SH", 30, 11, "#8b96a8", 6);
    ctx.fillStyle = "#0f1a2a";
    ctx.fillRect(42, 12, 96, 4);
    const shMax = Math.max(p.maxShield, p.shield, 1);
    ctx.fillStyle = "#4fc3ff";
    ctx.fillRect(42, 12, Math.round(96 * (p.shield / shMax)), 4);
    if (p.maxShield <= 0 && p.shield <= 0) this.text("NONE", 142, 11, "#4a5263", 6);
    else this.text(`${Math.ceil(p.shield)}`, 142, 11, "#9fdcff", 6);

    const ready = p.abilityCd <= 0;
    ctx.fillStyle = "#1a1530";
    ctx.fillRect(42, 19, 96, 3);
    ctx.fillStyle = ready ? (Math.floor(this.time * 4) % 2 ? c.palette.m : "#ffffff") : c.palette.d;
    ctx.fillRect(42, 19, Math.round(96 * (1 - p.abilityCd / p.abilityMax)), 3);
    this.text(ready ? `SPACE ${c.ability}` : `${c.ability} ${p.abilityCd.toFixed(1)}s`, 142, 18, ready ? c.palette.m : "#6a7488", 6);

    // status chips
    let chipX = 200;
    const chip = (label: string, col: string) => {
      this.text(label, chipX, 11, col, 6);
      chipX += label.length * 4 + 8;
    };
    if (p.overdrive > 0) chip(`OVERDRIVE ${p.overdrive.toFixed(1)}`, "#ff9a4d");
    if (this.drone) chip(`DRONE ${this.drone.t.toFixed(1)}`, "#7dfcff");
    if (p.phase > 0) chip(`PHASE ${p.phase.toFixed(1)}`, "#d2b8ff");
    if (p.nextCrit && p.phase <= 0) chip("CRIT READY", "#ffe14a");

    // center: hostiles
    const remaining = this.enemies.length + Math.max(0, this.toSpawn - this.spawned) + (this.bossPending > 0 ? 1 : 0);
    if (chipX <= 200) this.text(`HOSTILES ${remaining}`, 240, 4, "#ff6b7a", 6, "center");

    // combo badge
    if (this.streak >= 2) {
      const mult = this.comboMult();
      const col = mult >= 5 ? "#ff4fd8" : mult >= 3 ? "#ffb53d" : mult >= 2 ? "#ffe14a" : "#8b96a8";
      const bx = 330;
      ctx.fillStyle = "#141826";
      ctx.fillRect(bx, 3, 46, 21);
      ctx.fillStyle = col;
      ctx.fillRect(bx, 3, 46, 1);
      ctx.fillRect(bx, 23, Math.round(46 * Math.max(0, this.comboTimer / 2.6)), 1);
      this.text(`x${mult}`, bx + 4, 5, col, 10);
      this.text(`${this.streak}`, bx + 42, 6, "#e8f0f8", 6, "right");
      this.text("COMBO", bx + 42, 14, "#6a7488", 6, "right");
    }

    // score / wave
    this.text(String(this.score).padStart(7, "0"), 420, 3, "#ffffff", 10, "right");
    this.text(
      `${this.endless ? "ENDLESS" : `ST ${STAGES.findIndex((s) => s.id === this.stage) + 1}`} · W${this.wave}`,
      420, 15, this.wave % WAVES_PER_STAGE === 0 ? "#ff3355" : "#4ff0ff", 7, "right",
    );
    if (this.streak < 2) this.text(`BEST ${Math.max(this.best, this.score)}`, 384, 15, "#6a7488", 6, "right");

    // buttons
    const btns: [keyof typeof BTN, string][] = [
      ["mute", this.sfx.enabled ? "sound" : "mute"],
      ["pause", this.status === "paused" ? "play" : "pause"],
      ["full", "full"],
    ];
    for (const [key, icon] of btns) {
      const b = BTN[key];
      ctx.fillStyle = "#1a1f30";
      ctx.fillRect(b.x, b.y, BTN_SIZE, BTN_SIZE);
      ctx.fillStyle = "#3a4260";
      ctx.fillRect(b.x, b.y + BTN_SIZE - 1, BTN_SIZE, 1);
      ctx.drawImage(iconSprite(icon), b.x + 3, b.y + 3);
    }

    // Boss bar
    const boss = this.enemies.find((e) => e.kind === "boss" && !e.dead);
    if (boss) {
      const bw = 220;
      const bx = (W - bw) / 2;
      ctx.fillStyle = "rgba(7,8,14,0.85)";
      ctx.fillRect(bx - 3, 31, bw + 6, 13);
      this.text(`${this.bossName}${boss.phase === 2 ? " // PHASE 2" : ""}`, W / 2, 31, "#ff6b7a", 6, "center");
      ctx.fillStyle = "#3a0d16";
      ctx.fillRect(bx, 39, bw, 3);
      ctx.fillStyle = boss.phase === 2 ? (Math.floor(this.time * 8) % 2 ? "#ff3355" : "#ff7a2f") : "#ff3355";
      ctx.fillRect(bx, 39, Math.round(bw * Math.max(0, boss.hp / boss.maxHp)), 3);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(bx + bw / 2, 38, 1, 5);
    }

    // Bottom weapon bar
    const by = 244;
    if (this.touchHud) {
      this.drawTouchWeaponBar(by);
      return;
    }
    ctx.fillStyle = "rgba(7,8,14,0.94)";
    ctx.fillRect(0, by - 1, W, H - by + 1);
    ctx.fillStyle = "#2a3048";
    ctx.fillRect(0, by - 1, W, 1);
    const w = WEAPON_BY_ID[this.current];
    const s = this.inv[this.current];
    const rc = RARITY[w.rarity].color;
    ctx.fillStyle = "#141826";
    ctx.fillRect(3, by + 2, 30, 22);
    ctx.fillStyle = rc;
    ctx.fillRect(3, by + 2, 30, 1);
    ctx.fillRect(3, by + 23, 30, 1);
    const ws = weaponSprite(this.current, s.tier);
    ctx.drawImage(ws, Math.round(18 - ws.width / 2), Math.round(by + 13 - ws.height / 2));
    this.text(w.name.toUpperCase(), 37, by + 2, rc, 7);
    this.text(`${RARITY[w.rarity].label} ${"★".repeat(s.tier)}${"☆".repeat(3 - s.tier)}`, 37, by + 11, "#6a7488", 6);
    ctx.fillStyle = "#1a1f30";
    ctx.fillRect(37, by + 20, 90, 3);
    let label = "∞";
    if (w.heat) {
      ctx.fillStyle = s.overheated ? (Math.floor(this.time * 10) % 2 ? "#ff3355" : "#ffffff") : s.heat > 0.7 ? "#ff7a2f" : "#ffd34d";
      ctx.fillRect(37, by + 20, Math.round(90 * s.heat), 3);
      label = s.overheated ? "OVERHEAT" : `HEAT ${Math.round(s.heat * 100)}%`;
    } else if (w.ammo) {
      const max = this.maxAmmo(w.id);
      ctx.fillStyle = s.ammo / max < 0.25 ? "#ff4a5a" : rc;
      ctx.fillRect(37, by + 20, Math.round(90 * (s.ammo / max)), 3);
      label = `${s.ammo}/${max}`;
    } else {
      ctx.fillStyle = rc;
      ctx.fillRect(37, by + 20, 90, 3);
    }
    this.text(label, 152, by + 11, "#e8f0f8", 6, "right");

    const slotX = 156;
    const slotW = Math.floor((W - slotX - 4) / WEAPONS.length);
    for (let i = 0; i < WEAPONS.length; i++) {
      const wd = WEAPONS[i];
      const si = this.inv[wd.id];
      const x = slotX + i * slotW;
      const isCur = wd.id === this.current;
      const col = RARITY[wd.rarity].color;
      ctx.fillStyle = isCur ? "#232a40" : "#11141f";
      ctx.fillRect(x, by + 3, slotW - 1, 21);
      if (isCur) {
        ctx.fillStyle = col;
        ctx.fillRect(x, by + 3, slotW - 1, 1);
        ctx.fillRect(x, by + 23, slotW - 1, 1);
        ctx.fillRect(x, by + 3, 1, 21);
        ctx.fillRect(x + slotW - 2, by + 3, 1, 21);
      } else if (si.owned) {
        ctx.fillStyle = col;
        ctx.globalAlpha = 0.6;
        ctx.fillRect(x, by + 23, slotW - 1, 1);
        ctx.globalAlpha = 1;
      }
      const icon = weaponSprite(wd.id, 1);
      const empty = si.owned && wd.ammo > 0 && si.ammo <= 0;
      ctx.globalAlpha = si.owned ? (empty ? 0.35 : 1) : 0.12;
      // Scale any sprite down to fit the compact slot.
      const maxW = slotW - 5;
      const k = Math.min(1, maxW / icon.width, 20 / icon.height);
      const dw = Math.max(4, Math.round(icon.width * k));
      const dh = Math.max(4, Math.round(icon.height * k));
      ctx.drawImage(icon, Math.round(x + (slotW - 1 - dw) / 2), Math.round(by + 13 - dh / 2), dw, dh);
      ctx.globalAlpha = 1;
      if (isCur) this.text(String(wd.slot), x + 2, by + 3, "#aab4c8", 5);
      if (si.owned && si.tier > 1) this.text("+".repeat(si.tier - 1), x + slotW - 3, by + 3, col, 5, "right");
      if (si.overheated) {
        ctx.fillStyle = "#ff3355";
        ctx.fillRect(x + 1, by + 21, slotW - 3, 2);
      }
    }
  }

  /** Compact weapon strip used on phones: fits between the two thumb sticks. */
  private drawTouchWeaponBar(by: number) {
    const ctx = this.ctx;
    ctx.fillStyle = "rgba(7,8,14,0.9)";
    ctx.fillRect(96, by - 1, 288, H - by + 1);
    ctx.fillStyle = "#2a3048";
    ctx.fillRect(96, by - 1, 288, 1);

    const w = WEAPON_BY_ID[this.current];
    const s = this.inv[this.current];
    const rc = RARITY[w.rarity].color;
    ctx.fillStyle = "#141826";
    ctx.fillRect(100, by + 2, 26, 20);
    ctx.fillStyle = rc;
    ctx.fillRect(100, by + 2, 26, 1);
    ctx.fillRect(100, by + 21, 26, 1);
    const spr = weaponSprite(w.id, 1);
    if (spr.width > 24) {
      ctx.drawImage(spr, Math.round(113 - spr.width / 4), Math.round(by + 12 - spr.height / 4), Math.round(spr.width / 2), Math.round(spr.height / 2));
    } else {
      ctx.drawImage(spr, Math.round(113 - spr.width / 2), Math.round(by + 12 - spr.height / 2));
    }
    this.text(w.name.toUpperCase(), 132, by + 3, rc, 7);
    this.text(RARITY[w.rarity].label + (s.tier > 1 ? ` +${s.tier - 1}` : ""), 132, by + 12, "#6a7488", 6);

    ctx.fillStyle = "#1a1f30";
    ctx.fillRect(262, by + 15, 108, 5);
    let label = "∞";
    if (w.heat) {
      ctx.fillStyle = s.overheated
        ? Math.floor(this.time * 10) % 2 ? "#ff3355" : "#ffffff"
        : s.heat > 0.7 ? "#ff7a2f" : "#ffd34d";
      ctx.fillRect(262, by + 15, Math.round(108 * s.heat), 5);
      label = s.overheated ? "OVERHEAT" : `${Math.round(s.heat * 100)}%`;
    } else if (w.ammo) {
      const max = this.maxAmmo(w.id);
      ctx.fillStyle = s.ammo / max < 0.25 ? "#ff4a5a" : rc;
      ctx.fillRect(262, by + 15, Math.round(108 * (s.ammo / max)), 5);
      label = `${s.ammo}`;
    } else {
      ctx.fillStyle = rc;
      ctx.fillRect(262, by + 15, 108, 5);
    }
    this.text(label, 378, by + 6, "#e8f0f8", 9, "right");
    this.text("TAP SWAP", 132, by + 20, "#4a5263", 5);
  }

  private drawBanner() {
    const b = this.banner;
    if (!b) return;
    const ctx = this.ctx;
    const t = b.max - b.t;
    const alpha = Math.min(1, b.t * 2.5, t * 6);
    ctx.globalAlpha = alpha;
    const y = 92;
    ctx.fillStyle = "rgba(6,7,12,0.88)";
    ctx.fillRect(0, y, W, 46);
    if (b.color === "#ff3355") {
      for (let x = -20 + ((this.time * 40) % 20); x < W; x += 20) {
        ctx.fillStyle = "rgba(255,51,85,0.25)";
        ctx.fillRect(Math.round(x), y, 8, 3);
        ctx.fillRect(Math.round(x) + 6, y + 43, 8, 3);
      }
    }
    ctx.fillStyle = b.color;
    ctx.fillRect(0, y, W, 1);
    ctx.fillRect(0, y + 45, W, 1);
    const slide = Math.max(0, 1 - t * 5) * 40;
    const flicker = b.color === "#ff3355" && Math.floor(this.time * 8) % 2 === 0 ? "#ffffff" : b.color;
    this.text(b.text, W / 2 - slide, y + 8, flicker, 18, "center");
    this.text(b.sub, W / 2 + slide, y + 31, "#c8d0e0", 7, "center");
    ctx.globalAlpha = 1;
  }
}

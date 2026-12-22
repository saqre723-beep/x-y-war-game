export type Rarity = "common" | "rare" | "epic" | "legendary";
export type CharacterId =
  | "vector" | "blaze" | "volt" | "phantom"
  | "titan" | "nova" | "viper" | "aegis";
export type WeaponId =
  | "pistol" | "smg" | "shotgun" | "plasma" | "cryo" | "flame"
  | "saw" | "chain" | "rocket" | "katana" | "rail" | "blackhole"
  | "hammer" | "disc" | "mortar" | "mirror" | "acid" | "tesla"
  | "bow" | "orbital";
export type StageId =
  | "foundry" | "cryo" | "magma" | "biolab" | "spire" | "voidrift";
export type GameStatus =
  | "menu" | "playing" | "paused" | "upgrade" | "gameover" | "stageclear";
export type DamageKind =
  | "basic" | "fire" | "cryo" | "saw" | "plasma" | "explosive"
  | "lightning" | "rail" | "melee" | "void" | "shock" | "acid" | "beam";
export type EnemyKind =
  | "grunt" | "runner" | "sniper" | "brute" | "splitter" | "mini"
  | "bomber" | "mage" | "support" | "boss";
export type UpgradeId =
  | "firerate" | "vamp" | "pierce" | "recharge" | "shield" | "twin"
  | "damage" | "speed" | "vital" | "crit" | "ammo" | "magnet";

/** Environmental hazard archetypes, one set per stage. */
export type HazardKind =
  | "barrel"      // explosive prop, chain-reacts
  | "icepillar"   // breakable cover
  | "icicle"      // falls from ceiling after a telegraph
  | "vent"        // lava vent: telegraph then erupt
  | "toxic"       // slow + light damage-over-time puddle
  | "glass"       // breakable glass barricade
  | "gust"        // wind that pushes projectiles
  | "well";       // temporary gravity well

export interface Hazard {
  kind: HazardKind;
  id: number;
  x: number;
  y: number;
  r: number;
  hp: number;
  maxHp: number;
  life: number;      // remaining seconds (temporary hazards)
  max: number;       // total lifetime, 0 = permanent
  fuse: number;      // countdown for vents / icicles
  armed: boolean;    // telegraph shown
  dead: boolean;
  flash: number;
  seed: number;
}

export interface Turret {
  x: number;
  y: number;
  life: number;
  cd: number;
  ang: number;
  hp: number;
  zap: number;
  dead: boolean;
}

export interface StageDef {
  id: StageId;
  name: string;
  sub: string;
  bossName: string;
  hazard: HazardKind[];
  /** Base ground / wall colours. */
  palette: { floor: string; floorAlt: string; deep: string; accent: string; glow: string; tint: string };
  /** Multiplies projectile drag while airborne (wind). */
  wind: number;
  /** Ambient particle colour. */
  ambient: string;
  musicRoot: number;
}

export interface WeaponDef {
  id: WeaponId;
  slot: number;
  name: string;
  rarity: Rarity;
  desc: string;
  tag: string;
  color: string;
  glow: string;
  /** Seconds between shots. */
  rate: number;
  damage: number;
  /** Max ammo. 0 means infinite (or heat based). */
  ammo: number;
  /** Heat added per shot. 0 means no heat system. */
  heat: number;
  recoil: number;
  shake: number;
  dk: DamageKind;
  speed: number;
}

export interface CharacterDef {
  id: CharacterId;
  name: string;
  role: string;
  perk: string;
  ability: string;
  abilityDesc: string;
  hp: number;
  shield: number;
  speed: number;
  crit: number;
  cooldown: number;
  palette: Record<string, string>;
}

export interface UpgradeDef {
  id: UpgradeId;
  name: string;
  desc: string;
  color: string;
  max: number;
}

export interface UpgradeChoice extends UpgradeDef {
  level: number;
}

export interface GameSnapshot {
  status: GameStatus;
  score: number;
  best: number;
  wave: number;
  stage: StageId;
  stageIndex: number;
  stageCount: number;
  wavesPerStage: number;
  endless: boolean;
  stageClear: boolean;
  unlocked: StageId[];
  kills: number;
  maxCombo: number;
  character: CharacterId;
  soundOn: boolean;
  musicOn: boolean;
  choices: UpgradeChoice[];
  newBest: boolean;
  abilityPct: number;
  weaponsOwned: number;
}

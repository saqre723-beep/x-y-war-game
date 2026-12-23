export type Rarity = "common" | "rare" | "epic" | "legendary";
export type CharacterId = "vector" | "blaze" | "volt" | "phantom" | "nova" | "glace" | "aegis" | "razor" | "goku" | "vegeta";
export type WeaponId =
  | "pistol"
  | "smg"
  | "shotgun"
  | "plasma"
  | "cryo"
  | "flame"
  | "saw"
  | "chain"
  | "rocket"
  | "katana"
  | "rail"
  | "blackhole"
  | "burst"
  | "revolver"
  | "grenade"
  | "needler"
  | "swarm"
  | "prism"
  | "vulcan"
  | "meteor"
  | "kiblast"
  | "barrage";
export type StageId = "docks" | "foundry" | "vault" | "sprawl" | "temple" | "core" | "endless";
export type GameStatus = "menu" | "playing" | "paused" | "upgrade" | "gameover" | "victory";
export type DamageKind =
  | "basic"
  | "fire"
  | "cryo"
  | "saw"
  | "plasma"
  | "explosive"
  | "lightning"
  | "rail"
  | "melee"
  | "void"
  | "toxin";
export type EnemyKind =
  | "grunt"
  | "runner"
  | "sniper"
  | "brute"
  | "splitter"
  | "mini"
  | "bomber"
  | "mage"
  | "support"
  | "boss"
  | "rival";
export type UpgradeId =
  | "firerate"
  | "vamp"
  | "pierce"
  | "recharge"
  | "shield"
  | "twin"
  | "damage"
  | "speed"
  | "vital"
  | "crit"
  | "ammo"
  | "magnet";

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
  /** Icon standing in for the perk text on small cards. */
  perkIcon: string;
  ability: string;
  abilityDesc: string;
  hp: number;
  shield: number;
  speed: number;
  crit: number;
  cooldown: number;
  palette: Record<string, string>;
  /** Signature weapon carried into every run with this hero. */
  signature?: WeaponId;
}

export interface StageTheme {
  /** The two floor tile shades, as "r,g,b". */
  floor: [string, string];
  /** Neon accents for lamps, glows and the frame. */
  glow: [string, string, string];
  /** Color behind everything. */
  deep: string;
}

export type BossAttack = "ring" | "burst" | "spiral" | "summon" | "beam";

export interface StageDef {
  id: StageId;
  /** 1-6, or 0 for Endless. */
  num: number;
  name: string;
  boss: string;
  /** Waves to clear, the last one being the boss. 0 means it never ends. */
  waves: number;
  /** Added to the wave number when scaling enemies. */
  level: number;
  /** Weapons waiting on the floor at the start, to make up for a fresh loadout. */
  supply: number;
  theme: StageTheme;
  /** How much more often an enemy type appears here. */
  mix: Partial<Record<EnemyKind, number>>;
  /** Boss attack order for phases 1 and 2. */
  attacks: [BossAttack[], BossAttack[]];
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

/** Everything the interface needs to draw itself, sent about ten times a second during play. */
export interface GameSnapshot {
  status: GameStatus;
  stage: StageId;
  wave: number;
  hostiles: number;
  /** Share of the current wave already beaten, 0-1. */
  waveDone: number;
  score: number;
  best: number;
  newBest: boolean;
  kills: number;
  maxCombo: number;
  combo: number;
  boss: { name: string; left: number; phase: number } | null;
  character: CharacterId;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  /** Ability recharge, 0-1. */
  abilityPct: number;
  abilityActive: boolean;
  soundOn: boolean;
  choices: UpgradeChoice[];
  weapon: WeaponId;
  weaponTier: number;
  /** Ammo left, or cooling headroom for heat weapons, 0-1. */
  weaponLeft: number;
  weaponLow: boolean;
  /** Weapons carried right now, in slot order. */
  carried: { id: WeaponId; tier: number; empty: boolean }[];
  /** The stage rival while it is on the field. */
  rival: { name: string; left: number; phase: number; color: string } | null;
  fps: number;
}

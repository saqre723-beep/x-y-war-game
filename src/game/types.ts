export type Rarity = "common" | "rare" | "epic" | "legendary";
export type CharacterId = "vector" | "blaze" | "volt" | "phantom";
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
  | "blackhole";
export type GameStatus = "menu" | "playing" | "paused" | "upgrade" | "gameover";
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
  | "void";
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
  | "boss";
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
  kills: number;
  maxCombo: number;
  character: CharacterId;
  soundOn: boolean;
  choices: UpgradeChoice[];
  newBest: boolean;
  abilityPct: number;
  weaponsOwned: number;
}

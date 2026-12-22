import type {
  CharacterDef,
  CharacterId,
  Rarity,
  UpgradeDef,
  WeaponDef,
  WeaponId,
} from "./types";

export const W = 480;
export const H = 270;

export const RARITY: Record<Rarity, { label: string; color: string }> = {
  common: { label: "COMMON", color: "#b9c3d6" },
  rare: { label: "RARE", color: "#3fa9ff" },
  epic: { label: "EPIC", color: "#c06bff" },
  legendary: { label: "LEGENDARY", color: "#ffb53d" },
};

export const WEAPONS: WeaponDef[] = [
  {
    id: "pistol", slot: 1, name: "Pulse Pistol", rarity: "common", tag: "INFINITE",
    desc: "Snappy, reliable starter sidearm. Never runs dry.",
    color: "#4ff0ff", glow: "#c9fbff", rate: 0.22, damage: 2.2, ammo: 0, heat: 0,
    recoil: 1.5, shake: 0, dk: "basic", speed: 240,
  },
  {
    id: "smg", slot: 2, name: "Twin SMGs", rarity: "common", tag: "RAPID SPRAY",
    desc: "Dual rapid-fire spray that ejects flying pixel shell casings.",
    color: "#ffd34d", glow: "#fff2b0", rate: 0.07, damage: 1.05, ammo: 260, heat: 0,
    recoil: 1, shake: 0.3, dk: "basic", speed: 250,
  },
  {
    id: "shotgun", slot: 3, name: "Tactical Shotgun", rarity: "common", tag: "5 PELLETS",
    desc: "Five-pellet cone with brutal close-range knockback.",
    color: "#ff9a4d", glow: "#ffe0b8", rate: 0.62, damage: 1.6, ammo: 40, heat: 0,
    recoil: 4, shake: 2, dk: "basic", speed: 230,
  },
  {
    id: "plasma", slot: 4, name: "Plasma Rifle", rarity: "rare", tag: "ARMOR SHRED",
    desc: "Charged energy bolts that punch through shields and armor.",
    color: "#7dff6b", glow: "#d9ffcf", rate: 0.34, damage: 5, ammo: 60, heat: 0,
    recoil: 2.5, shake: 0.8, dk: "plasma", speed: 200,
  },
  {
    id: "cryo", slot: 5, name: "Cryo Blaster", rarity: "rare", tag: "FREEZE",
    desc: "Icy shards slow targets, then freeze them solid.",
    color: "#7fd8ff", glow: "#e3f8ff", rate: 0.15, damage: 1.3, ammo: 120, heat: 0,
    recoil: 1, shake: 0, dk: "cryo", speed: 215,
  },
  {
    id: "flame", slot: 6, name: "Flamethrower", rarity: "rare", tag: "BURN",
    desc: "Continuous fire stream that sets enemies ablaze. Uses heat.",
    color: "#ff7a2f", glow: "#ffd27a", rate: 0.035, damage: 0.5, ammo: 0, heat: 0.018,
    recoil: 0.5, shake: 0, dk: "fire", speed: 130,
  },
  {
    id: "saw", slot: 7, name: "Bouncing Saw", rarity: "epic", tag: "RICOCHET",
    desc: "Spinning blades ricochet off walls and shred crowds.",
    color: "#e0e6f0", glow: "#ffffff", rate: 0.5, damage: 3.2, ammo: 30, heat: 0,
    recoil: 2, shake: 0.5, dk: "saw", speed: 175,
  },
  {
    id: "chain", slot: 8, name: "Chain Lightning", rarity: "epic", tag: "ARC x4",
    desc: "Electric arcs jump between nearby enemies. Uses heat.",
    color: "#8af7ff", glow: "#ffffff", rate: 0.3, damage: 3.4, ammo: 0, heat: 0.11,
    recoil: 1.5, shake: 0.6, dk: "lightning", speed: 0,
  },
  {
    id: "rocket", slot: 9, name: "Rocket Launcher", rarity: "epic", tag: "SPLASH",
    desc: "Heavy explosive rockets with smoke trails and big shake.",
    color: "#ff4a4a", glow: "#ffc16b", rate: 0.9, damage: 9, ammo: 16, heat: 0,
    recoil: 5, shake: 3, dk: "explosive", speed: 150,
  },
  {
    id: "katana", slot: 10, name: "Cyber Katana", rarity: "epic", tag: "DEFLECT",
    desc: "Energy slash that cuts close foes and reflects bullets.",
    color: "#ff4fd8", glow: "#ffd0f5", rate: 0.3, damage: 6, ammo: 0, heat: 0.14,
    recoil: 0, shake: 0.8, dk: "melee", speed: 0,
  },
  {
    id: "rail", slot: 11, name: "Railgun Sniper", rarity: "legendary", tag: "PIERCE ALL",
    desc: "Brief charge, then a beam that pierces every enemy in line.",
    color: "#ffe14a", glow: "#ffffff", rate: 1.1, damage: 22, ammo: 12, heat: 0,
    recoil: 6, shake: 4, dk: "rail", speed: 0,
  },
  {
    id: "blackhole", slot: 12, name: "Black Hole Cannon", rarity: "legendary", tag: "GRAVITY",
    desc: "Gravity orb drags enemies inward before detonating.",
    color: "#a35cff", glow: "#f0d9ff", rate: 1.7, damage: 14, ammo: 6, heat: 0,
    recoil: 4, shake: 2, dk: "void", speed: 115,
  },
];

export const WEAPON_BY_ID = Object.fromEntries(
  WEAPONS.map((w) => [w.id, w]),
) as Record<WeaponId, WeaponDef>;

export const CHARACTER_LIST: CharacterDef[] = [
  {
    id: "vector", name: "VECTOR", role: "STRIKER",
    perk: "Balanced stats and a starter shield.",
    ability: "NEON DASH", abilityDesc: "Burst dash with afterimages and brief invincibility.",
    hp: 100, shield: 20, speed: 76, crit: 0.05, cooldown: 1.4,
    palette: { m: "#2fd8ff", d: "#126a8f", a: "#e9fbff", v: "#ff4fd8", y: "#ffffff" },
  },
  {
    id: "blaze", name: "BLAZE", role: "HEAVY",
    perk: "+40 max HP. +20% fire & explosive damage.",
    ability: "OVERDRIVE", abilityDesc: "Fire 80% faster for 4 seconds.",
    hp: 140, shield: 0, speed: 68, crit: 0.05, cooldown: 12,
    palette: { m: "#ff7a2f", d: "#8f3418", a: "#ffd34d", v: "#fff1a8", y: "#ffd34d" },
  },
  {
    id: "volt", name: "VOLT", role: "TECH",
    perk: "Energy shield that regenerates out of combat.",
    ability: "MINI-DRONE", abilityDesc: "Deploys an auto-firing drone for 10 seconds.",
    hp: 90, shield: 60, speed: 74, crit: 0.05, cooldown: 16,
    palette: { m: "#ffe14a", d: "#2a7f86", a: "#7dfcff", v: "#7dfcff", y: "#ffffff" },
  },
  {
    id: "phantom", name: "PHANTOM", role: "GHOST",
    perk: "Fastest runner with 20% crit chance.",
    ability: "PHASE STEALTH", abilityDesc: "Bullets pass through. Next shot deals a triple crit.",
    hp: 85, shield: 10, speed: 88, crit: 0.2, cooldown: 9,
    palette: { m: "#b48cff", d: "#3b2470", a: "#e8dcff", v: "#7dffcf", y: "#ffffff" },
  },
];

export const CHARACTERS = Object.fromEntries(
  CHARACTER_LIST.map((c) => [c.id, c]),
) as Record<CharacterId, CharacterDef>;

export const UPGRADES: UpgradeDef[] = [
  { id: "firerate", name: "RAPID TRIGGER", desc: "+20% fire rate", color: "#ffd34d", max: 5 },
  { id: "vamp", name: "VAMPIRIC KILLS", desc: "Heal 2 HP per kill", color: "#ff4a5a", max: 4 },
  { id: "pierce", name: "PIERCING ROUNDS", desc: "Bullets pierce +1 enemy", color: "#4ff0ff", max: 3 },
  { id: "recharge", name: "FASTER ABILITY", desc: "-20% ability cooldown", color: "#7dffcf", max: 4 },
  { id: "shield", name: "EXTRA SHIELD", desc: "+25 max shield, refilled", color: "#4fa8ff", max: 4 },
  { id: "twin", name: "TWIN PROJECTILE", desc: "Fire an extra projectile", color: "#ff9a4d", max: 2 },
  { id: "damage", name: "HEAVY HITTER", desc: "+15% damage", color: "#ff6b3d", max: 5 },
  { id: "speed", name: "FLEET FOOT", desc: "+10% move speed", color: "#9dff6b", max: 3 },
  { id: "vital", name: "VITAL CORE", desc: "+25 max HP and heal", color: "#4dff88", max: 4 },
  { id: "crit", name: "LUCKY STRIKE", desc: "+7% crit chance", color: "#ffe14a", max: 4 },
  { id: "ammo", name: "DEEP POCKETS", desc: "+30% max ammo, refilled", color: "#e0c070", max: 3 },
  { id: "magnet", name: "PICKUP MAGNET", desc: "+50% pickup range", color: "#c06bff", max: 2 },
];

import { CHARACTERS, WEAPON_BY_ID } from "./data";
import type { CharacterId, EnemyKind, WeaponId } from "./types";

type Palette = Record<string, string>;
const cache = new Map<string, HTMLCanvasElement>();
const metaCache = new Map<string, { w: number; h: number; my: number }>();

/** Bakes a text pixel map into a crisp offscreen canvas (cached). */
export function makeSprite(key: string, map: string[], palette: Palette, halo?: string) {
  const hit = cache.get(key);
  if (hit) return hit;
  const w = Math.max(...map.map((r) => r.length));
  const h = map.length;
  const pad = halo ? 1 : 0;
  const c = document.createElement("canvas");
  c.width = w + pad * 2;
  c.height = h + pad * 2;
  const ctx = c.getContext("2d");
  if (!ctx) return c;
  if (halo) {
    ctx.globalAlpha = 0.75;
    ctx.fillStyle = halo;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < map[y].length; x++) {
        if (map[y][x] === ".") continue;
        ctx.fillRect(x + pad - 1, y + pad, 1, 1);
        ctx.fillRect(x + pad + 1, y + pad, 1, 1);
        ctx.fillRect(x + pad, y + pad - 1, 1, 1);
        ctx.fillRect(x + pad, y + pad + 1, 1, 1);
      }
    }
    ctx.globalAlpha = 1;
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < map[y].length; x++) {
      const color = palette[map[y][x]];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(x + pad, y + pad, 1, 1);
    }
  }
  cache.set(key, c);
  return c;
}

function whiteOf(map: string[]): Palette {
  const p: Palette = {};
  map.join("").split("").forEach((ch) => {
    if (ch !== ".") p[ch] = "#ffffff";
  });
  return p;
}

const BASE: Palette = {
  k: "#12141c", g: "#4a5263", l: "#8b96a8", w: "#f4f7ff", b: "#6b4428",
  o: "#2b3040", r: "#e34a4a", y: "#ffd34d",
};

const WEAPON_MAPS: Record<WeaponId, string[]> = {
  pistol: [
    ".kkkkkkkkkk.",
    "kllllllllAAk",
    "kggggggggggk",
    "kgokkkkkkkk.",
    "kgok.k......",
    "koo.k.......",
    "kkk.........",
  ],
  smg: [
    "..kkkkkkkkkkkk.",
    ".kllllllllllAAk",
    ".kogggggggggk..",
    "kkkkgokkkkkk...",
    "kllllllllllAAk.",
    "kogggggggggk...",
    "kokkgokk.......",
    "....kok........",
    "....kk.........",
  ],
  shotgun: [
    "...kkkkkkkkkkkkkk.",
    "kkkbbkllllllllllAk",
    "kbbbbkgggggggggggk",
    "kbbbkkgkkkobbbbkk.",
    "kbbk..ok...kkkk...",
    "kkk...kk..........",
  ],
  plasma: [
    ".....kkkkkk.......",
    "..kkkaAAAAakkkkk..",
    ".kllllllllllllllkk",
    "kgggaAwAwAaggggAAk",
    "kgggggggggggggggk.",
    "kgokkkgokkkkkkkk..",
    "koo..kgok.........",
    "kkk...kk..........",
  ],
  cryo: [
    "......kkk.........",
    ".kkkkkAAAkkkkk....",
    "kllllaAwAalllllkk.",
    "kgggggaAagggggAAAk",
    "kgggokkkkkgggkkkk.",
    "kgok.kgok.kkk.....",
    "koo...kk..........",
    "kkk...............",
  ],
  flame: [
    "..kkk.............",
    ".kryrk.kkkkkkkk...",
    ".kryrkkllllllllkkk",
    "kgggggggggggggokAk",
    "kgggggggggggggokAk",
    "kgokkkgokkkkkkkkkk",
    "koo..kgok.........",
    "kkk...kk..........",
  ],
  saw: [
    "........kkkk......",
    ".......kAllAk.....",
    ".kkkkkkkAwwAkkkk..",
    "klllllllkAAkllllk.",
    "kgggggggggggggggAk",
    "kgokkkgokkkkkkkkk.",
    "koo..kgok.........",
    "kkk...kk..........",
  ],
  chain: [
    ".....k...k........",
    "..kkkAkkkAkkkkk...",
    ".kllllllllllllllk.",
    "kgggAgggAgggAggAAk",
    "kgggggggggggggggk.",
    "kgokkkgokkkkkkk...",
    "koo..kgok.........",
    "kkk...kk..........",
  ],
  rocket: [
    "..kkkkkkkkkkkkkkk.",
    ".kgggggggggggggrrk",
    "kllllllllllllllAwk",
    "kgggggggggggggggrk",
    ".kkkkgokkkkkgokkk.",
    "....kgok...kgok...",
    "....kkk.....kk....",
  ],
  katana: [
    "...k..............",
    "..kak.......kkkkk.",
    "kkkakkkkkkkkAwwwwk",
    "kbbbakAAAAAAAAAAk.",
    "kkkakkkkkkkkkkkk..",
    "..kak.............",
    "...k..............",
  ],
  rail: [
    "......kkkkkk........",
    "..kkkkAAAAAAkkkkkkk.",
    "kllllllllllllllllAAk",
    "kgggAwAwAgggggggggk.",
    "kgggokkkkkkkokkkkk..",
    "kgok.kgok..ko.......",
    "koo...kk............",
    "kkk.................",
  ],
  blackhole: [
    "......kkkkk.......",
    "....kkAAAAAkk.....",
    ".kkkAAwwwwwAAkkkk.",
    "kllkAwkkkkwAlllAAk",
    "kggkAwkkkkwAgggAAk",
    ".kkkAAwwwwwAAkkkk.",
    "..kgokAAAAAkk.....",
    "..kkk.kkkkk.......",
  ],
  hammer: [
    "..kkkkkkkkkkk..",
    ".klllllllllllk.",
    "kgaAAAAAAAAAAgk",
    "kgaAAkkkkkAAAgk",
    "kggaAAkkkAAAggk",
    ".kgggaAAAggggk.",
    "..kgggggggggk..",
    "...kgokkgokk...",
    "...kgok.kgok...",
    "...kkk...kk....",
  ],
  disc: [
    "...kkkkkkkk...",
    "..kAAAAAAwAk..",
    ".kAAkkkkkkwAk.",
    "kAAkgggggkwAAk",
    "kAAkgokkkkwAAk",
    "kAAkgggggkwAAk",
    ".kAAkkkkkkwAk.",
    "..kAAAAAAwAk..",
    "...kkkkkkkk...",
    "..kk.......kk.",
  ],
  mortar: [
    "..kkkkkkkkkkkkk.",
    ".kgggggggggggggk",
    "klllllllllllllAk",
    "kggggggggggggggk",
    ".kkkkgokkkkgokk.",
    "...kgokkkkgok...",
    "...kok...kok....",
    "...kk.....kk....",
  ],
  mirror: [
    "......kkkkk......",
    "..kkkkAAAAAkkkkk.",
    ".kllllllllllllllk",
    "kgggaAAAAAAAggAAk",
    "kggggokkgokkggggk",
    "kgok.kgokkgok.kk.",
    "koo..kgok.kok....",
    "kkk...kk...kk....",
  ],
  acid: [
    "...kkk.kkkkkk....",
    "..kaakkklllllkkk.",
    ".kaaakkllllllllAk",
    "kgggggggggggggokA",
    "kgggggggggggggokA",
    "kgokkkgokkkkkkkkk",
    "koo..kgok........",
    "kkk...kk.........",
  ],
  tesla: [
    ".....kkkk.....",
    "...kkaAAAakk..",
    "..kAAAAwAAAAk.",
    "..kAAkkkkkAAk.",
    "...kAAwAAwk...",
    "....kggggk....",
    "..kllkllkllk..",
    ".kgggggggggggk",
    "kgogggggggggok",
    "kkkkkkkkkkkkkk",
    "..kgok..kgok..",
  ],
  bow: [
    "....kkkkk......",
    "..kkAAAAAkk....",
    ".kAAkkkkkAAk...",
    "kAAkg...kgAAk..",
    "kAAkg....kwAk..",
    "kAAkg...kgAAk..",
    ".kAAkkkkkAAk...",
    "..kkAAAAAkk....",
    "....kkkkk..w...",
    "...kgokk..wk...",
    "...kgok.wkw....",
    "...kkk.wk......",
  ],
  orbital: [
    "......kkkk......",
    "...kkkAAAAkkk...",
    "..kAAkkggkkAAk..",
    ".kAAkgggggkAAAk.",
    "kAAkggkkkggkAAAk",
    "kAAkggkkkggkAAAk",
    ".kAAkgggggkAAAk.",
    "..kAAkkggkkAAk..",
    "...kkkAAAAkkk...",
    ".....kkkk.......",
    "...kgokk........",
    "...kkkk.........",
  ],
};

function weaponMap(id: WeaponId, tier: number) {
  const src = WEAPON_MAPS[id];
  const width = Math.max(...src.map((r) => r.length));
  let my = 0;
  let best = -1;
  src.forEach((row, i) => {
    const last = row.replace(/\.+$/, "").length;
    if (last > best) {
      best = last;
      my = i;
    }
  });
  const ext = (tier - 1) * 2;
  const map = src.map((row, i) => {
    let r = row.padEnd(width + ext, ".");
    if (ext > 0 && (i === my || (tier >= 3 && i === my - 1 && id !== "katana"))) {
      const head = row.replace(/\.+$/, "");
      r = (head + "A".repeat(ext + (width - head.length))).padEnd(width + ext, ".");
      if (i !== my) r = r.slice(0, head.length) + "k".repeat(ext) + r.slice(head.length + ext);
    }
    return r;
  });
  return { map, my };
}

export function weaponSprite(id: WeaponId, tier = 1) {
  const def = WEAPON_BY_ID[id];
  const { map } = weaponMap(id, tier);
  const palette = { ...BASE, a: def.color, A: tier >= 2 ? def.glow : def.color };
  return makeSprite(`w-${id}-${tier}`, map, palette, tier >= 3 ? def.color : undefined);
}

export function weaponMeta(id: WeaponId, tier = 1) {
  const key = `${id}-${tier}`;
  const hit = metaCache.get(key);
  if (hit) return hit;
  const spr = weaponSprite(id, tier);
  const { my } = weaponMap(id, tier);
  const meta = { w: spr.width, h: spr.height, my: my + (tier >= 3 ? 1 : 0) };
  metaCache.set(key, meta);
  return meta;
}

const CHAR_MAPS: Record<CharacterId, string[]> = {
  vector: [
    "...kkkk...",
    "..kmmmmk..",
    ".kmmmvvvk.",
    ".kmmmmmmk.",
    "..kkddkk..",
    ".kmmaammk.",
    "kmmdaadmmk",
    "kakmmmmkak",
    "k.kddddk.k",
    "..kmmmmk..",
  ],
  blaze: [
    "....kyyk....",
    "...kmyymk...",
    "..kmmmvvvk..",
    "..kmmmmmmk..",
    ".kkkkddkkkk.",
    "kmmmmaammmmk",
    "kmmddaaddmmk",
    "kddkmmmmkddk",
    "kmmkddddkmmk",
    ".kkkmmmmkkk.",
  ],
  volt: [
    "....ka....",
    "...kmmk...",
    "..kmmvvk..",
    "..kmmmmk..",
    ".kkkddkkk.",
    "kammaammak",
    "kmmdaadmmk",
    "kakmmmmkak",
    "k.kddddk.k",
    "..kmmmmk..",
  ],
  phantom: [
    "...kkkk...",
    "..kddddk..",
    ".kddmvvdk.",
    ".kdmmmmdk.",
    ".kddmmddk.",
    "kddmaamddk",
    "kdmmaammdk",
    ".kdmmmmdk.",
    ".kddmmddk.",
    "..kddddk..",
  ],
  titan: [
    "..kkkkkkkk..",
    ".kmmmmmmmmk.",
    "kmmeemmmmek.",
    "kmmmmmmmmmk.",
    "kkykkkkkkyk.",
    "kmmmmaammmk.",
    "kmmddaaddmk.",
    "kmkmmmmmmkm.",
    "kkkddkkddkkk",
    "..kmmkkmk...",
  ],
  nova: [
    "....kaak...",
    "...kmmmk...",
    "..kmmvvkk..",
    "..kmmmmk...",
    ".kkkddkkkk.",
    "kammaammaak",
    "kmmdaaadmk.",
    "kammmmmmak.",
    "kakddddkak.",
    "..kmmmmk...",
  ],
  viper: [
    "....kkk....",
    "...kmvk....",
    "..kmmmmk...",
    ".kkkkkkkk..",
    "..keeeek...",
    "..kssssk...",
    ".kmmmmmmk..",
    "kmvammavmk.",
    "kmmvaavmmk.",
    "kmmmmmmmmk.",
    "kmmkmmkmmk.",
    ".kk.kk.kk..",
  ],
  aegis: [
    "..kkkkkkkk..",
    ".kmmmmmmmmk.",
    "kmmeemmmmek.",
    "kmmmmmmmmmk.",
    "kkkkvavkkkk.",
    "kmmmvavmmmk.",
    "kmmmmaammmk.",
    "kmmdaaaadmk.",
    "kmmmmmmmmmk.",
    ".kmmkmmkmmk.",
    "..kk.kk.kk..",
  ],
};

export function characterSprite(id: CharacterId, flash = false) {
  const map = CHAR_MAPS[id];
  const palette = flash ? whiteOf(map) : { k: "#0a0c12", ...CHARACTERS[id].palette };
  return makeSprite(`c-${id}-${flash ? 1 : 0}`, map, palette);
}

const ENEMY_MAPS: Record<EnemyKind, string[]> = {
  grunt: [
    "..kkkkkk..",
    ".kooooook.",
    ".kssssssk.",
    ".ksesseskk",
    "..kkkkkk..",
    ".kmmmmmmk.",
    "kmmdmmdmmk",
    "kskmmmmksk",
    "..kdkkdk..",
    "..kk..kk..",
  ],
  runner: [
    "k......k",
    "mk....km",
    ".kmmmmk.",
    "kmeemeek",
    "kmmmmmmk",
    ".kdmmdk.",
    "kd.kk.dk",
    "k......k",
  ],
  sniper: [
    ".....kk.....",
    "....kmmk....",
    "..kkmmmmkk..",
    ".kddmmmmddk.",
    "kmmmmeemmmmk",
    ".kddmmmmddk.",
    "..kk.kk.kk..",
    "..k..kk..k..",
  ],
  brute: [
    "....kkkkkkkk....",
    "...kmmmmmmmmk...",
    "..kmmeemmeemmk..",
    "..kmmmmmmmmmmk..",
    ".kkkkkkkkkkkkkk.",
    "kmmmmmmmmmmmmmmk",
    "kmddmmmmmmmmddmk",
    "kmddmmmmmmmmddmk",
    "kmmmmmmmmmmmmmmk",
    ".kmmmmmmmmmmmmk.",
    "..kddk....kddk..",
    "..kddk....kddk..",
    "..kkkk....kkkk..",
  ],
  splitter: [
    ".kkkkkkkkkk.",
    "kmmmmkkmmmmk",
    "kmeemkkmeemk",
    "kmmmmkkmmmmk",
    "kddddkkddddk",
    "kmmmmkkmmmmk",
    "kmddmkkmddmk",
    ".kkkkkkkkkk.",
    "..kd....dk..",
    "..kk....kk..",
  ],
  mini: [
    ".kkkk.",
    "kmeemk",
    "kmmmmk",
    "kdmmdk",
    ".kkkk.",
    "k....k",
  ],
  bomber: [
    "......ky..",
    ".....kk...",
    "..kkkkkk..",
    ".kmmmmmmk.",
    "kmwwmmmmmk",
    "kmwmmmmmmk",
    "kmmmeemmmk",
    "kmmmmmmmmk",
    ".kmmmmmmk.",
    "..kkkkkk..",
  ],
  mage: [
    "....kk....",
    "...kmmk...",
    "..kmmmmk..",
    ".kkkkkkkk.",
    "..keeeek..",
    "..kssssk..",
    ".kmmmmmmk.",
    "kmmammammk",
    "kmmmaammmk",
    ".kmmmmmmk.",
    "kmmmmmmmmk",
    "kkkkkkkkkk",
  ],
  support: [
    "..kkkkkk..",
    ".kmmmmmmk.",
    "kmmmaammmk",
    "kmmmaammmk",
    "kmaaaaaamk",
    "kmaaaaaamk",
    "kmmmaammmk",
    "kmmmaammmk",
    ".kmmmmmmk.",
    "..kk..kk..",
  ],
  boss: [
    "........kkkkkkkk........",
    ".......kmmmmmmmmk.......",
    "......kmmeemmeemmk......",
    "......kmmmmmmmmmmk......",
    "..kkkkkkkkkkkkkkkkkkkk..",
    ".kddmmmmmmmmmmmmmmmmddk.",
    "kdddmmmmmaaaaaammmmmdddk",
    "kdddmmmmaawwwwaammmmdddk",
    "kdddmmmmaawwwwaammmmdddk",
    "kdddmmmmmaaaaaammmmmdddk",
    ".kddmmmmmmmmmmmmmmmmddk.",
    "..kkmmmmmmmmmmmmmmmmkk..",
    "...kmmmddmmmmmmddmmmk...",
    "...kmmmddmmmmmmddmmmk...",
    "....kkkkkmmmmmmkkkkk....",
    ".....kddk......kddk.....",
    ".....kddk......kddk.....",
    "....kkkkkk....kkkkkk....",
  ],
};

const ENEMY_PALETTES: Record<EnemyKind, Palette> = {
  grunt: { m: "#c2463c", d: "#6e2320", e: "#ffe14a", s: "#f0b48a", o: "#3a2a2a" },
  runner: { m: "#ff8a3d", d: "#8a3a14", e: "#fff1a8" },
  sniper: { m: "#8c96a8", d: "#3a4150", e: "#ff3355" },
  brute: { m: "#6f7d5a", d: "#3a4430", e: "#ff5544" },
  splitter: { m: "#4fd17a", d: "#1f6b3a", e: "#eaffd0" },
  mini: { m: "#7dffa3", d: "#2c8a4c", e: "#ffffff" },
  bomber: { m: "#3a3f4f", d: "#1d2029", w: "#9aa4b8", e: "#ff3355", y: "#ffd34d" },
  mage: { m: "#7a3cff", d: "#3b1a80", e: "#ff4fd8", s: "#1a0d33", a: "#4ff0ff" },
  support: { m: "#e8f0f8", d: "#7d8aa0", a: "#4dff88" },
  boss: { m: "#5a5f73", d: "#2a2d3a", e: "#ff3355", a: "#ff7a2f", w: "#ffe9a8" },
};

export function enemySprite(kind: EnemyKind, elite: boolean, flash: boolean) {
  const map = ENEMY_MAPS[kind];
  const palette = flash ? whiteOf(map) : { k: "#0b0c12", ...ENEMY_PALETTES[kind] };
  return makeSprite(`e-${kind}-${elite ? 1 : 0}-${flash ? 1 : 0}`, map, palette, elite ? "#ffcc33" : undefined);
}

const ICON_MAPS: Record<string, string[]> = {
  firerate: ["....aak.", "...aak..", "..aak...", ".aaaaaa.", "...aak..", "..aak...", ".aak....", ".ak....."],
  vamp: [".aa..aa.", "awwaaaaa", "awaaaaaa", "aaaaaaaa", ".aaaaaa.", "..aaaa..", "...aa...", "........"],
  pierce: ["........", "....a...", "....aa..", "wwaaaaa.", "wwaaaaaa", "....aa..", "....a...", "........"],
  recharge: ["..aaaa..", ".a.ww.a.", "a..w...a", "a..www.a", "a......a", "a......a", ".a....a.", "..aaaa.."],
  shield: ["..aaaa..", ".awwwwa.", "awaaaawa", "awaaaawa", "awaaaawa", ".awaawa.", "..awwa..", "...aa..."],
  twin: ["........", ".ww..ww.", ".aa..aa.", ".aa..aa.", ".aa..aa.", ".aa..aa.", ".kk..kk.", "........"],
  damage: ["...a....", "...a..a.", "a.aaaaa.", ".aawwaa.", ".aawwaa.", ".aaaaa.a", ".a..a...", "....a..."],
  speed: ["a...a...", ".a...a..", "..a...a.", "...a...a", "...a...a", "..a...a.", ".a...a..", "a...a..."],
  vital: ["..aaaa..", "..awwa..", "aaawwaaa", "awwwwwwa", "awwwwwwa", "aaawwaaa", "..awwa..", "..aaaa.."],
  crit: ["..aaaa..", ".a....a.", "a..ww..a", "a.wwww.a", "a.wwww.a", "a..ww..a", ".a....a.", "..aaaa.."],
  ammo: [".w.w.w..", ".a.a.a..", ".a.a.a..", "kkkkkkkk", "kaaaaaak", "kawwwwak", "kaaaaaak", "kkkkkkkk"],
  magnet: ["ww....ww", "aa....aa", "aa....aa", "aa....aa", "aa....aa", ".aa..aa.", "..aaaa..", "........"],
  sound: ["...w...", "..ww.w.", "wwww..w", "wwww..w", "wwww..w", "..ww.w.", "...w..."],
  mute: ["...w...", "..ww...", "wwwwr.r", "wwww.r.", "wwwwr.r", "..ww...", "...w..."],
  pause: [".ww.ww.", ".ww.ww.", ".ww.ww.", ".ww.ww.", ".ww.ww.", ".ww.ww.", ".ww.ww."],
  play: [".w.....", ".ww....", ".www...", ".wwww..", ".www...", ".ww....", ".w....."],
  full: ["www.www", "w.....w", "w.....w", ".......", "w.....w", "w.....w", "www.www"],
};

export function iconSprite(id: string, color = "#ffffff") {
  const map = ICON_MAPS[id] ?? ICON_MAPS.damage;
  return makeSprite(`i-${id}-${color}`, map, { a: color, w: "#ffffff", k: "#141822", r: "#ff4a5a" });
}

const PICKUP_MAPS: Record<"health" | "shield" | "ammo", string[]> = {
  health: [".kkkkkk.", "kwwwwwwk", "kwwrrwwk", "kwrrrrwk", "kwrrrrwk", "kwwrrwwk", "kwwwwwwk", ".kkkkkk."],
  shield: ["..kkkk..", ".kcccck.", "kcwwwwck", "kcwccwck", "kcwccwck", ".kcwwck.", "..kcck..", "...kk..."],
  ammo: [".y.y.y..", ".o.o.o..", ".o.o.o..", "kkkkkkkk", "kyyyyyyk", "kywwwwyk", "kyyyyyyk", "kkkkkkkk"],
};

const HAZARD_MAPS: Record<string, string[]> = {
  barrel: [
    ".rrrrrrrr.",
    "kyyyyyyyyk",
    "kywwwwwwyk",
    "krwwwwwwrk",
    "kywwwwwwyk",
    "kywwwwwwyk",
    "kyyyyyyyyk",
    ".rrrrrrrr.",
  ],
  icepillar: [
    "..cccc..",
    ".cwwwwc.",
    "cwwccwwc",
    "cwwccwwc",
    "cwwccwwc",
    ".cwwwwc.",
    "..cccc..",
  ],
  glass: ["..g..", "ccccc", "ccccc", "ccccc", "ccccc", "..g.."],
  vent: ["..o..", ".ooo.", "ooroo", ".ooo.", "..o.."],
  pod: [
    ".kkkkkk.",
    "kggggggk",
    "kgwwwwgk",
    "kgwsswgk",
    "kgwsswgk",
    "kggggggk",
    ".kkkkkk.",
  ],
};

export function hazardSprite(kind: string, flash: boolean) {
  const map = HAZARD_MAPS[kind] ?? HAZARD_MAPS.barrel;
  const palette = flash
    ? whiteOf(map)
    : {
        k: "#0b0c12", r: "#e33a3a", y: "#ffd34d", w: "#ffffff",
        c: "#bfefff", g: "#a8e6ff", o: "#ff7a2f", s: "#a8ff3d", b: "#c9a060",
      };
  return makeSprite(`h-${kind}-${flash ? 1 : 0}`, map, palette);
}

export function turretSprite(charge: number) {
  const map = [
    "....kk....",
    "..kkAAkk..",
    ".kAAAAAAk.",
    ".kAAkkAAk.",
    "..kkggkk..",
    "..klllllk.",
    ".kgggggggk",
    "kkkkkkkkkk",
    "..kg..gk..",
  ];
  const pal: Palette = {
    k: "#0b0c12", A: charge > 0 ? "#e8e0ff" : "#9d7dff", g: "#6b5ac0",
    l: "#8b96a8", w: "#ffffff",
  };
  return makeSprite(`t-${charge > 0 ? 1 : 0}`, map, pal);
}

export function pickupSprite(kind: "health" | "shield" | "ammo") {
  return makeSprite(`p-${kind}`, PICKUP_MAPS[kind], {
    k: "#10121a", w: "#ffffff", r: "#ff3b4e", c: "#3fa9ff", y: "#ffd34d", o: "#c08a2a",
  });
}

const CRATE_MAP = [
  "kkkkkkkkkkkk",
  "kbbbbbbbbbbk",
  "kbllbbbbllbk",
  "kblbbbbbblbk",
  "kbbbbbbbbbbk",
  "kggggggggggk",
  "kbbbbbbbbbbk",
  "kbbbyyyybbbk",
  "kblbbbbbblbk",
  "kbllbbbbllbk",
  "kbbbbbbbbbbk",
  "kkkkkkkkkkkk",
];

export function crateSprite(flash: boolean) {
  return makeSprite(
    `crate-${flash ? 1 : 0}`,
    CRATE_MAP,
    flash ? whiteOf(CRATE_MAP) : { k: "#1a120c", b: "#8a5a2e", l: "#c9a060", g: "#5b6472", y: "#ffd34d" },
  );
}

/** 5x7 bitmap font for big pixel headings. */
export const PIXEL_FONT: Record<string, string[]> = {
  A: [".###.", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  B: ["####.", "#...#", "#...#", "####.", "#...#", "#...#", "####."],
  C: [".###.", "#...#", "#....", "#....", "#....", "#...#", ".###."],
  D: ["####.", "#...#", "#...#", "#...#", "#...#", "#...#", "####."],
  E: ["#####", "#....", "#....", "####.", "#....", "#....", "#####"],
  F: ["#####", "#....", "#....", "####.", "#....", "#....", "#...."],
  G: [".###.", "#...#", "#....", "#.###", "#...#", "#...#", ".###."],
  H: ["#...#", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  I: ["###.", ".#..", ".#..", ".#..", ".#..", ".#..", "###."],
  K: ["#...#", "#..#.", "#.#..", "##...", "#.#..", "#..#.", "#...#"],
  L: ["#....", "#....", "#....", "#....", "#....", "#....", "#####"],
  M: ["#...#", "##.##", "#.#.#", "#.#.#", "#...#", "#...#", "#...#"],
  N: ["#...#", "##..#", "#.#.#", "#..##", "#...#", "#...#", "#...#"],
  O: [".###.", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  P: ["####.", "#...#", "#...#", "####.", "#....", "#....", "#...."],
  R: ["####.", "#...#", "#...#", "####.", "#.#..", "#..#.", "#...#"],
  S: [".####", "#....", "#....", ".###.", "....#", "....#", "####."],
  T: ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "..#.."],
  U: ["#...#", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  V: ["#...#", "#...#", "#...#", "#...#", "#...#", ".#.#.", "..#.."],
  W: ["#...#", "#...#", "#...#", "#.#.#", "#.#.#", "##.##", "#...#"],
  X: ["#...#", "#...#", ".#.#.", "..#..", ".#.#.", "#...#", "#...#"],
  Y: ["#...#", "#...#", ".#.#.", "..#..", "..#..", "..#..", "..#.."],
  "0": [".###.", "#...#", "#..##", "#.#.#", "##..#", "#...#", ".###."],
  "1": ["..#..", ".##..", "..#..", "..#..", "..#..", "..#..", "###.."],
  "2": [".###.", "#...#", "....#", "...#.", "..#..", ".#...", "#####"],
  "3": [".###.", "#...#", "....#", "..##.", "....#", "#...#", ".###."],
  "4": ["...#.", "..##.", ".#.#.", "#..#.", "#####", "...#.", "...#."],
  "5": ["#####", "#....", "####.", "....#", "....#", "#...#", ".###."],
  "6": [".###.", "#....", "####.", "#...#", "#...#", "#...#", ".###."],
  "-": ["....", "....", "....", "####", "....", "....", "...."],
  " ": ["...", "...", "...", "...", "...", "...", "..."],
};

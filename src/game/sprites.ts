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
  burst: [
    "......kkkk........",
    "..kkkkAAAkkkkkkkk.",
    ".kllllllllllllllAk",
    "kgggggggggggggggk.",
    "kggokkgokkggkkkk..",
    "kgok.kgok.kgk.....",
    "koo..kkk..kkk.....",
    "kkk...............",
  ],
  revolver: [
    "..kkkkkkkkkkkk.",
    ".kllllllllllAAk",
    ".kggkaaakgggkk.",
    "kggkaAAAakkk...",
    "kbgkkaaakk.....",
    "kbbk.kkk.......",
    "kbbk...........",
    "kkk............",
  ],
  grenade: [
    ".....kkkkk........",
    "....kaAAAak.......",
    ".kkkkAakaAkkkkkkk.",
    "kllllaAAAallllllAk",
    "kggggkaaakgggggggk",
    "kgokkgkkkkkkkkkkk.",
    "koo..kgok.........",
    "kkk..kkk..........",
  ],
  needler: [
    "....k.k.k.........",
    "...kAkAkAk........",
    "..kkAkAkAkkkkkkkk.",
    ".klllllllllllllaAk",
    "kgggggggggggkkkkk.",
    "kgokkkgokkkk......",
    "koo..kgok.........",
    "kkk...kk..........",
  ],
  swarm: [
    "..kkkkkkkkkkkk....",
    ".kggkAkggkAkggk...",
    ".kgkAAAkkAAAkgkkk.",
    "kllllllllllllllAAk",
    "kggkAAAkkAAAkgkkk.",
    ".kggkAkggkAkggk...",
    "..kkgokkkkgokk....",
    "...kook..kook.....",
  ],
  prism: [
    ".......kk.........",
    "......kAAk........",
    "..kkkkAwwAkkkkkk..",
    ".kllllAwwAlllllaAk",
    "kggggggAAgggggkkk.",
    "kgokkkkkkkkkkk....",
    "koo...kgok........",
    "kkk....kk.........",
  ],
  vulcan: [
    "........kkkkkkkkkkk.",
    "..kkkkkkllllllllllAk",
    ".kggAAgkkkkkkkkkkkk.",
    "kggAwwAkllllllllllAk",
    "kggAwwAkkkkkkkkkkkk.",
    ".kggAAgkllllllllllAk",
    "..kkgokkkkkkkkkkkkk.",
    "...kgok.............",
    "...kkk..............",
  ],
  meteor: [
    "...............kkk..",
    "..............kaAak.",
    ".kkkkkkkkkkkkkaAwAak",
    "kbbbbbbbbbbbbbkAwAAk",
    ".kkkkkkkkkkkkkaAAAak",
    "..............kaAak.",
    "...............kkk..",
  ],
  kiblast: [
  "......kkkk........",
  "....kkAAAAkk......",
  "...kAAwwwAAkk.....",
  ".kkAAwwwAAkkk.....",
  ".kAAwwwAAkkk.....",
  "kllAAwwwAAkkk....",
  "kgggkkkkkkkkk.....",
  "kgokkkgokkk.......",
  "koo..kgok........",
  "kkk...kk..........",
  ],
  barrage: [
  "......kkkkk.......",
  "...kkkAAAkkkkk....",
  "..kAAkkAkkAAkk....",
  ".klllllllllllllAk.",
  "kgggAgggAggggk....",
  "kgggggggggggkk....",
  "kgokkkgokkkk......",
  "koo..kgok........",
  "kkk...kk..........",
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
  nova: [
    "k..kkkk..k",
    "akkmmmmkka",
    ".kmmmmmmk.",
    ".kmvvvvmk.",
    "..kkddkk..",
    ".kmmaammk.",
    "kmmaaaammk",
    "kdkmaamkdk",
    "k.kddddk.k",
    "..kmmmmk..",
  ],
  glace: [
    "....aa....",
    "...kaak...",
    "..kmmmmk..",
    ".kmmvvmmk.",
    ".kmmmmmmk.",
    "kakkddkkak",
    "kmmmaammmk",
    ".kmmaammk.",
    ".kmmddmmk.",
    "kkddddddkk",
  ],
  aegis: [
    "....kkkk....",
    "...kmmmmk...",
    "..kmvvvvmk..",
    "..kmmmmmmk..",
    "kkkkkddkkkkk",
    "kaakmaamkaak",
    "kaakaaaakaak",
    "kaakmaamkaak",
    "kkkkddddkkkk",
    "..kmmkkmmk..",
  ],
  razor: [
    "...kkkk.k.",
    "..kddddkmk",
    ".kdvvddkm.",
    ".kddddddk.",
    "..kkmmkk..",
    ".kddmmddk.",
    "kadmmmmdak",
    "ka.dmmd.ak",
    "k.kddddk.k",
    "..kdkkdk..",
  ],
  goku: [
  "..kvkvkvk.",
  ".kvkvkvkvk",
  ".kvkkkkkkv",
  ".kvvkaakvv",
  "..kaaaaak.",
  "...kaak...",
  ".kddmmddk.",
  "kdyddmddmdk",
  "kmmddmddmmk",
  ".kddmmddk.",
  "..kmmmmk..",
  ],
  vegeta: [
  "....kkkk..",
  "...kkkkkk.",
  "..kvvvvvv.",
  ".kvvvvvvvv",
  ".kvkaakavk",
  "..kaaaaak.",
  ".kwwwwwwk.",
  "kwwwyywwwk",
  "kmdwwdwwmk",
  "kmmdddmmmk",
  "..kdddddk.",
  ],
};

export function characterSprite(id: CharacterId, flash = false) {
  const map = CHAR_MAPS[id];
  const palette = flash ? whiteOf(map) : { k: "#0a0c12", ...CHARACTERS[id].palette };
  return makeSprite(`c-${id}-${flash ? 1 : 0}`, map, palette);
}

const ENEMY_MAPS: Record<EnemyKind, string[]> = {
  rival: [
    "..kkkkkk..",
    ".kmmmmmmk.",
    ".kmeemmmk.",
    ".kmmmmmmk.",
    "..kkkkkk..",
  ],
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
  rival: { m: "#c2463c", d: "#6e2320", e: "#ffe14a" },
};

/** `tint` recolors the glowing core, which gives every stage its own boss. */
export function enemySprite(kind: EnemyKind, elite: boolean, flash: boolean, tint = "") {
  const map = ENEMY_MAPS[kind];
  const palette = flash ? whiteOf(map) : { k: "#0b0c12", ...ENEMY_PALETTES[kind], ...(tint && { a: tint }) };
  return makeSprite(`e-${kind}-${elite ? 1 : 0}-${flash ? 1 : 0}${tint}`, map, palette, elite ? "#ffcc33" : undefined);
}

const RIVAL_MAPS: Record<string, string[]> = {
  luffy: [
    "..kyyyyyyk..",
    ".kyyyyyyyyk.",
    "krrrrrrrrrrk",
    ".kssssssssk.",
    ".ksekssseks.",
    "..kssssssk..",
    ".kmmmmmmmmk.",
    "kmmmwkkwmmmk",
    ".kddddddddk.",
    ".kddk..kddk.",
    ".kssk..kssk.",
    "..kk....kk..",
  ],
  sanji: [
    "...kyyyyk...",
    "..kyyyyyyk..",
    ".kyyyyyyyyk.",
    ".kyyyyssssk.",
    ".ksessssssk.",
    "..kssssssk..",
    ".kmmmmmmmmk.",
    ".kmwrrwwmmk.",
    ".kmmmmmmmmk.",
    ".kmmk..kmmk.",
    ".kssk..kssk.",
    "..kk....kk..",
  ],
  zoro: [
    "..kvvvvvvk..",
    ".kvvvvvvvvk.",
    ".kvssssssvk.",
    ".ksesseessk.",
    "..kswwwwsk..",
    ".kddddddddk.",
    "kddddyyddddk",
    "kadkddddkdak",
    ".kddddddddk.",
    ".kddk..kddk.",
    ".kssk..kssk.",
    "..kk....kk..",
  ],
  law: [
    "..kwwwwwwk..",
    ".kwdwwwwdwk.",
    ".kwwwwwwwwk.",
    ".kssssssssk.",
    ".ksesseessk.",
    "..kssssssk..",
    ".kmmmmmmmmk.",
    "kmmwmwmwmmmk",
    ".kddddddddk.",
    ".kddk..kddk.",
    ".kssk..kssk.",
    "..kk....kk..",
  ],
  enel: [
    "..kyyyyyyk..",
    ".kyyyyyyyyk.",
    ".kyssssssyk.",
    ".ksccssccsk.",
    "..kssssssk..",
    ".kssssssssk.",
    "kyksssssskyk",
    ".kssssssssk.",
    ".kwwwwwwwwk.",
    ".kwwk..kwwk.",
    ".kwwk..kwwk.",
    "..kk....kk..",
  ],
  teach: [
    "....kkkkkk....",
    "...kddddddk...",
    "...kddddddk...",
    "...kssssssk...",
    "...ksessesk...",
    "....kkkkkk....",
    ".kkddddddddkk.",
    "kkddddddddddkk",
    "kddkrrrrrrkddk",
    "kddddddddddddk",
    ".kddddddddddk.",
    ".kddk....kddk.",
    ".kddk....kddk.",
    "..kkk....kkk..",
  ],
};

const RIVAL_PALETTES: Record<string, Palette> = {
  luffy: { s: "#f0b48a", e: "#12203a", y: "#ffd34d", r: "#e03a2f", m: "#e03a2f", d: "#2b6ad6", w: "#f4f7ff" },
  sanji: { y: "#f2d24d", s: "#f0b48a", e: "#3a2a1a", m: "#1a1f2e", w: "#f4f7ff", r: "#e03a2f", d: "#1a1f2e", f: "#ff7a2f" },
  zoro: { v: "#3fae5a", s: "#f0b48a", e: "#20303a", d: "#25452f", y: "#c9a227", a: "#dfe6f0", w: "#f4f7ff" },
  law: { w: "#f4f7ff", d: "#2a3550", s: "#f0b48a", e: "#2a3a4a", m: "#1d2438" },
  enel: { y: "#ffd34d", s: "#f0c08a", c: "#7dfcff", w: "#f4f7ff", m: "#f0c08a" },
  teach: { d: "#2a2333", s: "#c98a5a", e: "#f2d24d", r: "#c22a2a" },
};

/** Phase 2 recolors: Luffy's steam-pink skin, Zoro's darkened coat, and so on. */
const RIVAL_PHASE2: Record<string, Palette> = {
  luffy: { s: "#ff8a80", m: "#ff5a4a" },
  sanji: { f: "#ff4a1f" },
  zoro: { d: "#123322", v: "#2f8f4a" },
  law: { m: "#243052" },
  enel: { c: "#ffffff" },
  teach: { d: "#3a2a4a", r: "#e03a3a" },
};

/** A stage rival. Phase 2 tints the sprite and adds a gold halo; hits flash it white. */
export function rivalSprite(id: string, phase: number, flash: boolean) {
  const map = RIVAL_MAPS[id] ?? RIVAL_MAPS.luffy;
  const palette = flash
    ? whiteOf(map)
    : { k: "#0b0c12", ...RIVAL_PALETTES[id], ...(phase >= 2 ? RIVAL_PHASE2[id] : {}) };
  return makeSprite(`r-${id}-${phase}-${flash ? 1 : 0}`, map, palette, phase >= 2 ? "#ffcc33" : undefined);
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
  play: ["aa.....", "aaaa...", "aaaaaa.", "aaaaaaa", "aaaaaa.", "aaaa...", "aa....."],
  full: ["www.www", "w.....w", "w.....w", ".......", "w.....w", "w.....w", "www.www"],
  // Hero abilities, keyed by character id.
  vector: ["aa..aa..", ".aa..aa.", "..aa..aa", "..ww..ww", "..ww..ww", "..aa..aa", ".aa..aa.", "aa..aa.."],
  blaze: ["...a....", "...aa...", "..aaa.a.", ".aaaaaa.", ".aawwaa.", "aawwwwaa", ".awwwwa.", "..aaaa.."],
  volt: ["aaa..aaa", ".a....a.", ".aaaaaa.", "aawwwwaa", "aawkkwaa", ".aaaaaa.", "..a..a..", "..a..a.."],
  phantom: ["..aaaa..", ".aaaaaa.", "aawaawaa", "aawaawaa", "aaaaaaaa", "aaaaaaaa", "aaaaaaaa", "a.aa.a.a"],
  nova: ["..aaaaa..", ".a.....a.", "a..www..a", "a.wwwww.a", "a.wwwww.a", "a.wwwww.a", "a..www..a", ".a.....a.", "..aaaaa.."],
  glace: ["....w....", ".a..a..a.", "..a.a.a..", "...aaa...", "waaaaaaaw", "...aaa...", "..a.a.a..", ".a..a..a.", "....w...."],
  aegis: ["..aaaaa..", ".awwwwwa.", "aw.....wa", "a.......a", "a...w...a", "a..www..a", "a...w...a", "a.......a", "aaaaaaaaa"],
  razor: [".......aa", "......awa", ".....awa.", "....awa..", "...awa...", "a.awa....", "aawa.....", ".aa......", "a.aa....."],
  snow: ["....w....", ".a..a..a.", "..a.a.a..", "...aaa...", "waaaaaaaw", "...aaa...", "..a.a.a..", ".a..a..a.", "....w...."],
  skull: ["..aaaaa..", ".aaaaaaa.", "aaaaaaaaa", "a..aaa..a", "a..aaa..a", "aaaa.aaaa", ".aaaaaaa.", "..a.a.a..", "..a.a.a.."],
  // Menus.
  back: ["...aa..", "..aa...", ".aa....", "aa.....", ".aa....", "..aa...", "...aa.."],
  next: ["..aa...", "...aa..", "....aa.", ".....aa", "....aa.", "...aa..", "..aa..."],
  lock: ["..aaa..", ".a...a.", ".a...a.", "aaaaaaa", "aaa.aaa", "aaa.aaa", "aaaaaaa"],
  check: [".......", "......a", ".....aa", "a...aa.", "aa.aa..", ".aaa...", "..a...."],
  gear: ["...aaa...", ".a.aaa.a.", ".aaaaaaa.", "aaa...aaa", "aaa...aaa", "aaa...aaa", ".aaaaaaa.", ".a.aaa.a.", "...aaa..."],
  flag: ["a........", "aaaaaa...", "aaaaaaaa.", "aaaaaaaaa", "aaaaaaaa.", "aaaaaa...", "a........", "a........", "a........"],
  hero: ["...aaa...", "..aaaaa..", "..awawa..", "..aaaaa..", "...aaa...", ".aaaaaaa.", "aaaaaaaaa", "aaaaaaaaa", "aa.aaa.aa"],
  gun: [".........", "aaaaaaaa.", "aaaaaaaaa", "aaaaaaaa.", ".aaa.a...", ".aaaa....", "aaa......", "aaa......", "........."],
  pad: [".........", ".aaaaaaa.", "aawaaawaa", "awwwaaaaa", "aawaaawaa", "aaaaaaaaa", "aaa...aaa", ".a.....a.", "........."],
  home: ["....a....", "...aaa...", "..aaaaa..", ".aaaaaaa.", "aaaaaaaaa", ".aaaaaaa.", ".aaa.aaa.", ".aaa.aaa.", ".aaa.aaa."],
  retry: ["..aaaa..a", ".a....a.a", "a......aa", "a....aaaa", "a........", "a.......a", ".a.....a.", "..aaaaa..", "........."],
  music: ["...aaaaa.", "...aaaaa.", "...a...a.", "...a...a.", "...a...a.", ".aaa.aaa.", "aaaaaaaa.", "aaa.aaa..", "........."],
  // Touch controls.
  move: ["....a....", "...aaa...", "....a....", ".a.....a.", "aa..w..aa", ".a.....a.", "....a....", "...aaa...", "....a...."],
  aim: ["....a....", "....a....", "..aaaaa..", "..a...a..", "aaa.w.aaa", "..a...a..", "..aaaaa..", "....a....", "....a...."],
  swap: ["..a......", ".aa......", "aaaaaaaa.", ".aa......", "..a...a..", "......aa.", ".aaaaaaaa", "......aa.", "......a.."],
  phone: [
    ".aaaaaaaa.",
    "aakkkkkkaa",
    "akkkkkkkka",
    "akkkkkkkka",
    "akkkkkkkka",
    "akckckpkpa",
    "akkckkkpka",
    "akckckkpka",
    "akkkkkkkka",
    "akkkkkkkka",
    "akkkkkkkka",
    "akkkkkkkka",
    "akkkkkkkka",
    "akkkkkkkka",
    "aaaaaaaaaa",
    ".aaawwaaa.",
  ],
  goku: [
  "...aaa...",
  "..aaaaa..",
  ".a.a.a.a.",
  "aa.a.a.aa",
  "aaaaaaaaa",
  "aaaaaaaaa",
  "aa.aaa.aa",
  ".aa.aaa..",
  "..aa.a...",
  ],
  vegeta: [
  "....aaa..",
  "...aaaaa.",
  "..aa.aa..",
  ".a.a.a.a.",
  "aa.a.a.aa",
  "aaaaaaaaa",
  ".aa.a.aa.",
  "..aa.a...",
  "...aa....",
  ],
};

export function iconSprite(id: string, color = "#ffffff") {
  const map = ICON_MAPS[id] ?? ICON_MAPS.damage;
  return makeSprite(`i-${id}-${color}`, map, { a: color, w: "#ffffff", k: "#141822", r: "#ff4a5a", c: "#38f3ff", p: "#ff4fd8" });
}

const PICKUP_MAPS: Record<"health" | "shield" | "ammo", string[]> = {
  health: [".kkkkkk.", "kwwwwwwk", "kwwrrwwk", "kwrrrrwk", "kwrrrrwk", "kwwrrwwk", "kwwwwwwk", ".kkkkkk."],
  shield: ["..kkkk..", ".kcccck.", "kcwwwwck", "kcwccwck", "kcwccwck", ".kcwwck.", "..kcck..", "...kk..."],
  ammo: [".y.y.y..", ".o.o.o..", ".o.o.o..", "kkkkkkkk", "kyyyyyyk", "kywwwwyk", "kyyyyyyk", "kkkkkkkk"],
};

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

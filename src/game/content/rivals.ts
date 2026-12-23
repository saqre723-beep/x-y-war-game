import type { StageId } from "../types";

/** One challenger per numbered stage: fought as the opening lead enemy, again in Phase 2 at Wave 5. */
export interface RivalDef {
  id: string;
  stage: StageId;
  name: string;
  title: string;
  color: string;
  hp: number;
  speed: number;
  r: number;
  dmg: number;
  points: number;
  shield: number;
  /** Share of max HP where Phase 2 begins. */
  phaseAt: number;
  intro: string;
  phase2Text: string;
  defeat: string;
  attacks: string[];
  attacks2: string[];
}

export const RIVALS: RivalDef[] = [
  {
    id: "luffy", stage: "docks", name: "LUFFY", title: "RUBBER STRIKER", color: "#ff5a4a",
    hp: 90, speed: 40, r: 7, dmg: 15, points: 1200, shield: 0, phaseAt: 0.5,
    intro: "MEAT! LET'S FIGHT!", phase2Text: "GEAR 2!", defeat: "OW! NEXT TIME!",
    attacks: ["pistol", "gatling", "whip"], attacks2: ["pistol", "gatling", "whip", "gatling"],
  },
  {
    id: "sanji", stage: "foundry", name: "SANJI", title: "BLACK LEG KICKER", color: "#f2d24d",
    hp: 95, speed: 44, r: 7, dmg: 15, points: 1300, shield: 0, phaseAt: 0.5,
    intro: "BON APPETIT!", phase2Text: "DIABLE JAMBE!", defeat: "A LADY WOULD NOT HIT ME!",
    attacks: ["combo", "skywalk", "combo", "diable"], attacks2: ["combo", "diable", "skywalk", "diable"],
  },
  {
    id: "zoro", stage: "vault", name: "ZORO", title: "THREE-SWORD MASTER", color: "#3fae5a",
    hp: 100, speed: 38, r: 7, dmg: 17, points: 1400, shield: 0, phaseAt: 0.5,
    intro: "I'M NOT LOST!", phase2Text: "NOTHING SPLIT!", defeat: "TCH. STRONG!",
    attacks: ["onigiri", "phoenix", "tatsumaki"], attacks2: ["onigiri", "phoenix", "onigiri", "tatsumaki"],
  },
  {
    id: "law", stage: "sprawl", name: "LAW", title: "ROOM SURGEON", color: "#22d3ee",
    hp: 105, speed: 36, r: 7, dmg: 16, points: 1500, shield: 10, phaseAt: 0.5,
    intro: "ROOM.", phase2Text: "TOO NOISY!", defeat: "SURGERY OVER.",
    attacks: ["room", "shambles", "takt", "gamma"], attacks2: ["room", "shambles", "takt", "gamma", "takt"],
  },
  {
    id: "enel", stage: "temple", name: "ENEL", title: "LIGHTNING GOD", color: "#7dfcff",
    hp: 110, speed: 36, r: 7, dmg: 16, points: 1600, shield: 0, phaseAt: 0.5,
    intro: "YAHHAHA! FEAR LIGHTNING!", phase2Text: "RAIGO!", defeat: "IMPOSSIBLE...",
    attacks: ["elthor", "vari", "blink"], attacks2: ["elthor", "vari", "raigo", "blink"],
  },
  {
    id: "teach", stage: "core", name: "BLACKBEARD", title: "DARKNESS & QUAKE", color: "#c026ff",
    hp: 125, speed: 30, r: 8, dmg: 18, points: 1800, shield: 14, phaseAt: 0.55,
    intro: "ZEHAHAHA! DARKNESS TAKES ALL!", phase2Text: "QUAKE!", defeat: "ZEHAHA... PAIN!",
    attacks: ["kurouzu", "absorb", "kurouzu"], attacks2: ["kurouzu", "quake", "absorb", "quake"],
  },
];

export const RIVAL_BY_STAGE = Object.fromEntries(RIVALS.map((r) => [r.stage, r])) as Partial<Record<StageId, RivalDef>>;

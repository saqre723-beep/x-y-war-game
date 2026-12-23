import type { StageDef, StageId } from "./types";

export const STAGES: StageDef[] = [
  {
    id: "docks", num: 1, name: "NEON DOCKS", boss: "IRON HYDRA", waves: 5, level: 0, supply: 0,
    theme: { floor: ["22,26,40", "26,31,47"], glow: ["#4ff0ff", "#ff4fd8", "#ffd34d"], deep: "#06070d" },
    mix: {},
    attacks: [["ring", "burst"], ["ring", "burst", "spiral"]],
  },
  {
    id: "foundry", num: 2, name: "RUST FOUNDRY", boss: "CRIMSON ENGINE", waves: 5, level: 2, supply: 1,
    theme: { floor: ["42,26,22", "50,32,25"], glow: ["#ff8a3d", "#ffd34d", "#ff4a4a"], deep: "#0d0605" },
    mix: { bomber: 2.2, brute: 1.3 },
    attacks: [["burst", "ring", "burst"], ["summon", "burst", "ring", "burst"]],
  },
  {
    id: "vault", num: 3, name: "CRYO VAULT", boss: "FROST WARDEN", waves: 5, level: 4, supply: 1,
    theme: { floor: ["22,38,52", "27,46,62"], glow: ["#9fe6ff", "#4fa8ff", "#e9fbff"], deep: "#040a12" },
    mix: { sniper: 2.2, support: 1.4 },
    attacks: [["spiral", "ring", "burst"], ["beam", "spiral", "ring"]],
  },
  {
    id: "sprawl", num: 4, name: "TOXIC SPRAWL", boss: "PLAGUE TITAN", waves: 5, level: 5, supply: 2,
    theme: { floor: ["24,38,24", "29,46,28"], glow: ["#7dff6b", "#d8ff4d", "#3dffb0"], deep: "#050b06" },
    mix: { splitter: 2.2, runner: 1.4 },
    attacks: [["summon", "burst", "ring"], ["summon", "spiral", "summon", "burst"]],
  },
  {
    id: "temple", num: 5, name: "VOID TEMPLE", boss: "NULL TITAN", waves: 5, level: 5, supply: 3,
    theme: { floor: ["34,24,54", "41,29,64"], glow: ["#b48cff", "#ff4fd8", "#7dffcf"], deep: "#08050f" },
    mix: { mage: 1.8, sniper: 1.2 },
    attacks: [["ring", "spiral", "beam"], ["beam", "spiral", "beam", "ring"]],
  },
  {
    id: "core", num: 6, name: "CORE ZERO", boss: "OMEGA WARDEN", waves: 5, level: 7, supply: 4,
    theme: { floor: ["46,22,30", "55,27,35"], glow: ["#ff3355", "#ffb53d", "#ffffff"], deep: "#0d0407" },
    mix: { brute: 1.6, support: 1.4, mage: 1.1 },
    attacks: [["ring", "beam", "burst", "spiral"], ["beam", "summon", "spiral", "burst", "beam", "ring"]],
  },
  {
    // The original mode, unchanged: a boss every fifth wave until the hero falls.
    id: "endless", num: 0, name: "ENDLESS", boss: "", waves: 0, level: 0, supply: 0,
    theme: { floor: ["22,26,40", "26,31,47"], glow: ["#4ff0ff", "#ff4fd8", "#ffd34d"], deep: "#06070d" },
    mix: {},
    attacks: [["ring", "burst", "ring", "spiral"], ["beam", "ring", "summon", "burst", "beam", "spiral"]],
  },
];

export const STAGE_BY_ID = Object.fromEntries(STAGES.map((s) => [s.id, s])) as Record<StageId, StageDef>;

/** The stage after this one, or undefined after the last. */
export const nextStage = (id: StageId) => STAGES.find((s) => s.num === STAGE_BY_ID[id].num + 1 && s.num > 1);

import { useSyncExternalStore } from "react";
import { CHARACTER_LIST, CHARACTERS, WEAPON_BY_ID } from "../game/data";
import { nextStage, STAGE_BY_ID, STAGES } from "../game/stages";
import type { CharacterId, StageId, WeaponId } from "../game/types";

const KEY = "xywar_save_v1";

export interface Settings {
  music: boolean;
  musicVolume: number;
  sfx: boolean;
  sfxVolume: number;
  /** Fewer particles, no glow layers and a lower resolution, for slow phones. */
  lowFx: boolean;
  showFps: boolean;
  unlockAll: boolean;
  /** One Piece-inspired stage challengers. */
  rivals: boolean;
}

export interface Save {
  hero: CharacterId;
  /** Weapon every run starts with, next to the Pulse Pistol. */
  weapon: WeaponId;
  stage: StageId;
  cleared: StageId[];
  best: Partial<Record<StageId, number>>;
  /** Weapons picked up at least once, which makes them available as a starter. */
  found: WeaponId[];
  /** Quick mute. Kept apart from the music and sound switches so it restores them as they were. */
  muted: boolean;
  settings: Settings;
}

function read(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const bool = (v: unknown, fallback: boolean) => (typeof v === "boolean" ? v : fallback);
const volume = (v: unknown, fallback: number) =>
  typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : fallback;
function known<T extends string>(v: unknown, table: Record<T, unknown>, fallback: T): T {
  return typeof v === "string" && Object.keys(table).includes(v) ? (v as T) : fallback;
}
function knownList<T extends string>(v: unknown, table: Record<T, unknown>): T[] {
  return Array.isArray(v) ? ([...new Set(v)].filter((x) => typeof x === "string" && Object.keys(table).includes(x)) as T[]) : [];
}

/** Rebuilds the save field by field, so a damaged or outdated one can never break the game. */
function load(): Save {
  let data: Record<string, unknown> = {};
  try {
    const parsed: unknown = JSON.parse(read(KEY) ?? "null");
    if (isObject(parsed)) data = parsed;
  } catch {
    /* Unreadable: start from the defaults. */
  }
  const best: Save["best"] = {};
  if (isObject(data.best)) {
    for (const stage of STAGES) {
      const score = data.best[stage.id];
      if (typeof score === "number" && Number.isFinite(score) && score > 0) best[stage.id] = Math.floor(score);
    }
  }
  // Scores and choices from before stages existed.
  const oldBest = Number(read("xywar-best"));
  if (oldBest > (best.endless ?? 0)) best.endless = Math.floor(oldBest);
  const settings = isObject(data.settings) ? data.settings : {};
  return {
    hero: known(data.hero ?? read("xywar-char"), CHARACTERS, "vector"),
    weapon: known(data.weapon, WEAPON_BY_ID, "pistol"),
    stage: known(data.stage, STAGE_BY_ID, "docks"),
    cleared: knownList(data.cleared, STAGE_BY_ID),
    best,
    found: knownList(data.found, WEAPON_BY_ID),
    muted: bool(data.muted, read("xywar-sound") === "off"),
    settings: {
      music: bool(settings.music, true),
      musicVolume: volume(settings.musicVolume, 0.5),
      sfx: bool(settings.sfx, true),
      sfxVolume: volume(settings.sfxVolume, 0.8),
      lowFx: bool(settings.lowFx, false),
      showFps: bool(settings.showFps, false),
      unlockAll: bool(settings.unlockAll, false),
      rivals: bool(settings.rivals, true),
    },
  };
}

let save = load();
const listeners = new Set<() => void>();

export const getSave = () => save;

export function updateSave(patch: Partial<Save>) {
  save = { ...save, ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
  } catch {
    /* Private browsing: progress lasts until the page closes. */
  }
  for (const notify of listeners) notify();
}

export const updateSettings = (patch: Partial<Settings>) => updateSave({ settings: { ...save.settings, ...patch } });

function subscribe(notify: () => void) {
  listeners.add(notify);
  return () => listeners.delete(notify);
}

export const useSave = () => useSyncExternalStore(subscribe, getSave);

/** Stage 1 and Endless are always open; the rest open when the stage before them is cleared. */
export function isStageOpen(state: Save, id: StageId) {
  const { num } = STAGE_BY_ID[id];
  if (num <= 1 || state.settings.unlockAll) return true;
  return STAGES.some((s) => s.num === num - 1 && state.cleared.includes(s.id));
}

export const isWeaponOpen = (state: Save, id: WeaponId) =>
  id === "pistol" || CHARACTER_LIST.some((hero) => hero.signature === id) || state.settings.unlockAll || state.found.includes(id);

export function recordRun(stage: StageId, score: number, won: boolean) {
  const newBest = score > (save.best[stage] ?? 0);
  updateSave({
    best: newBest ? { ...save.best, [stage]: score } : save.best,
    cleared: won && !save.cleared.includes(stage) ? [...save.cleared, stage] : save.cleared,
    // PLAY on the start screen then carries on with the next stage.
    stage: won ? (nextStage(stage)?.id ?? stage) : save.stage,
  });
  return newBest;
}

export function recordFound(weapon: WeaponId) {
  if (!save.found.includes(weapon)) updateSave({ found: [...save.found, weapon] });
}

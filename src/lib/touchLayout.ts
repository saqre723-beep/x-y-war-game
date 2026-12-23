export const LAYOUT_KEY = "xywar_touch_layout_v1";

export type ControlId = "move" | "aim" | "ability" | "next" | "prev" | "mute" | "pause";
export type PresetId = "default" | "compact" | "wide" | "lefty";

export interface ControlSpec {
  /** Center of the control as a share (0-1) of the screen inside the safe area. */
  x: number;
  y: number;
  scale: number;
  opacity: number;
  visible: boolean;
}

export interface TouchLayout {
  version: 1;
  /** Presets are worked out again for every screen; "custom" keeps the saved positions. */
  preset: PresetId | "custom";
  controls: Record<ControlId, ControlSpec>;
  /** Movement stick appears wherever the thumb lands on its side of the screen. */
  floating: boolean;
  autoFire: boolean;
  haptics: boolean;
  snap: boolean;
}

/** Size of the game and the safe-area insets around it, in CSS pixels. */
export interface Viewport {
  width: number;
  height: number;
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** A control's center and diameter on this screen, in CSS pixels. */
export interface Placed {
  cx: number;
  cy: number;
  size: number;
}

export const CONTROLS: { id: ControlId; label: string; optional: boolean }[] = [
  { id: "move", label: "MOVE", optional: false },
  { id: "aim", label: "AIM", optional: false },
  { id: "ability", label: "ABILITY", optional: false },
  { id: "next", label: "NEXT", optional: true },
  { id: "prev", label: "PREV", optional: true },
  { id: "mute", label: "MUTE", optional: true },
  { id: "pause", label: "PAUSE", optional: false },
];

export const SCALE_RANGE = { min: 0.6, max: 1.5 };
export const OPACITY_RANGE = { min: 0.25, max: 1 };
export const GRID = 12;

/** Closest a control may come to the edge of the safe area. */
const EDGE = 2;
/** Space between the aim stick and the buttons around it. */
const GAP = 10;
/** Slim bar at the top where the pause and mute buttons sit by default. */
const HUD_HEIGHT = 44;

export const PRESETS: { id: PresetId; label: string; scale: number; inset: number; lift: number; mirror: boolean }[] = [
  { id: "default", label: "DEFAULT", scale: 1, inset: 18, lift: 14, mirror: false },
  { id: "compact", label: "COMPACT THUMBS", scale: 0.8, inset: 8, lift: 6, mirror: false },
  { id: "wide", label: "WIDE GRIP", scale: 1.2, inset: 34, lift: 30, mirror: false },
  { id: "lefty", label: "LEFT-HANDED", scale: 1, inset: 18, lift: 14, mirror: true },
];

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
const inner = (vp: Viewport) => ({ w: Math.max(1, vp.width - vp.left - vp.right), h: Math.max(1, vp.height - vp.top - vp.bottom) });

/** Diameter at 100%. Follows the screen's short side, so small phones get slightly smaller sticks. */
function baseSize(id: ControlId, vp: Viewport) {
  const { w, h } = inner(vp);
  const short = Math.min(w, h);
  if (id === "move" || id === "aim") return Math.round(clamp(short * 0.285, 84, 112));
  if (id === "ability") return Math.round(clamp(short * 0.155, 50, 64));
  if (id === "next" || id === "prev") return Math.round(clamp(short * 0.128, 44, 52));
  return 40;
}

/** Sticks in the bottom corners, with the buttons on an arc around the aiming thumb. */
export function presetControls(id: PresetId, vp: Viewport): Record<ControlId, ControlSpec> {
  const preset = PRESETS.find((p) => p.id === id) ?? PRESETS[0];
  const { w, h } = inner(vp);
  const size = (control: ControlId) => baseSize(control, vp) * preset.scale;
  const lift = preset.lift * Math.max(1, h / 400);
  const stick = size("aim");
  const cx = w - preset.inset - stick / 2;
  const cy = h - lift - stick / 2;
  const onArc = (control: ControlId, degrees: number) => {
    const reach = stick / 2 + GAP + size(control) / 2;
    const angle = (degrees * Math.PI) / 180;
    return { x: cx + Math.cos(angle) * reach, y: cy - Math.sin(angle) * reach };
  };
  const spots: Record<ControlId, { x: number; y: number }> = {
    move: { x: preset.inset + stick / 2, y: cy },
    aim: { x: cx, y: cy },
    ability: onArc("ability", 178),
    next: onArc("next", 136),
    prev: onArc("prev", 97),
    pause: { x: w - 28, y: HUD_HEIGHT / 2 },
    mute: { x: w - 74, y: HUD_HEIGHT / 2 },
  };
  const spec = (control: ControlId): ControlSpec => {
    const quick = control === "pause" || control === "mute";
    const x = preset.mirror && !quick ? w - spots[control].x : spots[control].x;
    return { x: clamp(x / w, 0, 1), y: clamp(spots[control].y / h, 0, 1), scale: quick ? 1 : preset.scale, opacity: 0.85, visible: true };
  };
  return Object.fromEntries(CONTROLS.map((c) => [c.id, spec(c.id)])) as Record<ControlId, ControlSpec>;
}

export function defaultLayout(vp: Viewport): TouchLayout {
  return { version: 1, preset: "default", controls: presetControls("default", vp), floating: true, autoFire: true, haptics: true, snap: true };
}

/** Adapts a layout to a screen: presets are laid out afresh, custom positions scale with it. */
export const fitLayout = (layout: TouchLayout, vp: Viewport): TouchLayout =>
  layout.preset === "custom" ? layout : { ...layout, controls: presetControls(layout.preset, vp) };

/** Pixel positions for this screen. Whatever is stored, every control ends up fully inside the safe area. */
export function placeControls(layout: TouchLayout, vp: Viewport): Record<ControlId, Placed> {
  const { w, h } = inner(vp);
  const place = (id: ControlId): Placed => {
    const spec = layout.controls[id];
    const size = Math.min(baseSize(id, vp) * spec.scale, w - EDGE * 2, h - EDGE * 2);
    const margin = size / 2 + EDGE;
    return { cx: vp.left + clamp(spec.x * w, margin, w - margin), cy: vp.top + clamp(spec.y * h, margin, h - margin), size };
  };
  return Object.fromEntries(CONTROLS.map((c) => [c.id, place(c.id)])) as Record<ControlId, Placed>;
}

export const withControl = (layout: TouchLayout, id: ControlId, patch: Partial<ControlSpec>): TouchLayout => ({
  ...layout,
  preset: "custom",
  controls: { ...layout.controls, [id]: { ...layout.controls[id], ...patch } },
});

/** Moves a control's center to a point on the screen, on the grid if that is on, never past an edge. */
export function moveControl(layout: TouchLayout, id: ControlId, cx: number, cy: number, vp: Viewport): TouchLayout {
  const { w, h } = inner(vp);
  // The grid is counted from the middle, so a control and its mirror image can line up exactly.
  const snap = (v: number, middle: number) => (layout.snap ? middle + Math.round((v - middle) / GRID) * GRID : v);
  const margin = placeControls(layout, vp)[id].size / 2 + EDGE;
  const x = clamp(snap(cx - vp.left, w / 2), margin, w - margin);
  const y = clamp(snap(cy - vp.top, h / 2), margin, h - margin);
  return withControl(layout, id, { x: x / w, y: y / h });
}

function readControl(raw: unknown): ControlSpec | null {
  if (typeof raw !== "object" || raw === null) return null;
  const { x, y, scale, opacity, visible } = raw as Record<string, unknown>;
  const within = (v: unknown, min: number, max: number): v is number => typeof v === "number" && v >= min && v <= max;
  if (!within(x, 0, 1) || !within(y, 0, 1)) return null;
  if (!within(scale, SCALE_RANGE.min, SCALE_RANGE.max) || !within(opacity, OPACITY_RANGE.min, OPACITY_RANGE.max)) return null;
  return typeof visible === "boolean" ? { x, y, scale, opacity, visible } : null;
}

/** Reads a stored layout. Anything missing, NaN or out of range rejects the whole layout. */
export function parseLayout(raw: string | null): TouchLayout | null {
  try {
    const data = JSON.parse(raw ?? "null") as Record<string, unknown> | null;
    if (typeof data !== "object" || data === null || data.version !== 1) return null;
    if (typeof data.controls !== "object" || data.controls === null) return null;
    const controls = {} as Record<ControlId, ControlSpec>;
    for (const { id, optional } of CONTROLS) {
      const spec = readControl((data.controls as Record<string, unknown>)[id]);
      if (!spec) return null;
      controls[id] = optional ? spec : { ...spec, visible: true };
    }
    const preset = PRESETS.find((p) => p.id === data.preset)?.id ?? "custom";
    const flag = (v: unknown) => (typeof v === "boolean" ? v : true);
    return { version: 1, preset, controls, floating: flag(data.floating), autoFire: flag(data.autoFire), haptics: flag(data.haptics), snap: flag(data.snap) };
  } catch {
    return null;
  }
}

/** The saved layout, or null when there is none or it can't be trusted. */
export function loadLayout() {
  try {
    return parseLayout(localStorage.getItem(LAYOUT_KEY));
  } catch {
    return null;
  }
}

export function storeLayout(layout: TouchLayout) {
  try {
    localStorage.setItem(LAYOUT_KEY, JSON.stringify(layout));
  } catch {
    /* Private browsing: the layout lasts until the page closes. */
  }
}

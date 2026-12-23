import { useRef, useState, type PointerEvent } from "react";
import type { GameSnapshot } from "../game/types";
import { canVibrate, useRawTouch, vibrate } from "../lib/device";
import {
  CONTROLS,
  defaultLayout,
  fitLayout,
  moveControl,
  OPACITY_RANGE,
  placeControls,
  presetControls,
  PRESETS,
  SCALE_RANGE,
  withControl,
  type ControlId,
  type Placed,
  type TouchLayout,
  type Viewport,
} from "../lib/touchLayout";
import { ControlFace, controlStyle } from "./TouchControls";
import { Button, Slider } from "./ui";

/** Height kept free at the top for Cancel, Reset and Save. */
const ACTIONS_HEIGHT = 52;
const TOOLBAR = { w: 272, h: 138 };
const PANEL = { w: 372, h: 126 };
const HINT = "Drag a control to move it. Tap it for size and opacity.";

/**
 * Picks the place where a floating panel is least in the way: clear of the picked control above all,
 * then of the others. Top and bottom center are tried first.
 */
function freeSpot(size: { w: number; h: number }, vp: Viewport, spots: Record<ControlId, Placed>, picked: ControlId | null) {
  const left = vp.left + 8;
  const right = vp.width - vp.right - 8 - size.w;
  const top = vp.top + ACTIONS_HEIGHT;
  const bottom = vp.height - vp.bottom - 8 - size.h;
  const middle = (left + right) / 2;
  const options = [[middle, top], [middle, bottom], [left, top], [right, top], [left, bottom], [right, bottom]];
  const covered = ([x, y]: number[]) =>
    CONTROLS.reduce((sum, { id }) => {
      const { cx, cy, size: d } = spots[id];
      const w = Math.min(x + size.w, cx + d / 2) - Math.max(x, cx - d / 2);
      const h = Math.min(y + size.h, cy + d / 2) - Math.max(y, cy - d / 2);
      return sum + (w > 0 && h > 0 ? w * h * (id === picked ? 1000 : 1) : 0);
    }, 0);
  const [x, y] = options.reduce((best, option) => (covered(option) < covered(best) ? option : best));
  return { left: x, top: y, width: size.w, height: size.h };
}

function Chip({ label, state, on, disabled, onChange }: { label: string; state: string; on: boolean; disabled?: boolean; onChange: (on: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={`${label}: ${state}`} className="chip" disabled={disabled} onClick={() => onChange(!on)}>
      {label}
      <b>{state}</b>
    </button>
  );
}

interface Props {
  viewport: Viewport;
  layout: TouchLayout;
  snap: GameSnapshot;
  onSave: (layout: TouchLayout) => void;
  onCancel: () => void;
}

export function LayoutEditor({ viewport, layout, snap, onSave, onCancel }: Props) {
  const [stored, setDraft] = useState(layout);
  const [picked, setPicked] = useState<ControlId | null>(null);
  const [dragging, setDragging] = useState(false);
  const [hint, setHint] = useState(HINT);
  const editorRef = useRef<HTMLDivElement>(null);
  useRawTouch(editorRef, ".editable");
  const grab = useRef<{ pointer: number; dx: number; dy: number } | null>(null);
  // Re-fitted on every render, so rotating or resizing mid-edit keeps presets in shape.
  const draft = fitLayout(stored, viewport);
  const spots = placeControls(draft, viewport);
  const control = CONTROLS.find((c) => c.id === picked);
  const edit = (step: (current: TouchLayout) => TouchLayout) => setDraft((d) => step(fitLayout(d, viewport)));
  const change = (patch: Partial<TouchLayout>) => edit((d) => ({ ...d, ...patch }));
  const fit = (size: typeof PANEL) => ({ w: Math.min(size.w, viewport.width - viewport.left - viewport.right - 16), h: size.h });

  const press = (id: ControlId) => (e: PointerEvent) => {
    if (grab.current) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    grab.current = { pointer: e.pointerId, dx: e.clientX - spots[id].cx, dy: e.clientY - spots[id].cy };
    setPicked(id);
  };
  const drag = (id: ControlId) => (e: PointerEvent) => {
    const g = grab.current;
    if (!g || g.pointer !== e.pointerId) return;
    const cx = e.clientX - g.dx;
    const cy = e.clientY - g.dy;
    // A tap that wobbles a few pixels should select, not move.
    if (!dragging && Math.hypot(cx - spots[id].cx, cy - spots[id].cy) < 5) return;
    setDragging(true);
    edit((d) => moveControl(d, id, cx, cy, viewport));
  };
  const drop = (e: PointerEvent) => {
    if (grab.current?.pointer !== e.pointerId) return;
    grab.current = null;
    setDragging(false);
  };

  return (
    <div className={`editor ${dragging ? "is-dragging" : ""}`} ref={editorRef} role="dialog" aria-label="Edit controls" onPointerDown={() => setPicked(null)}>
      {draft.snap && (
        <div
          className="editor-grid"
          style={{ left: viewport.left, top: viewport.top, width: viewport.width - viewport.left - viewport.right, height: viewport.height - viewport.top - viewport.bottom }}
        />
      )}

      {!picked && (
        <div className="editor-panel" style={freeSpot(fit(PANEL), viewport, spots, null)} onPointerDown={(e) => e.stopPropagation()}>
          <p>{hint}</p>
          <div className="presets" role="group" aria-label="Presets">
            {PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                className="pill"
                aria-pressed={draft.preset === p.id}
                onClick={() => change({ preset: p.id, controls: presetControls(p.id, viewport) })}
              >
                {p.label}
              </button>
            ))}
          </div>
          <div className="chips">
            <Chip
              label="MOVE STICK"
              state={draft.floating ? "FLOATING" : "FIXED"}
              on={draft.floating}
              onChange={(floating) => {
                change({ floating });
                setHint(floating ? "The move stick appears wherever your thumb lands." : "The move stick stays where you put it.");
              }}
            />
            <Chip
              label="AUTO-FIRE"
              state={draft.autoFire ? "ON" : "OFF"}
              on={draft.autoFire}
              onChange={(autoFire) => {
                change({ autoFire });
                setHint(autoFire ? "Aiming also shoots." : "Push the aim stick to its edge to shoot.");
              }}
            />
            <Chip
              label="VIBRATION"
              state={!canVibrate ? "NOT HERE" : draft.haptics ? "ON" : "OFF"}
              on={canVibrate && draft.haptics}
              disabled={!canVibrate}
              onChange={(haptics) => {
                change({ haptics });
                setHint(haptics ? "Buzzes on button presses and hits." : "No vibration.");
                if (haptics) vibrate(30);
              }}
            />
            <Chip
              label="GRID"
              state={draft.snap ? "ON" : "OFF"}
              on={draft.snap}
              onChange={(snapped) => {
                change({ snap: snapped });
                setHint(snapped ? "Controls snap to an even grid." : "Controls move freely.");
              }}
            />
          </div>
        </div>
      )}

      {CONTROLS.map(({ id, label }) => (
        <div
          key={id}
          className={`ctl editable ${id === "move" || id === "aim" ? `stick ${id}` : `ctl-btn ${id}`} ${id === picked ? "is-picked" : ""} ${draft.controls[id].visible ? "" : "is-hidden"} ${draft.controls[id].x < 0.5 ? "on-left" : ""}`}
          style={controlStyle(id, spots[id], draft.controls[id].visible ? draft.controls[id].opacity : 0.3, snap)}
          role="button"
          tabIndex={0}
          aria-label={`${label}. Drag to move`}
          onPointerDown={press(id)}
          onPointerMove={drag(id)}
          onPointerUp={drop}
          onPointerCancel={drop}
          onLostPointerCapture={drop}
        >
          <ControlFace id={id} snap={snap} />
          <span className="edit-tag">{draft.controls[id].visible ? label : `${label} OFF`}</span>
        </div>
      ))}

      {control && !dragging && (
        <div className="editor-panel toolbar" style={freeSpot(fit(TOOLBAR), viewport, spots, control.id)} onPointerDown={(e) => e.stopPropagation()}>
          <div className="toolbar-top">
            <strong>{control.label}</strong>
            {control.optional && (
              <Chip
                label="SHOW"
                state={draft.controls[control.id].visible ? "ON" : "OFF"}
                on={draft.controls[control.id].visible}
                onChange={(visible) => edit((d) => withControl(d, control.id, { visible }))}
              />
            )}
            <Chip label="GRID" state={draft.snap ? "ON" : "OFF"} on={draft.snap} onChange={(on) => change({ snap: on })} />
            <Button className="done-btn" onClick={() => setPicked(null)}>OK</Button>
          </div>
          <Slider
            label="Size"
            value={draft.controls[control.id].scale}
            {...SCALE_RANGE}
            onChange={(scale) => edit((d) => withControl(d, control.id, { scale }))}
          />
          <Slider
            label="Opacity"
            value={draft.controls[control.id].opacity}
            {...OPACITY_RANGE}
            onChange={(opacity) => edit((d) => withControl(d, control.id, { opacity }))}
          />
        </div>
      )}

      <div className="editor-actions" onPointerDown={(e) => e.stopPropagation()}>
        <Button onClick={onCancel}>CANCEL</Button>
        <Button
          onClick={() => {
            setPicked(null);
            setDraft(defaultLayout(viewport));
          }}
        >
          RESET
        </Button>
        <Button primary icon="check" onClick={() => onSave(draft)}>SAVE</Button>
      </div>
    </div>
  );
}

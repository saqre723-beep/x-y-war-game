import { useEffect, useRef, type CSSProperties, type PointerEvent } from "react";
import { CHARACTERS, RARITY, WEAPON_BY_ID } from "../game/data";
import type { Engine } from "../game/Engine";
import { iconSprite, weaponSprite } from "../game/sprites";
import type { GameSnapshot } from "../game/types";
import { useRawTouch } from "../lib/device";
import { placeControls, type ControlId, type Placed, type TouchLayout, type Viewport } from "../lib/touchLayout";
import { SpriteCanvas } from "./Pixel";
import { Icon, vars } from "./ui";

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

/** Position, size and look of a control. Shared with the layout editor, so its preview is exact. */
export function controlStyle(id: ControlId, spot: Placed, opacity: number, snap: GameSnapshot): CSSProperties {
  const weapon = WEAPON_BY_ID[snap.weapon];
  const accent =
    id === "ability" ? CHARACTERS[snap.character].palette.m : id === "next" ? (snap.weaponLow ? "#ff3355" : RARITY[weapon.rarity].color) : "#4a5580";
  const level = id === "ability" ? snap.abilityPct : id === "next" ? snap.weaponLeft : 0;
  return {
    left: spot.cx - spot.size / 2,
    top: spot.cy - spot.size / 2,
    width: spot.size,
    height: spot.size,
    opacity,
    ...vars({ "--size": `${spot.size}px`, "--accent": accent, "--level": `${Math.round(level * 360)}deg` }),
  };
}

export function ControlFace({ id, snap }: { id: ControlId; snap: GameSnapshot }) {
  if (id === "move" || id === "aim") {
    return (
      <span className="stick-knob">
        <Icon id={id} />
      </span>
    );
  }
  const ready = snap.abilityPct >= 1;
  return (
    <span className="ctl-face">
      {id === "ability" && <SpriteCanvas source={iconSprite(snap.character, ready ? CHARACTERS[snap.character].palette.m : "#7d88a3")} />}
      {id === "next" && (
        <>
          <SpriteCanvas className="ctl-gun" source={weaponSprite(snap.weapon, snap.weaponTier)} />
          <SpriteCanvas className="ctl-mark" source={iconSprite("next", "#dfe6f5")} />
        </>
      )}
      {id === "prev" && <SpriteCanvas className="ctl-small" source={iconSprite("back", "#dfe6f5")} />}
      {id === "mute" && <SpriteCanvas source={iconSprite(snap.soundOn ? "sound" : "mute", "#dfe6f5")} />}
      {id === "pause" && <SpriteCanvas source={iconSprite("pause")} />}
    </span>
  );
}

interface StickProps {
  id: "move" | "aim";
  spot: Placed;
  opacity: number;
  /** Area in which the stick jumps to the thumb. Without it the stick stays put. */
  floatIn?: { left: number; top: number; right: number; bottom: number };
  edgeFire?: boolean;
  snap: GameSnapshot;
  onMove: (x: number, y: number, held: boolean) => void;
}

/** Moves its DOM nodes directly: going through React state would re-render on every pointer event. */
function Stick({ id, spot, opacity, floatIn, edgeFire, snap, onMove }: StickProps) {
  const baseRef = useRef<HTMLDivElement>(null);
  const grab = useRef<{ pointer: number; x: number; y: number } | null>(null);
  const radius = spot.size / 2;
  const reach = radius * 0.62;

  // Pausing or clearing a wave mid-drag unmounts the stick without a pointerup.
  useEffect(() => () => onMove(0, 0, false), [onMove]);

  const knob = () => baseRef.current?.querySelector<HTMLElement>(".stick-knob");

  const steer = (e: PointerEvent) => {
    const g = grab.current;
    if (!g || g.pointer !== e.pointerId) return;
    const dx = e.clientX - g.x;
    const dy = e.clientY - g.y;
    const limit = Math.min(1, reach / (Math.hypot(dx, dy) || 1));
    knob()?.style.setProperty("transform", `translate(${dx * limit}px, ${dy * limit}px)`);
    onMove((dx * limit) / reach, (dy * limit) / reach, true);
  };

  const press = (e: PointerEvent) => {
    if (grab.current || !baseRef.current) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const x = floatIn ? clamp(e.clientX, floatIn.left + radius, floatIn.right - radius) : spot.cx;
    const y = floatIn ? clamp(e.clientY, floatIn.top + radius, floatIn.bottom - radius) : spot.cy;
    baseRef.current.style.transform = `translate(${x - spot.cx}px, ${y - spot.cy}px)`;
    baseRef.current.dataset.held = "";
    grab.current = { pointer: e.pointerId, x, y };
    steer(e);
  };

  const release = (e: PointerEvent) => {
    if (grab.current?.pointer !== e.pointerId) return;
    grab.current = null;
    if (baseRef.current) {
      baseRef.current.style.transform = "";
      delete baseRef.current.dataset.held;
    }
    knob()?.style.removeProperty("transform");
    onMove(0, 0, false);
  };

  // A fixed stick listens a little beyond its ring, because thumbs land wide.
  const zone: CSSProperties = floatIn
    ? { left: floatIn.left, top: floatIn.top, width: floatIn.right - floatIn.left, height: floatIn.bottom - floatIn.top }
    : { left: spot.cx - radius * 1.35, top: spot.cy - radius * 1.35, width: radius * 2.7, height: radius * 2.7, borderRadius: "50%" };
  return (
    <>
      <div ref={baseRef} className={`ctl stick ${id} ${edgeFire ? "edge-fire" : ""}`} style={controlStyle(id, spot, opacity, snap)}>
        <ControlFace id={id} snap={snap} />
      </div>
      <div
        className={`stick-zone ${id}`}
        style={zone}
        role="application"
        aria-label={id === "move" ? "Move" : "Aim and shoot"}
        onPointerDown={press}
        onPointerMove={steer}
        onPointerUp={release}
        onPointerCancel={release}
        onLostPointerCapture={release}
      />
    </>
  );
}

const BUTTONS: { id: Exclude<ControlId, "move" | "aim">; label: string }[] = [
  { id: "ability", label: "Ability" },
  { id: "next", label: "Next weapon" },
  { id: "prev", label: "Previous weapon" },
  { id: "mute", label: "Mute" },
  { id: "pause", label: "Pause" },
];

interface Props {
  engine: Engine;
  snap: GameSnapshot;
  layout: TouchLayout;
  viewport: Viewport;
  onBuzz: (ms: number) => void;
}

export function TouchControls({ engine, snap, layout, viewport, onBuzz }: Props) {
  const layerRef = useRef<HTMLDivElement>(null);
  useRawTouch(layerRef);
  const spots = placeControls(layout, viewport);
  const { controls } = layout;
  const onLeft = controls.move.x < 0.5;
  // The movement thumb's half of the screen, below the HUD and inside the safe area.
  const half = {
    left: onLeft ? viewport.left : viewport.width / 2,
    right: onLeft ? viewport.width / 2 : viewport.width - viewport.right,
    top: viewport.top + 48,
    bottom: viewport.height - viewport.bottom,
  };
  const actions = {
    ability: engine.triggerAbility,
    next: () => engine.cycleWeapon(1),
    prev: () => engine.cycleWeapon(-1),
    mute: engine.toggleSound,
    pause: engine.pause,
  };
  return (
    <div className="touch-layer" ref={layerRef}>
      <Stick id="move" spot={spots.move} opacity={controls.move.opacity} floatIn={layout.floating ? half : undefined} snap={snap} onMove={engine.setTouchMove} />
      <Stick id="aim" spot={spots.aim} opacity={controls.aim.opacity} edgeFire={!layout.autoFire} snap={snap} onMove={engine.setTouchAim} />
      {BUTTONS.filter(({ id }) => controls[id].visible).map(({ id, label }) => (
        <button
          key={id}
          type="button"
          tabIndex={-1}
          className={`ctl ctl-btn ${id} ${id === "ability" && snap.abilityPct >= 1 ? "is-ready" : ""}`}
          style={controlStyle(id, spots[id], controls[id].opacity, snap)}
          aria-label={label}
          // Not onClick: phones send no click for a second finger while the first holds a stick.
          onPointerDown={(e) => {
            e.preventDefault();
            onBuzz(12);
            actions[id]();
          }}
        >
          <ControlFace id={id} snap={snap} />
        </button>
      ))}
    </div>
  );
}

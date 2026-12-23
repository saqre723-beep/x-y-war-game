import type { CSSProperties, ReactNode } from "react";
import { iconSprite } from "../game/sprites";
import { PixelLabel, SpriteCanvas } from "./Pixel";

/** Lets a style object carry CSS variables. */
export const vars = (values: Record<`--${string}`, string | number>) => values as CSSProperties;

export function Icon({ id, color = "#ffffff", scale = 2 }: { id: string; color?: string; scale?: number }) {
  return <SpriteCanvas source={iconSprite(id, color)} scale={scale} />;
}

export function IconButton({ icon, label, onClick }: { icon: string; label: string; onClick: () => void }) {
  return (
    <button type="button" className="icon-btn" aria-label={label} title={label} onClick={onClick}>
      <Icon id={icon} color="#dfe6f5" />
    </button>
  );
}

interface ButtonProps {
  children: ReactNode;
  icon?: string;
  /** The screen's main action. Enter triggers it. */
  primary?: boolean;
  disabled?: boolean;
  className?: string;
  onClick: () => void;
}

export function Button({ children, icon, primary, disabled, className = "", onClick }: ButtonProps) {
  return (
    <button
      type="button"
      className={`btn ${primary ? "btn-primary" : ""} ${className}`}
      data-primary={primary || undefined}
      disabled={disabled}
      onClick={onClick}
    >
      {icon && <Icon id={icon} color={primary ? "#08090f" : "#4ff0ff"} />}
      <span>{children}</span>
    </button>
  );
}

interface ScreenProps {
  className?: string;
  title: string;
  onBack?: () => void;
  /** Right side of the header: a filter or a quick action. */
  action?: ReactNode;
  footer: ReactNode;
  children: ReactNode;
}

/**
 * Frame shared by every full screen: a pinned header, a middle that scrolls when it has to, and a
 * pinned footer, so the main action is always in view however short the phone is.
 */
export function Screen({ className = "", title, onBack, action, footer, children }: ScreenProps) {
  return (
    <section className={`screen ${className}`} role="dialog" aria-label={title}>
      <header className="screen-head">
        <div className="head-side">{onBack && <IconButton icon="back" label="Back" onClick={onBack} />}</div>
        <h1 className="head-title" aria-label={title}>
          <PixelLabel text={title} color="#e9fbff" scale={2} />
        </h1>
        <div className="head-side head-end">{action}</div>
      </header>
      <div className="screen-body">{children}</div>
      <footer className="screen-foot">{footer}</footer>
    </section>
  );
}

export function Toggle({ label, note, on, disabled, onChange }: { label: string; note?: string; on: boolean; disabled?: boolean; onChange: (on: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} className="toggle" disabled={disabled} onClick={() => onChange(!on)}>
      <span className="toggle-text">
        {label}
        {note && <small>{note}</small>}
      </span>
      <span className="toggle-track">
        <i />
      </span>
    </button>
  );
}

interface SliderProps {
  label: string;
  value: number;
  min?: number;
  max?: number;
  disabled?: boolean;
  onChange: (value: number) => void;
}

/** Works in whole percent and reports 0-1 style fractions. */
export function Slider({ label, value, min = 0, max = 1, disabled, onChange }: SliderProps) {
  const percent = Math.round(value * 100);
  const fill = ((percent - min * 100) / (max * 100 - min * 100)) * 100;
  return (
    <label className={`slider ${disabled ? "is-off" : ""}`}>
      <span>{label}</span>
      <input
        type="range"
        min={min * 100}
        max={max * 100}
        step={5}
        value={percent}
        disabled={disabled}
        style={vars({ "--fill": `${fill}%` })}
        onChange={(e) => onChange(Number(e.target.value) / 100)}
      />
      <b>{percent}%</b>
    </label>
  );
}

/** Volume and on/off switch for one kind of sound, on a single line. */
export function VolumeRow({ label, on, volume, onToggle, onVolume }: { label: string; on: boolean; volume: number; onToggle: (on: boolean) => void; onVolume: (volume: number) => void }) {
  return (
    <div className="volume-row">
      <Slider label={label} value={volume} disabled={!on} onChange={onVolume} />
      <button type="button" role="switch" aria-checked={on} aria-label={label} className="toggle" onClick={() => onToggle(!on)}>
        <span className="toggle-track">
          <i />
        </span>
      </button>
    </div>
  );
}

/** Six-step bar for hero and weapon stats. */
export function StatBar({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="stat">
      <span>{label}</span>
      {Array.from({ length: 6 }, (_, i) => (
        <i key={i} style={{ background: i < value ? color : undefined }} />
      ))}
    </div>
  );
}

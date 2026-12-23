import { CHARACTERS, WEAPON_BY_ID } from "../game/data";
import { STAGE_BY_ID } from "../game/stages";
import { isWeaponOpen, type Save } from "../lib/save";
import { PixelText } from "./Pixel";
import { Button, Icon, IconButton } from "./ui";

export type MenuView = "stages" | "heroes" | "arsenal" | "settings";

const LOGO_COLORS = ["#38f3ff", "#ff4fd8", "#fff3c4", "#ffe14a", "#ffb53d"];
const MENU: { view: MenuView; label: string; icon: string }[] = [
  { view: "stages", label: "STAGES", icon: "flag" },
  { view: "heroes", label: "HEROES", icon: "hero" },
  { view: "arsenal", label: "ARSENAL", icon: "gun" },
  { view: "settings", label: "SETTINGS", icon: "gear" },
];

interface Props {
  save: Save;
  onPlay: () => void;
  onOpen: (view: MenuView) => void;
  onMute: () => void;
  /** Missing where the browser or app has no fullscreen mode to offer. */
  onFullscreen?: () => void;
}

export function StartScreen({ save, onPlay, onOpen, onMute, onFullscreen }: Props) {
  const stage = STAGE_BY_ID[save.stage];
  const hero = CHARACTERS[save.hero];
  const starter =
    save.weapon !== "pistol" && save.weapon !== hero.signature && isWeaponOpen(save, save.weapon)
      ? save.weapon
      : hero.signature ?? (isWeaponOpen(save, save.weapon) ? save.weapon : "pistol");
  const best = Math.max(0, ...Object.values(save.best));
  return (
    <section className="screen start" aria-label="X Y War">
      <header className="screen-head">
        <div className="head-side">
          <span className="best-chip">
            BEST <b>{best.toLocaleString("en-US")}</b>
          </span>
        </div>
        <span />
        <div className="head-side head-end">
          <IconButton icon={save.muted ? "mute" : "sound"} label={save.muted ? "Unmute" : "Mute"} onClick={onMute} />
          {onFullscreen && <IconButton icon="full" label="Fullscreen" onClick={onFullscreen} />}
        </div>
      </header>
      <div className="screen-body">
        <h1 className="logo-box">
          <PixelText text="X Y WAR" scale={9} colors={LOGO_COLORS} className="logo" label="X Y War" />
        </h1>
        <p className="loadout">
          <span>{stage.num ? `STAGE ${stage.num}` : "ENDLESS"}</span>
          <span>{hero.name}</span>
          <span>{WEAPON_BY_ID[starter].name.toUpperCase()}</span>
        </p>
      </div>
      <footer className="screen-foot">
        <Button primary icon="play" className="play-btn" onClick={onPlay}>
          PLAY
        </Button>
        <nav className="start-nav" aria-label="Menu">
          {MENU.map((item) => (
            <button key={item.view} type="button" className="nav-btn" onClick={() => onOpen(item.view)}>
              <Icon id={item.icon} color="#4ff0ff" />
              {item.label}
            </button>
          ))}
        </nav>
      </footer>
    </section>
  );
}

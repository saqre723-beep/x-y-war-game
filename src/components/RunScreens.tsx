import { CHARACTERS, RARITY, WEAPON_BY_ID } from "../game/data";
import { nextStage, STAGE_BY_ID } from "../game/stages";
import { iconSprite, weaponSprite } from "../game/sprites";
import type { GameSnapshot, StageId } from "../game/types";
import type { Settings } from "../lib/save";
import { PixelText, SpriteCanvas } from "./Pixel";
import { AudioRows } from "./SettingsScreen";
import { Button, Screen, vars } from "./ui";

const number = (n: number) => n.toLocaleString("en-US");

function Fact({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="fact">
      <span>{label}</span>
      <b>{value}</b>
    </div>
  );
}

const waveText = (snap: GameSnapshot) => {
  const { waves } = STAGE_BY_ID[snap.stage];
  return waves ? `${snap.wave}/${waves}` : snap.wave;
};

interface PauseProps {
  snap: GameSnapshot;
  settings: Settings;
  onChange: (patch: Partial<Settings>) => void;
  onResume: () => void;
  onRestart: () => void;
  onMenu: () => void;
  onSettings: () => void;
  onEditControls: () => void;
}

export function PauseScreen({ snap, settings, onChange, onResume, onRestart, onMenu, onSettings, onEditControls }: PauseProps) {
  return (
    <Screen
      className="pause"
      title="PAUSED"
      onBack={onResume}
      action={<span className="head-note">X Y WAR</span>}
      footer={
        <>
          <Button icon="home" onClick={onMenu}>MENU</Button>
          <Button icon="retry" onClick={onRestart}>RESTART</Button>
          <Button primary icon="play" className="is-full" onClick={onResume}>RESUME</Button>
        </>
      }
    >
      <div className="columns">
        <section className="group" aria-label="This run">
          <h2>{STAGE_BY_ID[snap.stage].name}</h2>
          <div className="facts">
            <Fact label="WAVE" value={waveText(snap)} />
            <Fact label="SCORE" value={number(snap.score)} />
            <Fact label="KILLS" value={number(snap.kills)} />
            <Fact label="BEST" value={number(snap.best)} />
          </div>
          <div className="carried" aria-label="Weapons carried">
            {snap.carried.map(({ id, tier }) => (
              <span key={id} style={vars({ "--accent": RARITY[WEAPON_BY_ID[id].rarity].color })} title={WEAPON_BY_ID[id].name}>
                <SpriteCanvas source={weaponSprite(id, tier)} />
              </span>
            ))}
          </div>
        </section>
        <section className="group">
          <h2>AUDIO</h2>
          <AudioRows settings={settings} onChange={onChange} />
          <h2>MORE</h2>
          <div className="pair">
            <Button icon="pad" className="edit-btn" onClick={onEditControls}>EDIT CONTROLS</Button>
            <Button icon="gear" onClick={onSettings}>SETTINGS</Button>
          </div>
        </section>
      </div>
    </Screen>
  );
}

interface UpgradeProps {
  snap: GameSnapshot;
  touchUi: boolean;
  onPick: (index: number) => void;
}

export function UpgradeScreen({ snap, touchUi, onPick }: UpgradeProps) {
  return (
    <Screen
      className="upgrade"
      title="CHOOSE AN UPGRADE"
      footer={<p className="foot-note">{touchUi ? "Tap a card to take it" : "Press 1, 2 or 3, or click a card"}</p>}
    >
      <div className="upgrade-grid">
        {snap.choices.map((u, i) => (
          <button key={u.id} type="button" className="upgrade-card" style={vars({ "--accent": u.color })} onClick={() => onPick(i)}>
            <SpriteCanvas source={iconSprite(u.id, u.color)} scale={5} />
            <strong>{u.name}</strong>
            <span>{u.desc}</span>
            <span className="pips" aria-label={`Level ${u.level} of ${u.max}`}>
              {Array.from({ length: u.max }, (_, k) => (
                <i key={k} className={k < u.level ? "on" : k === u.level ? "next" : ""} />
              ))}
            </span>
          </button>
        ))}
      </div>
    </Screen>
  );
}

const WIN_COLORS = ["#4dff88"];
const LOSS_COLORS = ["#ff3355"];

interface ResultProps {
  snap: GameSnapshot;
  onRetry: () => void;
  onMenu: () => void;
  onNext: (id: StageId) => void;
}

export function ResultScreen({ snap, onRetry, onMenu, onNext }: ResultProps) {
  const won = snap.status === "victory";
  const stage = STAGE_BY_ID[snap.stage];
  const next = won ? nextStage(snap.stage) : undefined;
  return (
    <div className={`screen result ${won ? "is-won" : "is-lost"}`} role="dialog" aria-label={won ? "Victory" : "Game over"}>
      <div className="result-card">
        <header>
          <p className="wordmark" aria-label="X Y War">
            <span>X</span> <span>Y</span> <span>WAR</span>
          </p>
          <PixelText text={won ? "VICTORY" : "GAME OVER"} scale={6} colors={won ? WIN_COLORS : LOSS_COLORS} className="result-title" />
        </header>
        <div className="result-body">
          <p className="result-score">{number(snap.score)}</p>
          <p className={snap.newBest ? "result-best is-new" : "result-best"}>{snap.newBest ? "NEW BEST SCORE" : `BEST ${number(snap.best)}`}</p>
          <div className="facts">
            <Fact label={stage.num ? `STAGE ${stage.num}` : "ENDLESS"} value={waveText(snap)} />
            <Fact label="KILLS" value={number(snap.kills)} />
            <Fact label="STREAK" value={snap.maxCombo} />
            <Fact label="HERO" value={CHARACTERS[snap.character].name} />
          </div>
        </div>
        <footer>
          <Button icon="home" onClick={onMenu}>MENU</Button>
          <Button icon="retry" primary={!next} onClick={onRetry}>RETRY</Button>
          {next && <Button primary icon="play" onClick={() => onNext(next.id)}>NEXT STAGE</Button>}
        </footer>
      </div>
    </div>
  );
}

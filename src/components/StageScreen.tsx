import { useState } from "react";
import { stageArt } from "../game/backdrop";
import { STAGE_BY_ID, STAGES } from "../game/stages";
import type { StageId } from "../game/types";
import { isStageOpen, type Save } from "../lib/save";
import { SpriteCanvas } from "./Pixel";
import { Button, Icon, Screen, vars } from "./ui";

interface Props {
  save: Save;
  onBack: () => void;
  /** Shows the stage's colors behind the menu. */
  onPreview: (id: StageId) => void;
  onPlay: (id: StageId) => void;
}

export function StageScreen({ save, onBack, onPreview, onPlay }: Props) {
  const [picked, setPicked] = useState<StageId>(save.stage);
  const stage = STAGE_BY_ID[picked];
  const open = isStageOpen(save, picked);
  const cleared = STAGES.filter((s) => s.num && save.cleared.includes(s.id)).length;
  return (
    <Screen
      className="stages"
      title="SELECT STAGE"
      onBack={onBack}
      action={<span className="head-note">{cleared}/6 CLEARED</span>}
      footer={
        <>
          <div className="foot-info">
            <strong>{stage.name}</strong>
            <span>
              {!open
                ? `Clear stage ${stage.num - 1} to open it.`
                : stage.num
                  ? `${stage.waves} waves. Boss: ${stage.boss}.`
                  : "Waves without end, a boss every fifth."}
            </span>
          </div>
          <Button primary icon={open ? "play" : "lock"} disabled={!open} onClick={() => onPlay(picked)}>
            {stage.num ? "PLAY STAGE" : "PLAY ENDLESS"}
          </Button>
        </>
      }
    >
      <div className="stage-grid">
        {STAGES.map((s) => {
          const available = isStageOpen(save, s.id);
          const best = save.best[s.id];
          return (
            <button
              key={s.id}
              type="button"
              className={`stage-card ${s.num ? "" : "is-wide"} ${available ? "" : "is-locked"}`}
              style={vars({ "--accent": s.theme.glow[0] })}
              aria-pressed={s.id === picked}
              aria-label={`${s.name}${available ? "" : ", locked"}`}
              onClick={() => {
                setPicked(s.id);
                onPreview(s.id);
              }}
            >
              <SpriteCanvas source={stageArt(s)} className="stage-art" />
              {s.num > 0 && <span className="stage-num">{s.num}</span>}
              {(!available || save.cleared.includes(s.id)) && (
                <span className="stage-state">
                  <Icon id={available ? "check" : "lock"} color={available ? "#4dff88" : "#dfe6f5"} />
                </span>
              )}
              <span className="stage-text">
                <strong>{s.name}</strong>
                <span>{best ? `BEST ${best.toLocaleString("en-US")}` : available ? "NOT PLAYED YET" : "LOCKED"}</span>
              </span>
            </button>
          );
        })}
      </div>
    </Screen>
  );
}

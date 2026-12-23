import { useState } from "react";
import { CHARACTER_LIST, CHARACTERS } from "../game/data";
import { characterSprite } from "../game/sprites";
import type { CharacterId } from "../game/types";
import type { Save } from "../lib/save";
import { SpriteCanvas } from "./Pixel";
import { Button, Icon, Screen, StatBar, vars } from "./ui";

interface Props {
  save: Save;
  onBack: () => void;
  onClick: () => void;
  onSelect: (id: CharacterId) => void;
  onPlay: (id: CharacterId) => void;
}

export function HeroScreen({ save, onBack, onClick, onSelect, onPlay }: Props) {
  const [picked, setPicked] = useState<CharacterId>(save.hero);
  const hero = CHARACTERS[picked];
  return (
    <Screen
      className="heroes"
      title="SELECT HERO"
      onBack={onBack}
      action={<span className="head-note">{CHARACTERS[save.hero].name}</span>}
      footer={
        <>
          <div className="foot-info two-lines">
            <span>
              <Icon id={hero.id} color={hero.palette.m} scale={1.5} />
              <span>
                <strong>{hero.ability}</strong> {hero.abilityDesc}
              </span>
            </span>
            <span>
              <Icon id={hero.perkIcon} color="#ffe14a" scale={1.5} />
              <span>{hero.perk}</span>
            </span>
          </div>
          <Button onClick={() => onSelect(picked)}>SELECT</Button>
          <Button primary icon="play" onClick={() => onPlay(picked)}>
            PLAY
          </Button>
        </>
      }
    >
      <div className="hero-grid">
        {CHARACTER_LIST.map((c) => (
          <button
            key={c.id}
            type="button"
            className="hero-card"
            style={vars({ "--accent": c.palette.m })}
            aria-pressed={c.id === picked}
            onClick={() => {
              setPicked(c.id);
              onClick();
            }}
          >
            <span className="hero-face">
              <SpriteCanvas source={characterSprite(c.id)} scale={4} />
            </span>
            <span className="hero-id">
              <strong>{c.name}</strong>
              <span>{c.role}</span>
              <span className="hero-icons">
                <Icon id={c.perkIcon} color="#ffe14a" scale={1.5} />
                <Icon id={c.id} color={c.palette.m} scale={1.5} />
              </span>
            </span>
            <span className="hero-stats">
              <StatBar label="HP" value={Math.round(c.hp / 24)} color="#4dff88" />
              <StatBar label="SPD" value={Math.round((c.speed - 54) / 6)} color="#4ff0ff" />
              <StatBar label="CRT" value={Math.max(1, Math.round(c.crit * 28))} color="#ffe14a" />
            </span>
          </button>
        ))}
      </div>
    </Screen>
  );
}

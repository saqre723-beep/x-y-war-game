import { useState } from "react";
import { RARITY, WEAPON_BY_ID, WEAPONS } from "../game/data";
import { weaponSprite } from "../game/sprites";
import type { Rarity, WeaponId } from "../game/types";
import { isWeaponOpen, type Save } from "../lib/save";
import { SpriteCanvas } from "./Pixel";
import { Button, Icon, Screen, vars } from "./ui";

type Filter = Rarity | "all";
const FILTERS: { id: Filter; label: string; color: string }[] = [
  { id: "all", label: "ALL", color: "#dfe6f5" },
  ...(Object.keys(RARITY) as Rarity[]).map((id) => ({ id, label: RARITY[id].label, color: RARITY[id].color })),
];

interface Props {
  save: Save;
  onBack: () => void;
  onClick: () => void;
  onEquip: (id: WeaponId) => void;
}

export function ArsenalScreen({ save, onBack, onClick, onEquip }: Props) {
  const [filter, setFilter] = useState<Filter>("all");
  const [picked, setPicked] = useState<WeaponId>(save.weapon);
  const weapon = WEAPON_BY_ID[picked];
  const open = isWeaponOpen(save, picked);
  const equipped = save.weapon === picked;
  return (
    <Screen
      className="arsenal"
      title="ARSENAL"
      onBack={onBack}
      action={
        <div className="pills" role="group" aria-label="Rarity">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              className="pill"
              style={vars({ "--accent": f.color })}
              aria-pressed={filter === f.id}
              onClick={() => {
                setFilter(f.id);
                onClick();
              }}
            >
              {f.label}
            </button>
          ))}
        </div>
      }
      footer={
        <>
          <div className="foot-info two-lines">
            <strong style={{ color: RARITY[weapon.rarity].color }}>
              {weapon.name.toUpperCase()} <em>{weapon.tag}</em>
            </strong>
            <span>{open ? weapon.desc : "Pick it up during a run to start with it next time."}</span>
          </div>
          <Button primary icon={open ? "check" : "lock"} disabled={!open || equipped} onClick={() => onEquip(picked)}>
            {equipped ? "EQUIPPED" : "EQUIP"}
          </Button>
        </>
      }
    >
      <div className="weapon-grid">
        {WEAPONS.filter((w) => filter === "all" || w.rarity === filter).map((w) => {
          const available = isWeaponOpen(save, w.id);
          return (
            <button
              key={w.id}
              type="button"
              className={`weapon-card ${available ? "" : "is-locked"}`}
              style={vars({ "--accent": RARITY[w.rarity].color })}
              aria-pressed={w.id === picked}
              aria-label={`${w.name}, ${RARITY[w.rarity].label}${available ? "" : ", not found yet"}`}
              onClick={() => {
                setPicked(w.id);
                onClick();
              }}
            >
              <span className="weapon-art">
                <SpriteCanvas source={weaponSprite(w.id, 1)} scale={3} />
              </span>
              <strong>{w.name}</strong>
              <span className="weapon-facts">
                <span>DMG {w.damage}</span>
                <span>{w.heat ? "HEAT" : w.ammo ? `AMMO ${w.ammo}` : "ENDLESS"}</span>
              </span>
              {(save.weapon === w.id || !available) && (
                <span className="weapon-state">
                  <Icon id={available ? "check" : "lock"} color={available ? "#4dff88" : "#7d88a3"} scale={1.5} />
                </span>
              )}
            </button>
          );
        })}
      </div>
    </Screen>
  );
}

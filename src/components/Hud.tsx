import { CHARACTERS, RARITY, WEAPON_BY_ID } from "../game/data";
import { characterSprite, weaponSprite } from "../game/sprites";
import { STAGE_BY_ID } from "../game/stages";
import type { GameSnapshot, WeaponId } from "../game/types";
import { PixelLabel, SpriteCanvas } from "./Pixel";
import { IconButton, vars } from "./ui";

/** Number-row key for a weapon slot. Slots past 12 have none and are reached with Q, E or a click. */
const slotKey = (slot: number) => (slot < 10 ? String(slot) : (["0", "-", "="][slot - 10] ?? ""));

function Meter({ kind, label, value, max }: { kind: "hp" | "shield"; label: string; value: number; max: number }) {
  const share = Math.max(0, Math.min(1, value / Math.max(1, max)));
  return (
    <div className={`meter ${kind} ${kind === "hp" && share <= 0.3 ? "is-low" : ""}`} role="meter" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={max}>
      <i style={{ width: `${share * 100}%` }} />
      <PixelLabel text={String(value)} color="#ffffff" />
    </div>
  );
}

interface Props {
  snap: GameSnapshot;
  touchUi: boolean;
  showFps: boolean;
  onCycle: () => void;
  onWeapon: (id: WeaponId) => void;
  onMute: () => void;
  onPause: () => void;
}

/**
 * One slim strip above the arena. On touch devices its right end stays empty: the pause and mute
 * buttons there belong to the touch layout, so players can move them.
 */
export function Hud({ snap, touchUi, showFps, onCycle, onWeapon, onMute, onPause }: Props) {
  const hero = CHARACTERS[snap.character];
  const stage = STAGE_BY_ID[snap.stage];
  const weapon = WEAPON_BY_ID[snap.weapon];
  const { boss } = snap;
  const wave = stage.num ? `S${stage.num} WAVE ${snap.wave}/${stage.waves}` : `WAVE ${snap.wave}`;
  return (
    <div className={`hud ${touchUi ? "is-touch" : ""}`}>
      <div className="hud-bar">
        <div className="hud-left">
          <span
            className={`hud-hero ${snap.abilityPct >= 1 || snap.abilityActive ? "is-ready" : ""}`}
            style={vars({ "--accent": hero.palette.m, "--level": `${snap.abilityPct * 360}deg` })}
            title={`${hero.ability} (Space)`}
          >
            <SpriteCanvas source={characterSprite(hero.id)} />
          </span>
          <div className="hud-meters">
            <Meter kind="hp" label="Health" value={snap.hp} max={snap.maxHp} />
            {snap.maxShield > 0 && <Meter kind="shield" label="Shield" value={snap.shield} max={snap.maxShield} />}
          </div>
        </div>

        <div className="hud-center">
          <div className="hud-line">
            <PixelLabel text={boss ? boss.name : wave} color={boss ? "#ff8a96" : "#4ff0ff"} />
            <PixelLabel text={String(snap.score)} color="#ffffff" />
            {snap.combo > 1 && <PixelLabel text={`x${snap.combo}`} color="#ffe14a" />}
          </div>
          <div className={`hud-progress ${boss ? "is-boss" : ""}`}>
            <i style={{ width: `${(boss ? boss.left : snap.waveDone) * 100}%` }} />
          </div>
        </div>

        <div className="hud-right">
          <button
            type="button"
            tabIndex={-1}
            className={`hud-weapon ${snap.weaponLow ? "is-low" : ""}`}
            style={vars({ "--accent": RARITY[weapon.rarity].color })}
            aria-label={`Next weapon. Holding ${weapon.name}`}
            title={weapon.name}
            // Not onClick: phones send no click for a second finger while the first holds a stick.
            onPointerDown={(e) => {
              e.preventDefault();
              onCycle();
            }}
          >
            <SpriteCanvas source={weaponSprite(snap.weapon, snap.weaponTier)} />
            <i style={{ width: `${snap.weaponLeft * 100}%` }} />
          </button>
          {!touchUi && (
            <>
              <IconButton icon={snap.soundOn ? "sound" : "mute"} label={snap.soundOn ? "Mute (M)" : "Unmute (M)"} onClick={onMute} />
              <IconButton icon="pause" label="Pause (P)" onClick={onPause} />
            </>
          )}
        </div>
      </div>
      {snap.rival && (
        <div className="hud-rival" style={vars({ "--accent": snap.rival.color })}>
          <PixelLabel text={snap.rival.phase >= 2 ? `${snap.rival.name} P2` : snap.rival.name} color="#ffffff" />
          <span className="rival-track">
            <i style={{ width: `${snap.rival.left * 100}%` }} />
          </span>
        </div>
      )}
      {showFps && <span className="hud-fps">{snap.fps} FPS</span>}

      {!touchUi && (
        <div className="dock" aria-label="Weapons carried">
          {snap.carried.map(({ id, tier, empty }) => (
            <button
              key={id}
              type="button"
              tabIndex={-1}
              className={`dock-slot ${empty ? "is-empty" : ""}`}
              style={vars({ "--accent": RARITY[WEAPON_BY_ID[id].rarity].color })}
              aria-pressed={id === snap.weapon}
              aria-label={WEAPON_BY_ID[id].name}
              title={WEAPON_BY_ID[id].name}
              onClick={() => onWeapon(id)}
            >
              <SpriteCanvas source={weaponSprite(id, tier)} />
              <span>{slotKey(WEAPON_BY_ID[id].slot)}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

import { useCallback, useEffect, useRef, useState } from "react";
import { PixelText, SpriteCanvas } from "./components/Pixel";
import { CHARACTER_LIST, CHARACTERS, RARITY, WEAPONS, WEAPON_BY_ID } from "./game/data";
import { Engine } from "./game/Engine";
import { characterSprite, iconSprite, weaponSprite } from "./game/sprites";
import type { CharacterId, GameSnapshot, WeaponId } from "./game/types";

const LOGO_COLORS = ["#38f3ff", "#ff4fd8", "#fff3c4", "#ffe14a", "#ffb53d"];
const PAUSE_COLORS = ["#4ff0ff"];
const OVER_COLORS = ["#ff3355"];

const initial: GameSnapshot = {
  status: "menu", score: 0, best: 0, wave: 1, kills: 0, maxCombo: 0,
  character: "vector", soundOn: true, choices: [], newBest: false, abilityPct: 1, weaponsOwned: 1,
};

function useMedia(query: string) {
  const [matches, setMatches] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const update = () => setMatches(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, [query]);
  return matches;
}

const useCoarsePointer = () => useMedia("(any-pointer: coarse)");
const usePortrait = () => useMedia("(orientation: portrait)");

/** Reusable virtual stick. Reports a normalized -1..1 vector while held. */
function Stick({
  label,
  hint,
  accent,
  onChange,
  onEnd,
}: {
  label: string;
  hint?: string;
  accent: string;
  onChange: (x: number, y: number) => void;
  onEnd: () => void;
}) {
  const id = useRef<number | null>(null);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const held = id.current !== null;

  const drag = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const radius = Math.max(1, r.width * 0.34);
    let dx = e.clientX - (r.left + r.width / 2);
    let dy = e.clientY - (r.top + r.height / 2);
    const d = Math.hypot(dx, dy);
    if (d > radius) {
      dx = (dx / d) * radius;
      dy = (dy / d) * radius;
    }
    setPos({ x: dx, y: dy });
    onChange(dx / radius, dy / radius);
  };
  const release = (e: React.PointerEvent<HTMLDivElement>) => {
    if (id.current !== null && e.pointerId !== id.current) return;
    id.current = null;
    setPos({ x: 0, y: 0 });
    onEnd();
  };

  return (
    <div
      className={`stick ${held ? "held" : ""}`}
      style={{ "--accent": accent } as React.CSSProperties}
      onPointerDown={(e) => {
        e.preventDefault();
        id.current = e.pointerId;
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          /* synthetic events may not support capture */
        }
        drag(e);
      }}
      onPointerMove={(e) => {
        if (id.current === e.pointerId) drag(e);
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
    >
      <div className="stick-ring" aria-hidden="true" />
      <div
        className="stick-knob"
        style={{ transform: `translate(calc(-50% + ${pos.x}px), calc(-50% + ${pos.y}px))` }}
      />
      <span className="stick-label">{label}</span>
      {hint && <span className="stick-hint">{hint}</span>}
    </div>
  );
}

function StatBar({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="stat-row">
      <span>{label}</span>
      <div className="stat-track">
        {Array.from({ length: 6 }, (_, i) => (
          <i key={i} style={{ background: i < value ? color : undefined }} />
        ))}
      </div>
    </div>
  );
}

function SmallLogo() {
  return (
    <div className="small-logo" aria-label="X Y War">
      <span className="lx">X</span> <span className="ly">Y</span> <span className="lw">WAR</span>
    </div>
  );
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<Engine | null>(null);
  const [snap, setSnap] = useState<GameSnapshot>(initial);
  const [preview, setPreview] = useState<WeaponId>("pistol");
  const coarse = useCoarsePointer();
  const portrait = usePortrait();

  // Held in portrait on a phone: pause and ask the player to rotate.
  const showRotate = coarse && portrait;
  useEffect(() => {
    if (showRotate && snap.status === "playing") engineRef.current?.togglePause();
  }, [showRotate, snap.status]);

  const toggleFullscreen = useCallback(() => {
    const el = rootRef.current;
    try {
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
      else if (el?.requestFullscreen) void el.requestFullscreen().catch(() => undefined);
    } catch {
      /* fullscreen not allowed */
    }
  }, []);

  useEffect(() => {
    if (!canvasRef.current) return;
    const engine = new Engine(canvasRef.current, { onSnapshot: setSnap, onFullscreen: toggleFullscreen });
    engineRef.current = engine;
    if (window.location.search.includes("xydebug")) {
      (window as unknown as { __xy?: Engine }).__xy = engine;
    }
    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, [toggleFullscreen]);

  // Release the virtual sticks whenever play is interrupted (pause / upgrade).
  useEffect(() => {
    if (snap.status === "playing") return;
    const e = engineRef.current;
    if (!e) return;
    e.setTouchMove(0, 0);
    e.setTouchAim(0, 0);
    e.setTouchFire(false);
  }, [snap.status]);

  const engine = () => engineRef.current;
  const focusCanvas = () => window.setTimeout(() => canvasRef.current?.focus(), 0);
  const play = () => {
    engine()?.start();
    focusCanvas();
  };

  const pw = WEAPON_BY_ID[preview];
  const char = CHARACTERS[snap.character];

  return (
    <div className="xy-root" ref={rootRef} onContextMenu={(e) => e.preventDefault()}>
      <div className="screen">
        <canvas
          ref={canvasRef}
          className="game-canvas pixelated"
          width={480}
          height={270}
          tabIndex={0}
          aria-label="X Y War battlefield"
        />
        <div className="scanlines" aria-hidden="true" />
      </div>

      {snap.status === "menu" && (
        <div className="overlay menu-overlay">
          <div className="menu-wrap">
            <header className="menu-head">
              <PixelText text="X Y WAR" scale={9} colors={LOGO_COLORS} className="logo" label="X Y War" />
              <p className="tagline">12 WILD WEAPONS · 4 HEROES · ENDLESS PIXEL WARFARE</p>
              <div className="menu-actions">
                <button className="btn btn-play" type="button" onClick={play}>
                  ▶ PLAY
                </button>
                <button className="btn btn-ghost" type="button" onClick={() => engine()?.toggleSound()} aria-pressed={!snap.soundOn}>
                  <SpriteCanvas source={iconSprite(snap.soundOn ? "sound" : "mute")} scale={2} />
                  {snap.soundOn ? "SOUND ON" : "MUTED"}
                </button>
                <button className="btn btn-ghost" type="button" onClick={toggleFullscreen}>
                  <SpriteCanvas source={iconSprite("full")} scale={2} />
                  FULLSCREEN
                </button>
              </div>
              <div className="best-score">
                BEST SCORE <b>{snap.best.toLocaleString()}</b>
              </div>
            </header>

            <section className="panel">
              <h2 className="panel-title"><span>01</span> SELECT CHARACTER</h2>
              <div className="char-grid">
                {CHARACTER_LIST.map((c) => {
                  const selected = c.id === snap.character;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      className={`char-card ${selected ? "selected" : ""}`}
                      style={{ "--accent": c.palette.m } as React.CSSProperties}
                      onClick={() => engine()?.setCharacter(c.id as CharacterId)}
                      aria-pressed={selected}
                    >
                      <div className="char-portrait">
                        <SpriteCanvas source={characterSprite(c.id)} scale={5} />
                      </div>
                      <div className="char-name">{c.name}</div>
                      <div className="char-role">{c.role}</div>
                      <StatBar label="HP" value={Math.round(c.hp / 25)} color="#4dff88" />
                      <StatBar label="SPD" value={Math.round((c.speed - 50) / 7)} color="#4ff0ff" />
                      <StatBar label="CRT" value={Math.max(1, Math.round(c.crit * 25))} color="#ffe14a" />
                      <p className="char-perk">{c.perk}</p>
                      <div className="char-ability">
                        <b>SPACE · {c.ability}</b>
                        <span>{c.abilityDesc}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="panel">
              <h2 className="panel-title"><span>02</span> WEAPON ARSENAL</h2>
              <div className="arsenal">
                <div className="weapon-grid">
                  {WEAPONS.map((w) => (
                    <button
                      key={w.id}
                      type="button"
                      className={`weapon-tile ${preview === w.id ? "active" : ""}`}
                      style={{ "--rarity": RARITY[w.rarity].color } as React.CSSProperties}
                      onMouseEnter={() => setPreview(w.id)}
                      onFocus={() => setPreview(w.id)}
                      onClick={() => setPreview(w.id)}
                      aria-label={`${w.name}, ${RARITY[w.rarity].label}`}
                    >
                      <span className="slot-num">{w.slot}</span>
                      <SpriteCanvas source={weaponSprite(w.id, 1)} scale={2} />
                    </button>
                  ))}
                </div>
                <div className="weapon-detail" style={{ "--rarity": RARITY[pw.rarity].color } as React.CSSProperties}>
                  <div className="weapon-detail-art">
                    <SpriteCanvas source={weaponSprite(pw.id, 3)} scale={4} />
                  </div>
                  <div>
                    <div className="rarity-label">{RARITY[pw.rarity].label} · {pw.tag}</div>
                    <h3>{pw.name}</h3>
                    <p>{pw.desc}</p>
                    <div className="weapon-stats">
                      <span>DMG <b>{pw.damage}</b></span>
                      <span>RATE <b>{(1 / pw.rate).toFixed(1)}/s</b></span>
                      <span>{pw.heat ? "HEAT" : "AMMO"} <b>{pw.heat ? "COOLS" : pw.ammo || "∞"}</b></span>
                    </div>
                    <small>Start with the Pulse Pistol. Break crates and defeat elites and bosses to find more. Collect duplicates to raise tiers I → III.</small>
                  </div>
                </div>
              </div>
            </section>

            <section className="panel controls-panel">
              <h2 className="panel-title"><span>03</span> CONTROLS</h2>
              <div className="controls-grid">
                <span><kbd>WASD</kbd>/<kbd>↑↓←→</kbd> Move</span>
                <span><kbd>MOUSE</kbd> Aim + hold to shoot</span>
                <span><kbd>J</kbd> Shoot with auto-aim</span>
                <span><kbd>1-9</kbd> <kbd>Q</kbd>/<kbd>E</kbd> <kbd>WHEEL</kbd> Switch weapon</span>
                <span><kbd>SPACE</kbd>/<kbd>SHIFT</kbd> Ability</span>
                <span><kbd>P</kbd>/<kbd>ESC</kbd> Pause · <kbd>M</kbd> Mute · <kbd>F</kbd> Fullscreen</span>
              </div>
              <p className="touch-note">Touch: left stick to move · FIRE uses auto-aim · ABILITY and SWAP buttons.</p>
            </section>
          </div>
        </div>
      )}

      {snap.status === "paused" && (
        <div className="overlay center-overlay">
          <div className="modal">
            <SmallLogo />
            <PixelText text="PAUSED" scale={6} colors={PAUSE_COLORS} className="modal-title" />
            <div className="modal-stats">
              <span>WAVE <b>{snap.wave}</b></span>
              <span>SCORE <b>{snap.score.toLocaleString()}</b></span>
              <span>KILLS <b>{snap.kills}</b></span>
            </div>
            <div className="modal-actions">
              <button className="btn btn-play" type="button" onClick={() => { engine()?.togglePause(); focusCanvas(); }}>▶ RESUME</button>
              <button className="btn btn-ghost" type="button" onClick={play}>↻ RESTART</button>
              <button className="btn btn-ghost" type="button" onClick={() => engine()?.toggleSound()}>
                {snap.soundOn ? "MUTE SOUND" : "UNMUTE"}
              </button>
              <button className="btn btn-ghost" type="button" onClick={() => engine()?.quitToMenu()}>MAIN MENU</button>
            </div>
            <small className="hint">PRESS P OR ESC TO RESUME</small>
          </div>
        </div>
      )}

      {snap.status === "gameover" && (
        <div className="overlay center-overlay danger">
          <div className="modal">
            <SmallLogo />
            <PixelText text="GAME OVER" scale={6} colors={OVER_COLORS} className="modal-title" />
            {snap.newBest && <div className="new-best">★ NEW BEST SCORE ★</div>}
            <div className="final-score">{snap.score.toLocaleString()}</div>
            <div className="modal-stats">
              <span>WAVE <b>{snap.wave}</b></span>
              <span>KILLS <b>{snap.kills}</b></span>
              <span>MAX COMBO <b>{snap.maxCombo}</b></span>
              <span>BEST <b>{snap.best.toLocaleString()}</b></span>
            </div>
            <div className="modal-actions">
              <button className="btn btn-play" type="button" onClick={play}>▶ PLAY AGAIN</button>
              <button className="btn btn-ghost" type="button" onClick={() => engine()?.quitToMenu()}>CHANGE HERO</button>
            </div>
            <small className="hint">PRESS ENTER TO REDEPLOY AS {char.name}</small>
          </div>
        </div>
      )}

      {snap.status === "upgrade" && (
        <div className="overlay center-overlay">
          <div className="upgrade-wrap">
            <div className="upgrade-kicker">WAVE {snap.wave} CLEARED</div>
            <h2 className="upgrade-title">CHOOSE AN UPGRADE</h2>
            <div className="upgrade-grid">
              {snap.choices.map((u, i) => (
                <button
                  key={u.id}
                  type="button"
                  className="upgrade-card"
                  style={{ "--accent": u.color, animationDelay: `${i * 70}ms` } as React.CSSProperties}
                  onClick={() => { engine()?.chooseUpgrade(i); focusCanvas(); }}
                >
                  <span className="upgrade-key">{i + 1}</span>
                  <div className="upgrade-icon">
                    <SpriteCanvas source={iconSprite(u.id, u.color)} scale={6} />
                  </div>
                  <div className="upgrade-name">{u.name}</div>
                  <p>{u.desc}</p>
                  <div className="pips">
                    {Array.from({ length: u.max }, (_, k) => (
                      <i key={k} className={k < u.level ? "on" : k === u.level ? "next" : ""} />
                    ))}
                  </div>
                </button>
              ))}
            </div>
            <small className="hint">PRESS 1 · 2 · 3 OR TAP A CARD</small>
          </div>
        </div>
      )}

      {snap.status === "playing" && coarse && (
        <div className="touch-layer">
          <Stick
            label="MOVE"
            accent="#38f3ff"
            onChange={(x, y) => engine()?.setTouchMove(x, y)}
            onEnd={() => engine()?.setTouchMove(0, 0)}
          />
          <div className="touch-right">
            <div className="touch-actions">
              <button
                type="button"
                className="tbtn swap"
                aria-label="Switch weapon"
                onPointerDown={(e) => { e.preventDefault(); engine()?.cycleWeapon(1); }}
              >
                SWAP
              </button>
              <button
                type="button"
                className={`tbtn ability ${snap.abilityPct >= 1 ? "ready" : ""}`}
                aria-label={`Ability ${char.ability}`}
                style={{
                  "--pct": `${Math.round(snap.abilityPct * 360)}deg`,
                  "--accent": char.palette.m,
                } as React.CSSProperties}
                onPointerDown={(e) => { e.preventDefault(); engine()?.triggerAbility(); }}
              >
                <span>{char.ability.split(" ").pop()}</span>
              </button>
              <button
                type="button"
                className="tbtn pause"
                aria-label="Pause game"
                onPointerDown={(e) => { e.preventDefault(); engine()?.togglePause(); }}
              >
                II
              </button>
            </div>
            <Stick
              label="AIM"
              hint="PUSH TO FIRE"
              accent="#ff4fd8"
              onChange={(x, y) => engine()?.setTouchAim(x, y)}
              onEnd={() => engine()?.setTouchAim(0, 0)}
            />
          </div>
        </div>
      )}

      {showRotate && (
        <div className="rotate-overlay" role="alert" aria-live="assertive">
          <div className="rotate-card">
            <SmallLogo />
            <svg className="rotate-icon" viewBox="0 0 32 48" width="56" height="84" aria-hidden="true" shapeRendering="crispEdges">
              <rect x="1" y="1" width="30" height="46" fill="none" stroke="#38f3ff" strokeWidth="2" />
              <rect x="6" y="8" width="20" height="24" fill="#1a2036" />
              <rect x="6" y="8" width="20" height="2" fill="#38f3ff" />
              <rect x="6" y="30" width="9" height="2" fill="#ff4fd8" />
              <rect x="6" y="34" width="20" height="2" fill="#262d48" />
              <rect x="12" y="40" width="8" height="2" fill="#4a5580" />
            </svg>
            <h2>ROTATE YOUR DEVICE</h2>
            <p>X Y War plays best in landscape. Turn your phone sideways to keep fighting.</p>
            <small>The battle is paused until you rotate.</small>
          </div>
        </div>
      )}
    </div>
  );
}

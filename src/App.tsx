import { useEffect, useMemo, useRef, useState } from "react";
import { ArsenalScreen } from "./components/ArsenalScreen";
import { HeroScreen } from "./components/HeroScreen";
import { Hud } from "./components/Hud";
import { LayoutEditor } from "./components/LayoutEditor";
import { RotateOverlay } from "./components/RotateOverlay";
import { PauseScreen, ResultScreen, UpgradeScreen } from "./components/RunScreens";
import { SettingsScreen } from "./components/SettingsScreen";
import { StageScreen } from "./components/StageScreen";
import { StartScreen, type MenuView } from "./components/StartScreen";
import { TouchControls } from "./components/TouchControls";
import { Engine } from "./game/Engine";
import type { GameSnapshot, StageId } from "./game/types";
import {
  blockBrowserGestures,
  canForceLandscape,
  canFullscreen,
  toggleFullscreen,
  useMediaQuery,
  useTouchUi,
  useViewport,
  vibrate,
} from "./lib/device";
import { bindNativeApp, hideSystemBars } from "./lib/native";
import { updateSave, updateSettings, useSave } from "./lib/save";
import { defaultLayout, fitLayout, loadLayout, storeLayout } from "./lib/touchLayout";

/** Screens opened on top of the start or pause screen. */
type View = MenuView | "editor";

export default function App() {
  const rootRef = useRef<HTMLDivElement>(null);
  const probeRef = useRef<HTMLDivElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [engine, setEngine] = useState<Engine | null>(null);
  const [snap, setSnap] = useState<GameSnapshot | null>(null);
  const [views, setViews] = useState<View[]>([]);
  const [storedLayout, setStoredLayout] = useState(loadLayout);
  const save = useSave();
  const touchUi = useTouchUi();
  const viewport = useViewport(probeRef);
  const sideways = useMediaQuery("(orientation: portrait) and (max-width: 700px)");
  const layout = useMemo(
    () => viewport && (storedLayout ? fitLayout(storedLayout, viewport) : defaultLayout(viewport)),
    [storedLayout, viewport],
  );
  const status = snap?.status ?? "menu";
  const view = views[views.length - 1];
  const buzz = (ms: number) => {
    if (touchUi && layout?.haptics) vibrate(ms);
  };

  const open = (next: View) => {
    engine?.click();
    setViews((v) => [...v, next]);
  };
  /** Closes the top screen, or asks the engine to. Returns false when there is nothing left to close. */
  const back = () => {
    if (!views.length) return engine?.back() ?? false;
    engine?.click();
    setViews((v) => v.slice(0, -1));
    return true;
  };
  const play = (stage?: StageId) => {
    engine?.start(stage);
    window.setTimeout(() => canvasRef.current?.focus(), 0);
  };

  // Long-lived listeners call through this, so they always see the current screen and settings.
  const latest = useRef({ back, buzz, views });
  useEffect(() => {
    latest.current = { back, buzz, views };
  });

  useEffect(() => {
    if (!canvasRef.current || !hostRef.current) return;
    const created = new Engine(canvasRef.current, hostRef.current, {
      onSnapshot: setSnap,
      onFullscreen: () => void toggleFullscreen(rootRef.current),
      onHaptic: (ms) => latest.current.buzz(ms),
    });
    if (window.location.search.includes("xydebug")) {
      (window as unknown as { __xy?: Engine }).__xy = created;
    }
    const unbindNative = bindNativeApp(() => latest.current.back(), created.pause);
    setEngine(created);
    return () => {
      unbindNative();
      created.destroy();
      setEngine(null);
    };
  }, []);

  useEffect(blockBrowserGestures, []);
  useEffect(() => engine?.setTouchUi(touchUi), [engine, touchUi]);
  useEffect(() => engine?.configure(save.settings), [engine, save.settings]);
  useEffect(() => engine?.setAutoFire(layout?.autoFire ?? true), [engine, layout]);
  useEffect(() => {
    if (sideways) engine?.pause();
  }, [engine, sideways]);
  useEffect(() => {
    setViews([]);
    if (status === "playing") hideSystemBars();
  }, [status]);
  // Browsing the stage menu previews other stages; leaving it brings the chosen one back.
  useEffect(() => {
    if (status === "menu" && view !== "stages") engine?.showStage(save.stage);
  }, [engine, status, view, save.stage]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // With a screen open on top, Escape closes that screen instead of resuming the game behind it.
      if ((e.code === "Escape" || e.code === "KeyP") && latest.current.views.length) {
        e.preventDefault();
        e.stopImmediatePropagation();
        latest.current.back();
      } else if (e.code === "Enter" && !(document.activeElement instanceof HTMLButtonElement)) {
        const main = document.querySelector<HTMLButtonElement>("[data-primary]:not(:disabled)");
        if (!main) return;
        e.preventDefault();
        main.click();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);

  return (
    <div className="app" ref={rootRef}>
      <div className="safe-probe" ref={probeRef} aria-hidden="true" />
      <div className={`arena ${touchUi ? "" : "has-dock"}`} ref={hostRef}>
        <canvas ref={canvasRef} className="game-canvas pixelated" tabIndex={0} aria-label="X Y War battlefield" />
      </div>

      {snap && engine && status === "playing" && !sideways && (
        <Hud
          snap={snap}
          touchUi={touchUi}
          showFps={save.settings.showFps}
          onCycle={() => engine.cycleWeapon(1)}
          onWeapon={engine.selectWeapon}
          onMute={engine.toggleSound}
          onPause={engine.pause}
        />
      )}
      {snap && engine && layout && viewport && status === "playing" && touchUi && !sideways && (
        <TouchControls engine={engine} snap={snap} layout={layout} viewport={viewport} onBuzz={buzz} />
      )}

      {status === "menu" && !view && (
        <StartScreen
          save={save}
          onPlay={() => play()}
          onOpen={open}
          onMute={() => engine?.toggleSound()}
          onFullscreen={canFullscreen ? () => void toggleFullscreen(rootRef.current) : undefined}
        />
      )}
      {view === "stages" && <StageScreen save={save} onBack={back} onPreview={(id) => { engine?.showStage(id); engine?.click(); }} onPlay={play} />}
      {view === "heroes" && (
        <HeroScreen
          save={save}
          onBack={back}
          onClick={() => engine?.click()}
          onSelect={(id) => { engine?.setCharacter(id); setViews([]); }}
          onPlay={(id) => { engine?.setCharacter(id); play(); }}
        />
      )}
      {view === "arsenal" && (
        <ArsenalScreen save={save} onBack={back} onClick={() => engine?.click()} onEquip={(weapon) => { updateSave({ weapon }); engine?.click(); }} />
      )}
      {view === "settings" && <SettingsScreen settings={save.settings} onChange={updateSettings} onEditControls={() => open("editor")} onClose={back} />}

      {snap && status === "paused" && !view && (
        <PauseScreen
          snap={snap}
          settings={save.settings}
          onChange={updateSettings}
          onResume={() => engine?.togglePause()}
          onRestart={() => play()}
          onMenu={() => engine?.quitToMenu()}
          onSettings={() => open("settings")}
          onEditControls={() => open("editor")}
        />
      )}
      {snap && status === "upgrade" && <UpgradeScreen snap={snap} touchUi={touchUi} onPick={(i) => engine?.chooseUpgrade(i)} />}
      {snap && (status === "gameover" || status === "victory") && (
        <ResultScreen snap={snap} onRetry={() => play()} onMenu={() => engine?.quitToMenu()} onNext={play} />
      )}

      {snap && layout && viewport && view === "editor" && (
        <LayoutEditor
          viewport={viewport}
          layout={layout}
          snap={snap}
          onCancel={back}
          onSave={(next) => {
            storeLayout(next);
            setStoredLayout(next);
            back();
          }}
        />
      )}

      {sideways && <RotateOverlay paused={status === "paused"} onForce={canForceLandscape ? () => void toggleFullscreen(rootRef.current) : undefined} />}
    </div>
  );
}

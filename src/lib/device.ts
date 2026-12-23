import { Capacitor } from "@capacitor/core";
import { useCallback, useEffect, useLayoutEffect, useState, useSyncExternalStore, type RefObject } from "react";
import type { Viewport } from "./touchLayout";

/** True inside the Android (or iOS) app, false in any browser or installed PWA. */
export const isNativeApp = Capacitor.isNativePlatform();

export function useMediaQuery(query: string) {
  const subscribe = useCallback(
    (notify: () => void) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", notify);
      return () => list.removeEventListener("change", notify);
    },
    [query],
  );
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches);
}

/**
 * Whether to show touch controls. Phones and tablets start with them; a laptop with a touchscreen
 * gets them when the screen is touched and loses them again on the next mouse click.
 */
export function useTouchUi() {
  const touchFirst = useMediaQuery("(pointer: coarse)");
  const [lastInput, setLastInput] = useState<"touch" | "mouse" | null>(null);
  useEffect(() => {
    const onDown = (e: PointerEvent) => setLastInput(e.pointerType === "mouse" ? "mouse" : "touch");
    window.addEventListener("pointerdown", onDown, { capture: true, passive: true });
    return () => window.removeEventListener("pointerdown", onDown, { capture: true });
  }, []);
  return lastInput ? lastInput === "touch" : touchFirst;
}

/**
 * Measures the game area and the safe-area insets around it, and keeps up with rotation, browser bars
 * and split screen. `probe` is an invisible element padded with the insets.
 */
export function useViewport(probe: RefObject<HTMLElement | null>) {
  const [viewport, setViewport] = useState<Viewport | null>(null);
  useLayoutEffect(() => {
    const element = probe.current;
    if (!element) return;
    const measure = () => {
      const box = element.getBoundingClientRect();
      const pad = getComputedStyle(element);
      const next: Viewport = {
        width: box.width,
        height: box.height,
        top: parseFloat(pad.paddingTop),
        right: parseFloat(pad.paddingRight),
        bottom: parseFloat(pad.paddingBottom),
        left: parseFloat(pad.paddingLeft),
      };
      setViewport((old) => (old && (Object.keys(next) as (keyof Viewport)[]).every((k) => old[k] === next[k]) ? old : next));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    window.visualViewport?.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.visualViewport?.removeEventListener("resize", measure);
    };
  }, [probe]);
  return viewport;
}

/**
 * Stops the browser from reading drags here as scrolls or flings. Chrome otherwise swallows the first
 * tap after a quick drag, so a button pressed right after letting go of a stick would do nothing.
 * `within` limits this to matching children, for areas that also hold ordinary buttons.
 */
export function useRawTouch(area: RefObject<HTMLElement | null>, within?: string) {
  useEffect(() => {
    const element = area.current;
    if (!element) return;
    const claim = (e: TouchEvent) => {
      if (!within || (e.target as Element).closest(within)) e.preventDefault();
    };
    // React registers touchstart as passive, which can't be prevented, hence the native listener.
    element.addEventListener("touchstart", claim, { passive: false });
    return () => element.removeEventListener("touchstart", claim);
  }, [area, within]);
}

export const canVibrate = typeof navigator.vibrate === "function";

export function vibrate(ms: number) {
  if (canVibrate) navigator.vibrate(ms);
}

/** Blocks the long-press menu and iOS pinch-zoom, which CSS alone can't. */
export function blockBrowserGestures() {
  const block = (e: Event) => e.preventDefault();
  document.addEventListener("contextmenu", block);
  document.addEventListener("gesturestart", block);
  return () => {
    document.removeEventListener("contextmenu", block);
    document.removeEventListener("gesturestart", block);
  };
}

/** Missing from TypeScript's DOM types because desktop browsers and iOS don't implement it. */
type LockableOrientation = ScreenOrientation & { lock?: (orientation: "landscape") => Promise<void> };
const orientation = () => screen.orientation as LockableOrientation | undefined;

export const canFullscreen = !isNativeApp && document.fullscreenEnabled;
/** Browsers only allow an orientation lock while fullscreen, so one needs the other. */
export const canForceLandscape = canFullscreen && typeof orientation()?.lock === "function";

export async function toggleFullscreen(element: HTMLElement | null) {
  try {
    if (document.fullscreenElement) {
      await document.exitFullscreen();
      return;
    }
    await element?.requestFullscreen({ navigationUI: "hide" });
    await orientation()?.lock?.("landscape");
  } catch {
    /* Refused: an embedded page, or a screen that can't rotate. The game works either way. */
  }
}

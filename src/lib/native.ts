import { App as NativeApp } from "@capacitor/app";
import { SystemBars } from "@capacitor/core";
import { isNativeApp } from "./device";

/**
 * Hides the Android status and navigation bars. capacitor.config.json does this at launch, but an
 * edge swipe brings them back for good, so it is repeated whenever play starts or resumes.
 */
export function hideSystemBars() {
  if (isNativeApp) void SystemBars.hide().catch(() => undefined);
}

/**
 * Connects Android's Back button and app switching. Without this, Back (easy to trigger with a thumb
 * near the screen edge) would close the app in the middle of a run.
 */
export function bindNativeApp(onBack: () => boolean, onLeave: () => void) {
  if (!isNativeApp) return () => undefined;
  const listeners = [
    NativeApp.addListener("backButton", () => {
      if (!onBack()) void NativeApp.minimizeApp();
    }),
    NativeApp.addListener("pause", onLeave),
  ];
  return () => {
    for (const listener of listeners) void listener.then((handle) => handle.remove());
  };
}

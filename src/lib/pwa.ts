import { isNativeApp } from "./device";

/**
 * Makes the hosted web version installable and playable offline.
 *
 * Skipped in the native app (its files are already local, and a worker could keep serving old ones
 * after an update), when index.html is opened straight from disk, and inside embedded previews.
 */
export function setupPwa() {
  const hosted = window.location.protocol.startsWith("http") && window.top === window.self;
  if (isNativeApp || !hosted) return;

  const manifest = document.createElement("link");
  manifest.rel = "manifest";
  manifest.href = "./manifest.json";
  document.head.append(manifest);

  if (import.meta.env.PROD && "serviceWorker" in navigator) {
    navigator.serviceWorker.register("./sw.js").catch(() => undefined);
  }
}

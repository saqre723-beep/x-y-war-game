# X Y War — mobile / Capacitor packaging

The game is fully self-contained: every sprite, effect and sound is generated in
code, and the build is a single `dist/index.html`. No CDN or font requests, so it
runs with the network off.

## Build the web bundle

```bash
npm run build     # outputs dist/
```

## Wrap it as an Android APK

Capacitor is not installed in this project by default (its `package.json` entry is
yours to manage), so install it next to the project first:

```bash
npm install @capacitor/core @capacitor/cli @capacitor/android
npx cap add android        # uses capacitor.config.json (webDir: dist)
npx cap sync
npx cap open android       # then Build > Build APK(s) in Android Studio
```

Two one-line Android tweaks that make it feel like a native app:

1. In `android/app/src/main/AndroidManifest.xml`, add to the `<activity>` tag:
   `android:screenOrientation="sensorLandscape" android:configChanges="orientation|keyboardHidden|screenSize|smallestScreenSize|screenLayout"`
2. In `android/app/src/main/res/values/styles.xml`, use `AppTheme.NoActionBarLaunch`
   with a `#05060b` window background so there is no white splash flash.

## What is already handled for you

- **Dual touch controls** — left stick moves, right stick aims and auto-fires
  (with gentle aim magnetism), plus Ability / SWAP / Pause buttons.
- **Gesture blocking** — `touch-action`, `user-select: none`,
  `-webkit-touch-callout: none`, `overscroll-behavior: none`, and pinch/context
  menu prevention in JS.
- **Viewport** — `maximum-scale=1.0, user-scalable=no, viewport-fit=cover`, and
  every overlay/control honours `env(safe-area-inset-*)` for notches.
- **Landscape lock** — the manifest requests landscape, and a friendly
  "Rotate your device" screen appears (and auto-pauses) if the phone is portrait.
- **Audio unlock** — a one-time capture listener unlocks and primes Web Audio on
  the very first tap, and resumes it when the app returns from background.
- **HUD scaling** — on touch devices the 12-slot weapon bar swaps to a compact
  pill that sits between the two thumbs.
- **PWA** — `manifest.json`, maskable SVG icon and a network-first service
  worker, so `Add to Home Screen` works offline too.

## Debugging on device

Add `?xydebug` to the URL to expose the engine as `window.__xy`, then attach
`chrome://inspect` to the WebView.

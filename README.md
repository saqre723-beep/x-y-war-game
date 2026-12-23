# X Y War

Retro pixel-art arena shooter built with React, Vite and Canvas: 6 stages plus Endless, 22 weapons and 10 heroes. All
art, sound and music is generated in code, so the game needs no network connection.

```bash
npm install
npm run dev       # play while developing
npm run build     # writes dist/
npm run preview   # serves dist/ on http://localhost:4173
```

## Build the Android APK

You need Node 24 or newer and the current Android Studio, which includes the Android SDK and Java 21.

**1. Pick your app ID.** Set `appId` in `capacitor.config.json` to something you own. Google Play never lets you change
it after the first upload.

**2. Create the Android project, launcher icons and splash screen:**

```bash
npm install
npm run build
npx cap add android
npx @capacitor/assets@4 generate --android --iconBackgroundColor "#0a0d1a" --iconBackgroundColorDark "#0a0d1a" --splashBackgroundColor "#05060b" --splashBackgroundColorDark "#05060b"
```

**3. Lock it to landscape and allow vibration.** In `android/app/src/main/AndroidManifest.xml`, add one line to each of
the first two tags, and the permission next to the `INTERNET` one near the end:

```xml
<application
    android:appCategory="game"

<activity
    android:screenOrientation="sensorLandscape"

<uses-permission android:name="android.permission.VIBRATE" />
```

The first two belong together: tablets on Android 16 and newer ignore the landscape lock unless the app is marked as a
game. Without the third, the vibration setting does nothing in the app.

**4. Build it.** Run `npx cap open android` and choose Build > Generate App Bundles or APKs > Generate APKs, or use a
terminal with `ANDROID_HOME` and `JAVA_HOME` (Java 21) set:

```bash
cd android
./gradlew assembleDebug   # android/app/build/outputs/apk/debug/app-debug.apk
```

After changing the game, run `npm run build && npx cap sync android` and build again.

## Test it as a PWA

Run `npm run build && npm run preview` and open http://localhost:4173 in Chrome. Install it from the address bar, then
go offline to check that it still starts. To test on a phone, host the `dist` folder on any https address, because
browsers only allow installing and offline use over https.

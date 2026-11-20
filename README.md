# Boxy POS

Point-of-sale and kitchen ERP for Boxy Cloud Kitchen. React + Vite web app, packaged for Android with [Capacitor 8](https://capacitorjs.com/). Data is stored on the device first and synced to Google Sheets through a Google Apps Script web app (`backend/Code.gs`).

## Setup

```bash
npm install
cp .env.example .env   # then fill in your login and Google Sheet / Apps Script URLs
```

## Web

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run dev:host` | Dev server reachable from a phone on the same Wi-Fi |
| `npm run build` | Production build into `dist/` |
| `npm run lint` | ESLint (build output and `android/` are ignored) |

## Android

Requirements: Android Studio (SDK 36) and JDK 21.

| Command | What it does |
| --- | --- |
| `npm run cap:sync` | Build the web app and copy it into the Android project |
| `npm run android:run` | Build, sync and run on a connected phone or emulator |
| `npm run cap:open` | Open the project in Android Studio |
| `npm run android:apk` | Build a debug APK → `android/app/build/outputs/apk/debug/app-debug.apk` |
| `npm run android:release` | Build a release bundle (`.aab`); configure signing in Android Studio first |
| `npm run android:assets` | Regenerate the app icon and splash screen from `assets/` |

Run `npm run cap:sync` after every web change before building in Android Studio.

### How the app behaves on a phone

- **Edge-to-edge screen:** the app draws behind the status bar and gesture bar. Capacitor passes the bar sizes to CSS, and the layout pads with the `pt-safe`, `pb-safe` and `pb-bottom-nav` utilities in `src/index.css`.
- **Back button** (`src/utils/nativeBridge.js`, `src/hooks/useBackHandler.js`): closes the open dialog or menu first, then goes back a screen, and exits the app from the dashboard or the login screen.
- **Keyboard:** the bottom tab bar hides while typing, and the focused field scrolls into view.
- **Status bar:** icon colours follow the app's light/dark theme.
- **Offline:** changes are saved on the device and queued. The header shows *Offline* or *N pending* until the queue syncs.
- **Printing and sharing:** receipts print through Android's print service (`BoxyPrintPlugin.java`). PDFs and images open the Android share sheet.

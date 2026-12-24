# Ashvo POS

Point-of-sale and kitchen ERP for multiple companies, each with its own login and Google Sheet. React + Vite web app, packaged for Android with [Capacitor 8](https://capacitorjs.com/). Data is stored on the device first and synced to Google Sheets through a Google Apps Script web app (`backend/Code.gs`).

## Setup

```bash
npm install
cp .env.example .env   # then fill in the Apps Script URL and Admin password
```

## Users and separate Google Sheets

Every user has their own login and their own Google Sheet. The Apps Script checks the login on each request and only opens that user's sheet. The administrator can open any user's data. The original sheet (`SPREADSHEET_ID` in `backend/Code.gs`) holds Boxy Cloud Kitchen's data.

First-time setup:

1. Sync every device that runs an older version of the app until nothing is pending.
2. Paste `backend/Code.gs` into the Apps Script project and save.
3. **Deploy > New deployment > Web app**, execute as **Me**, access **Anyone**. Put the new URL in `.env` as `VITE_GOOGLE_SCRIPT_URL`, then rebuild the app.
4. Select `setupAdmin` in the editor, click **Run** and approve the permissions. Copy the setup code from the log.
5. Open the app's address followed by `/admin?setup`, enter the code and choose the administrator username and password. To reset a forgotten administrator password later, repeat steps 4 and 5.
6. Once every device has the new app, archive the old deployment. Until then, anyone with the old URL can read and change the main sheet without a login.

Everyone uses the same sign-in screen. The administrator login opens the admin page (`/admin`), which shows only users; any other login opens that company's POS. Both can stay open in separate tabs. New users arrive in two ways:

- They use **Register** on the sign-in screen. They cannot sign in until you press **Give access** on the admin page.
- You press **Create new user** on the admin page.

Both ask for a Gmail address, and each Gmail can have only one account. Dots, capitals and `+anything` in the address are ignored. The app does not check that the person owns the Gmail, so check it before giving access.

**Forgot password?** on the sign-in screen also sends you a request. The old password keeps working until you press **Allow**; ask the user first if they sent it.

Choosing a sheet:

- **Boxy:** name the user `Boxy Cloud Kitchen`, choose **Use an existing sheet** and paste the original sheet's link. All existing data stays there.
- **Other companies:** choose **Create a new sheet**.

New sheets are created in the Google Drive of the account that owns the script.

For later backend changes, use **Manage deployments > Edit > New version** so the URL stays the same.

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

# The Great Christmas Quiz – Fire TV edition

The same quiz as the laptop version, but the Fire TV Stick runs the whole thing. You don't need the laptop on Christmas Day. Phones join it over the home Wi-Fi exactly as before, and the TV is controlled with the Fire TV remote.

It works on Fire TV devices that run **Fire OS 6, 7 or 8**, which covers most sticks from 2017 onwards. It won't install on the newest "Vega OS" sticks (Fire TV Stick 4K Select), because they can't run Android apps.

## Remote control

| Button | What it does |
|---|---|
| Arrows + **OK** | Move the gold highlight and select (lobby buttons, settings, sliders) |
| **☰** (menu) | Settings |
| **⏯** | Pause / carry on |
| **⏩** | Next (start the quiz, skip ahead) |
| **⏪** | Music on/off |
| **↩** (back) | Close settings. Press twice in the lobby to close the quiz |

## Installing it the first time

1. **Allow installs.** On the Fire TV go to **Settings → My Fire TV → Developer options**. If that menu isn't there, open **Settings → My Fire TV → About** and press OK on the device name 7 times. In Developer options, turn on **Install unknown apps** (or **Apps from Unknown Sources**).
2. **Get the Downloader app.** Search for "Downloader" on the Fire TV home screen and install it (it's free, by AFTVnews). In Developer options → Install unknown apps, turn **Downloader** on.
3. **Send the app from this laptop.** On the laptop, in the quiz folder, run:
   ```
   node firetv\serve-apk.js
   ```
   It prints an address like `http://192.168.1.50:8080/quiz.apk`.
4. **Install it.** In Downloader, type that address and press Go, then Install, then Open.

You only do this once. "The Great Christmas Quiz" then appears in your Fire TV apps (it's under **Your Apps & Channels → See all**, and you can move it to the front).

## Updating

Open **☰ Settings → 📲 App & updates** on the TV and choose **Install update**. The TV also checks when it starts, and shows a message if there's a new version.

The first time, Fire OS asks you to allow the quiz to install apps. It opens the right screen; turn it on and press Install again.

**Publishing an update** (on the laptop). The Fire TV app uses the same version numbers as the laptop quiz.

1. Change `versionName` in `firetv/version.properties` and `version` in `package.json`, for example to `1.3.1`.
2. Commit, tag `v1.3.1` and push as usual.
3. Run `firetv\release.ps1 -Notes "What changed"`.

This builds the app and attaches it to the GitHub release `v1.3.1` on the repository set in `version.properties` (`updateRepo`), creating the release if needed. The TV only updates from releases that have the app attached, and only from a **public** repository.

## Changing settings from a phone

Anyone can open the full settings on their phone: ⚙️ on the phone, then **🔐 Quiz settings**. You can also go straight to `http://<fire-tv-address>:3000/admin`. It asks for the admin password, which is `santa` until you change it in the TV's ⚙️ Settings → Connection. It's only meant to stop people changing things by accident, so it isn't secure. While a game is running, phones can change the look, music and voice, but not the question packs or the number of questions.

## Music quiz

The Fire TV has the same music quiz as the laptop version. Press **🎵 Start music quiz** in the lobby. The song clips come from Apple's free previews, so the Fire TV needs the internet. Song packs are CSV files with `artist`, `title` and `year` columns, imported like question packs. See the main README for details.

## Picture and logo quizzes

The **📸 picture quiz** (famous faces in 8 categories) and **🏷️ logo quiz** (500 brands in 8 categories) work just like on the laptop and need the internet. See the main README for details.

## Wi-Fi name on the join screen

The join screen shows the name of the Wi-Fi network the Fire TV is on, so guests pick the right one. Android only tells apps the network name if they have location permission, so the first time the quiz opens it asks for it. Say **Allow** to see the name; if you don't, the quiz works the same and just says "the home Wi-Fi".

## Adding question packs

On a phone or laptop on the same Wi-Fi, open `http://<fire-tv-address>:3000/import`. The address is shown in the TV's ⚙️ Settings → Question packs. There you can upload a CSV or JSON pack, or paste one in. The built-in packs are the same as the laptop version's `packs/` folder.

## Building it yourself

`firetv\build.ps1` produces `firetv\dist\ChristmasQuiz-FireTV-<version>.apk`. It needs:

- a JDK
- After changing how the villagers look (`village-crowd.js`, `village-town.js` or `village-folk.js`), run `node firetv/tools/crowd-sheets.js` with a quiz running, so the Fire TV's ready-painted pictures in `public/crowd` match.
- Android build tools in `C:\Development\android-sdk` (or set `ANDROID_SDK`):
  - `build-tools\35.0.0`
  - `platforms\android-30` and `platforms\android-25`
  - `maven\` containing nanohttpd 2.3.1, nanohttpd-websocket 2.3.1, zxing core 3.5.3 and org.json (desktop testing only)

The app is signed with a key kept in `%USERPROFILE%\.christmasquiz\firetv-release.keystore`. **Back that file up.** Updates must be signed with the same key, or the TV will refuse them, and you'd have to uninstall and reinstall the app.

`firetv\build.ps1 -Desktop` runs the Fire TV quiz server on the laptop, so you can test it in a browser at `http://localhost:3000/host?tv=1`. The arrow keys and Enter act like the remote.

## How it fits together

| Part | Where it is | What it does |
|---|---|---|
| Quiz screens | `public/` (shared with the laptop version) | Copied into the app when it's built, so fixes to the screens apply to both versions |
| TV extras | `web/` | Remote navigation, the App & updates tab, the pack upload page, and a small stand-in for Socket.IO that uses plain WebSockets |
| Quiz server | `src/core/` | A Java version of `server.js`: game, question packs, neural voice, QR code |
| Android app | `src/android/` | The full-screen TV view, remote buttons, the backup voice and the self-updater |

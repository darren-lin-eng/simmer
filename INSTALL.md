# Install Simmer on your iPhone (from Windows, free)

Simmer is built on a GitHub-hosted Mac and installed with your free Apple ID. A free Apple ID signs apps for **7 days**; after that the app will not open until you re-install it. Re-installing over the existing app keeps your recipes, log and photos.

## One-time setup on the PC

1. Install **iTunes** and **iCloud for Windows** from Apple's website (the downloads on apple.com, not the Microsoft Store versions). Sideloadly and AltStore need Apple's drivers from them.
2. Install **Sideloadly** (sideloadly.io) or **AltStore** with AltServer (altstore.io).

## One-time setup on the iPhone

1. Connect the iPhone to the PC with a cable and tap **Trust** on the phone.
2. After the first install (below), turn on **Developer Mode**: Settings, Privacy & Security, Developer Mode, then restart when asked.
3. Trust your Apple ID as a developer: Settings, General, VPN & Device Management, your Apple ID, Trust.

## Get the app file

1. Open the repository on GitHub, then **Actions**, then the latest green **iPhone build** run.
2. Under **Artifacts**, download **Simmer-ipa** and unzip it. You get `Simmer.ipa`.

A new build runs on every push to `main`. You can also start one by hand: Actions, iPhone build, Run workflow.

## Install

**Sideloadly:** open Sideloadly, choose your iPhone, drag `Simmer.ipa` in, enter your Apple ID **in Sideloadly**, and press Start.

**AltStore:** with AltServer running on the PC and the phone on the same Wi-Fi, open AltStore on the phone, My Apps, +, and pick `Simmer.ipa`.

## Every 7 days

- **AltStore** refreshes Simmer by itself when the PC is on, AltServer is running and the phone is on the same Wi-Fi.
- **Sideloadly:** install the same `Simmer.ipa` again. It goes over the existing app and keeps your data.

Export a backup now and then (Settings, Export backup). Deleting the app deletes its data.

## First launch

- Start any timer: iOS asks whether Simmer may send notifications. Allow it, or a locked phone will not ring.
- Settings shows whether notifications are on.

## Check on the phone

These depend on iOS itself and cannot be checked from Windows:

1. **Locked-phone alarm:** start a 1-minute timer, lock the phone. In a minute a "Done" notification should ring with Simmer's alarm (a few seconds of high beeps), not a single ding.
2. **Pause and delete:** start a 2-minute timer, pause it, lock the phone, wait 3 minutes: nothing should ring. Start another, delete it, lock: nothing should ring.
3. **Tap the notification:** it should open Simmer on Timers.
4. **Cooking mode keeps the screen on:** open a recipe, Cook this, leave the phone for longer than its auto-lock time. The screen should stay on.
5. **Photo:** finish a cook, add a photo from the camera and from the library. The first time, iOS asks for camera or photo access.
6. **Export:** Settings, Export backup should open the share sheet; save to Files. Import it again with Settings, Choose a backup file.
7. **Silent switch:** with the ring switch on silent, note whether the notification makes a sound (iOS normally keeps it quiet).
8. **Re-install:** after a re-install, your recipes and log should still be there.

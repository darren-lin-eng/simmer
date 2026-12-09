import { Capacitor } from '@capacitor/core';

/** True inside the installed iPhone app, false in a browser or a Home Screen web app. */
export function isNative(): boolean {
  return Capacitor.isNativePlatform();
}

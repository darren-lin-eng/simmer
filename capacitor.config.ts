import type { CapacitorConfig } from '@capacitor/cli';

/** Native iPhone wrapper. The web build in dist/ is the whole app; see README "Native build". */
const config: CapacitorConfig = {
  appId: 'io.github.darrenlineng.simmer',
  appName: 'Simmer',
  webDir: 'dist',
  ios: {
    // The page handles safe areas itself with env(safe-area-inset-*).
    contentInset: 'never',
    backgroundColor: '#8fd6ff',
    limitsNavigationsToAppBoundDomains: false,
  },
};

export default config;

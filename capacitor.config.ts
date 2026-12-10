import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.hyundaiaccent.studio3d',
  appName: 'Accent 3D',
  webDir: 'dist',
  backgroundColor: '#080b10',
  server: {
    androidScheme: 'https',
    cleartext: false,
  },
  android: {
    backgroundColor: '#080b10',
    allowMixedContent: false,
    webContentsDebuggingEnabled: false,
  },
  plugins: {
    CapacitorUpdater: {
      // Self-hosted automatic OTA updates via GitHub Releases (no paid account required)
      autoUpdate: 'off',
      statsUrl: '',
      autoDeleteFailed: true,
      autoDeletePrevious: true,
      resetWhenUpdate: true,
      responseTimeout: 60,
      appReadyTimeout: 25000,
    },
  },
};

export default config;

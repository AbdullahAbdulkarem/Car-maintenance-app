import { Capacitor } from '@capacitor/core';
import { CapacitorUpdater } from '@capgo/capacitor-updater';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

// Register offline-first auto-updating Service Worker in web/PWA mode.
// Inside the native Android Capacitor APK, local files are already packed natively
// and CapacitorUpdater handles automatic background OTA bundle updates.
if (Capacitor.isNativePlatform()) {
  // Acknowledge boot immediately before React/3D mount so OTA bundles never roll back on slower phones
  CapacitorUpdater.notifyAppReady().catch(() => {});
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker
      .getRegistrations()
      .then((regs) => {
        for (const reg of regs) {
          reg.unregister().catch(() => {});
        }
      })
      .catch(() => {});
  }
  if ('caches' in window) {
    window.caches
      .keys()
      .then((keys) => Promise.all(keys.map((k) => window.caches.delete(k))))
      .catch(() => {});
  }
} else {
  registerSW({
    immediate: true,
    onRegisteredSW(_swUrl, registration) {
      if (registration) {
        // Check for fresh web updates periodically while open
        setInterval(() => {
          registration.update().catch(() => {});
        }, 10 * 60 * 1000);
      }
    },
  });
}

createRoot(document.getElementById('root')!).render(<App />);

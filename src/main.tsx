import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import './index.css';
import App from './App.tsx';

// Offline support: the service worker precaches the whole app. Updates install silently.
if ('serviceWorker' in navigator && import.meta.env.PROD) registerSW({ immediate: true });

// iOS Safari ignores user-scalable=no, so block pinch and multi-touch zoom gestures directly
// (unless the user has turned "Allow pinch to zoom" on in Settings → Profile & appearance).
const zoomAllowed = () => document.documentElement.dataset.zoom === 'on';
for (const type of ['gesturestart', 'gesturechange', 'gestureend']) {
  document.addEventListener(type, (e) => !zoomAllowed() && e.preventDefault(), { passive: false });
}
document.addEventListener('touchmove', (e) => e.touches.length > 1 && !zoomAllowed() && e.preventDefault(), { passive: false });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

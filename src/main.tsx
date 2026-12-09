import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    // Register v3 service worker (bypasses Vite dev modules safely and powers background Web Push notifications)
    navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .then((reg) => {
        // Trigger a silent update check so older v1/v2 caches are purged immediately
        reg.update().catch(() => undefined);
      })
      .catch(() => {
        // Service worker registration skipped (e.g. non-secure preview iframe or disabled storage)
      });
  });
}

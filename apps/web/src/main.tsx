import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createRouter, RouterProvider } from '@tanstack/react-router';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { clearMeCache } from './lib/api';
import { I18nProvider } from './lib/i18n';
import { supabase } from './lib/supabase';
import { routeTree } from './routeTree.gen';
import './styles/app.css';

// Capture the install prompt as early as possible — Chromium fires
// `beforeinstallprompt` once on load, potentially before React mounts.
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  (window as unknown as { __korttesInstallEvent?: Event }).__korttesInstallEvent = e;
  window.dispatchEvent(new Event('korttes:installable'));
});

// The generated registration script checks on every page load. Recheck while
// the app stays open as well, so an installed PWA adopts deployments promptly.
if ('serviceWorker' in navigator) {
  // Existing installations reload once when a newly deployed worker takes
  // control. First-time visitors are not reloaded after the initial install.
  const hadController = Boolean(navigator.serviceWorker.controller);
  let reloadingForUpdate = false;
  if (hadController) {
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (reloadingForUpdate) return;
      reloadingForUpdate = true;
      window.location.reload();
    });
  }

  window.addEventListener('load', () => {
    void navigator.serviceWorker.ready.then((registration) => {
      const update = () => void registration.update().catch(() => undefined);
      update();
      window.setInterval(update, 15 * 60 * 1000);
      window.addEventListener('online', update);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') update();
      });
    });
  });
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, staleTime: 30_000 },
  },
});

// Never reuse another account's cached profile, bookings or plan after switching.
let previousAuthUserId: string | null | undefined;
const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
  const userId = session?.user.id ?? null;
  if (previousAuthUserId !== undefined && previousAuthUserId !== userId) {
    clearMeCache();
    queryClient.clear();
  }
  previousAuthUserId = userId;
});
if (import.meta.hot) import.meta.hot.dispose(() => authListener.subscription.unsubscribe());

const router = createRouter({
  routeTree,
  context: { queryClient },
  defaultPreload: 'intent',
});

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <I18nProvider>
          <RouterProvider router={router} />
        </I18nProvider>
      </QueryClientProvider>
    </StrictMode>,
  );

  // Fade out the static loading splash once the app has mounted, but keep it on
  // screen for a minimum time so it reads as a branded splash, not a flash.
  const splash = document.getElementById('splash');
  if (splash) {
    const MIN_VISIBLE_MS = 2500;
    const remaining = Math.max(0, MIN_VISIBLE_MS - performance.now());
    setTimeout(() => {
      splash.classList.add('is-hidden');
      setTimeout(() => splash.remove(), 400);
    }, remaining);
  }
}

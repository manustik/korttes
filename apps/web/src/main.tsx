import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createRouter, RouterProvider } from '@tanstack/react-router';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { I18nProvider } from './lib/i18n';
import { routeTree } from './routeTree.gen';
import './styles/app.css';

// Capture the install prompt as early as possible — Chromium fires
// `beforeinstallprompt` once on load, potentially before React mounts.
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  (window as typeof window & { __korttesInstallEvent?: Event }).__korttesInstallEvent = e;
  window.dispatchEvent(new Event('korttes:installable'));
});

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, staleTime: 30_000 },
  },
});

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

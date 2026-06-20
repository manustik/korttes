import { useNavigate } from '@tanstack/react-router';
import { useEffect, useRef } from 'react';
import { toast } from 'sonner';
import { clearMeCache, destinationAfterAuth } from '@/lib/api';
import { currentLocale } from '@/lib/i18n-core';
import { supabase } from '@/lib/supabase';

const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined;

// Minimal typing for the Google Identity Services global.
interface GoogleId {
  initialize(config: { client_id: string; callback: (resp: { credential: string }) => void }): void;
  renderButton(parent: HTMLElement, options: Record<string, unknown>): void;
}
declare global {
  interface Window {
    google?: { accounts?: { id?: GoogleId } };
  }
}

let gsiPromise: Promise<void> | null = null;
function loadGsi(): Promise<void> {
  if (window.google?.accounts?.id) return Promise.resolve();
  if (gsiPromise) return gsiPromise;
  gsiPromise = new Promise<void>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.defer = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('GIS failed to load'));
    document.head.appendChild(s);
  });
  return gsiPromise;
}

/**
 * "Sign in with Google" using Google Identity Services + Supabase
 * signInWithIdToken. The Google flow runs on our own domain (the OAuth
 * client's authorized JS origin), so the consent screen shows korttes — never
 * the Supabase project URL. Renders nothing until VITE_GOOGLE_CLIENT_ID is set.
 */
// GIS caps the rendered button at 400px wide.
const GIS_MAX_WIDTH = 400;

export function GoogleSignInButton() {
  const ref = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!CLIENT_ID) return;
    let cancelled = false;

    // Re-render the GIS button at the container's real width (measured after
    // layout, capped at GIS's 400px max) so it spans full width like the other
    // buttons. Re-runs on resize/rotation.
    const render = (id: GoogleId) => {
      const el = ref.current;
      if (!el) return;
      const width = Math.min(GIS_MAX_WIDTH, Math.round(el.getBoundingClientRect().width) || 320);
      el.replaceChildren();
      id.renderButton(el, {
        type: 'standard',
        theme: 'filled_black',
        size: 'large',
        shape: 'pill',
        text: 'continue_with',
        logo_alignment: 'center',
        locale: currentLocale().slice(0, 2),
        width,
      });
    };

    let onResize: (() => void) | null = null;
    loadGsi()
      .then(() => {
        const id = window.google?.accounts?.id;
        if (cancelled || !id || !ref.current) return;
        id.initialize({
          client_id: CLIENT_ID,
          callback: async (resp) => {
            const { error } = await supabase.auth.signInWithIdToken({
              provider: 'google',
              token: resp.credential,
            });
            if (error) {
              toast.error(error.message);
              return;
            }
            clearMeCache();
            try {
              navigate({ to: await destinationAfterAuth() });
            } catch {
              navigate({ to: '/panel' });
            }
          },
        });
        render(id);
        let raf = 0;
        onResize = () => {
          cancelAnimationFrame(raf);
          raf = requestAnimationFrame(() => render(id));
        };
        window.addEventListener('resize', onResize);
      })
      .catch(() => {
        // GIS unavailable — silently skip the button.
      });
    return () => {
      cancelled = true;
      if (onResize) window.removeEventListener('resize', onResize);
    };
  }, [navigate]);

  if (!CLIENT_ID) return null;
  return <div ref={ref} className="w-full [&_iframe]:!mx-auto" />;
}

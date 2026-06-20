import { useEffect, useState } from 'react';
import { useI18n } from '@/lib/i18n';

/**
 * Smart "install this app" prompt.
 *
 * Platform reality:
 *  - Android / desktop Chromium → the browser fires `beforeinstallprompt`; we
 *    can show our own banner whose button opens the NATIVE install dialog.
 *  - iOS Safari → Apple forbids programmatic install. The only path is
 *    Share → "Add to Home Screen". We show a guided sheet with the steps.
 *  - iOS in-app browser (Instagram, Facebook…) → "Add to Home Screen" is not
 *    available at all; we tell the user to open it in Safari first.
 *
 * Hidden when already installed (standalone) and snoozed for 14 days on dismiss.
 */

type Mode = 'android' | 'ios' | 'ios-inapp' | null;

const DISMISS_KEY = 'korttes.install-dismissed';
const SNOOZE_MS = 14 * 24 * 60 * 60 * 1000;

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function isStandalone(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as { standalone?: boolean }).standalone === true
  );
}

function isSnoozed(): boolean {
  const ts = Number(window.localStorage.getItem(DISMISS_KEY) ?? 0);
  return Date.now() - ts < SNOOZE_MS;
}

function detectIOS(): boolean {
  const ua = navigator.userAgent;
  return (
    /iphone|ipad|ipod/i.test(ua) ||
    // iPadOS 13+ reports as Mac but has touch
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

function detectInApp(): boolean {
  // browsers embedded inside native apps where Add-to-Home-Screen is unavailable
  return /FBAN|FBAV|FB_IAB|Instagram|Line\/|Twitter|LinkedInApp|MicroMessenger|TikTok/i.test(
    navigator.userAgent,
  );
}

export function InstallPrompt() {
  const { t } = useI18n();
  const [mode, setMode] = useState<Mode>(null);
  const [shown, setShown] = useState(false); // drives the slide-in transition
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);

  // biome-ignore lint/correctness/useExhaustiveDependencies: install detection runs once on mount
  useEffect(() => {
    if (isStandalone() || isSnoozed()) return;
    // the superadmin panel is an internal desktop tool — no install nudges there
    if (window.location.pathname.startsWith('/superadmin')) return;

    const ios = detectIOS();
    const isIOSChromeOrFirefox = /CriOS|FxiOS|EdgiOS/i.test(navigator.userAgent);

    let timer: number | undefined;
    const reveal = (m: Mode) => {
      timer = window.setTimeout(() => {
        setMode(m);
        // next frame → trigger the transition
        requestAnimationFrame(() => setShown(true));
      }, 2500);
    };

    if (ios) {
      if (detectInApp()) reveal('ios-inapp');
      else if (!isIOSChromeOrFirefox) reveal('ios'); // proper iOS Safari
      return () => window.clearTimeout(timer);
    }

    // Android / desktop Chromium
    const pending = (window as { __korttesInstallEvent?: BeforeInstallPromptEvent })
      .__korttesInstallEvent;
    const onEvent = (e: Event) => {
      setDeferred(e as BeforeInstallPromptEvent);
      reveal('android');
    };
    if (pending) onEvent(pending);
    window.addEventListener('beforeinstallprompt', onEvent as EventListener);
    window.addEventListener('korttes:installable', () => {
      const ev = (window as { __korttesInstallEvent?: BeforeInstallPromptEvent })
        .__korttesInstallEvent;
      if (ev) onEvent(ev);
    });
    const onInstalled = () => dismiss();
    window.addEventListener('appinstalled', onInstalled);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('beforeinstallprompt', onEvent as EventListener);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  function dismiss() {
    window.localStorage.setItem(DISMISS_KEY, String(Date.now()));
    setShown(false);
    window.setTimeout(() => setMode(null), 250);
  }

  async function install() {
    if (!deferred) return;
    await deferred.prompt();
    await deferred.userChoice;
    setDeferred(null);
    dismiss();
  }

  if (!mode) return null;

  return (
    <div
      className="fixed inset-x-0 bottom-0 z-50 flex justify-center px-3"
      style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 12px)' }}
    >
      <div
        className={`w-full max-w-md rounded-card bg-ink text-paper shadow-2xl transition-all duration-300 ${
          shown ? 'translate-y-0 opacity-100' : 'translate-y-6 opacity-0'
        }`}
      >
        {mode === 'android' ? (
          <div className="flex items-center gap-3 p-3.5">
            <AppMark />
            <div className="min-w-0 flex-1">
              <p className="font-display text-sm font-bold leading-tight">
                {t('Instal·la korttes')}
              </p>
              <p className="truncate text-xs text-paper/60">
                {t('Reserva més ràpid des de la teva pantalla d’inici')}
              </p>
            </div>
            <button
              type="button"
              onClick={install}
              className="shrink-0 rounded-pill bg-lime px-4 py-2 font-display text-sm font-bold text-on-lime"
            >
              {t('Instal·la')}
            </button>
            <CloseButton onClick={dismiss} />
          </div>
        ) : null}

        {mode === 'ios' ? (
          <div className="p-4">
            <div className="flex items-center gap-3">
              <AppMark />
              <p className="flex-1 font-display text-sm font-bold leading-tight">
                {t('Instal·la-la al teu iPhone')}
              </p>
              <CloseButton onClick={dismiss} />
            </div>
            <p className="mt-3 flex flex-wrap items-center gap-1.5 text-sm text-paper/80">
              {t('Prem')}
              <ShareIcon />
              {t('i tria «Afegeix a la pantalla d’inici»')}
            </p>
            <button
              type="button"
              onClick={dismiss}
              className="mt-3 w-full rounded-pill border border-hairline-dark py-2 font-display text-sm font-bold text-paper"
            >
              {t('Entesos')}
            </button>
          </div>
        ) : null}

        {mode === 'ios-inapp' ? (
          <div className="p-4">
            <div className="flex items-center gap-3">
              <AppMark />
              <p className="flex-1 font-display text-sm font-bold leading-tight">
                {t('Obre korttes a Safari per instal·lar-la')}
              </p>
              <CloseButton onClick={dismiss} />
            </div>
            <p className="mt-3 flex flex-wrap items-center gap-1.5 text-sm text-paper/80">
              {t('Prem')}
              <DotsIcon />
              {t('i tria «Obre a Safari»')}
            </p>
            <button
              type="button"
              onClick={dismiss}
              className="mt-3 w-full rounded-pill border border-hairline-dark py-2 font-display text-sm font-bold text-paper"
            >
              {t('Entesos')}
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

/** Lime "k" squircle, the same mark as the app icon. */
function AppMark() {
  return (
    <svg viewBox="0 0 100 100" width="40" height="40" className="shrink-0" aria-hidden="true">
      <rect width="100" height="100" rx="24" fill="#1c1c19" />
      <g fill="none" stroke="#CCFF00" strokeWidth="13" strokeLinecap="round" strokeLinejoin="round">
        <path d="M34 18 V82" />
        <path d="M71 30 L39 51 L73 82" />
      </g>
    </svg>
  );
}

function CloseButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Cerrar"
      className="shrink-0 rounded-full p-1 text-paper/50 hover:text-paper"
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M6 6l12 12M18 6L6 18"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
    </button>
  );
}

/** iOS share glyph (square with an up arrow), drawn lime to stand out inline. */
function ShareIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      className="inline-block align-middle text-lime"
      aria-hidden="true"
    >
      <path
        d="M12 3v12M12 3L8 7M12 3l4 4"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M7 11H6a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6a2 2 0 0 0-2-2h-1"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** "•••" menu glyph for the in-app-browser case. */
function DotsIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      className="inline-block align-middle text-lime"
      aria-hidden="true"
    >
      <circle cx="5" cy="12" r="1.6" fill="currentColor" />
      <circle cx="12" cy="12" r="1.6" fill="currentColor" />
      <circle cx="19" cy="12" r="1.6" fill="currentColor" />
    </svg>
  );
}

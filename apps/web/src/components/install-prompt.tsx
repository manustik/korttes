import { type ReactNode, useCallback, useEffect, useState } from 'react';
import { useI18n } from '@/lib/i18n';

/**
 * Smart PWA installation prompt and reusable installation guide.
 *
 * Chromium can open a native installer through `beforeinstallprompt`. Apple
 * requires a manual Safari flow, so iPhone users get an explicit visual guide.
 */

type Mode = 'chromium' | 'ios' | 'ios-inapp' | null;

const DISMISS_KEY = 'korttes.install-dismissed';
const OPEN_GUIDE_EVENT = 'korttes:open-install-guide';
const SNOOZE_MS = 14 * 24 * 60 * 60 * 1000;

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

declare global {
  interface Window {
    __korttesInstallEvent?: BeforeInstallPromptEvent;
  }
}

export function openInstallGuide(): void {
  window.dispatchEvent(new Event(OPEN_GUIDE_EVENT));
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
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

function detectInApp(): boolean {
  return /FBAN|FBAV|FB_IAB|Instagram|Threads|WhatsApp|GSA\/|Line\/|Twitter|LinkedInApp|MicroMessenger|TikTok/i.test(
    navigator.userAgent,
  );
}

function detectMode(): Mode {
  if (import.meta.env.DEV) {
    const previewMode = new URLSearchParams(window.location.search).get('install-mode');
    if (previewMode === 'ios' || previewMode === 'ios-inapp' || previewMode === 'chromium') {
      return previewMode;
    }
  }
  if (detectIOS()) {
    const isAlternateBrowser = /CriOS|FxiOS|EdgiOS|OPiOS/i.test(navigator.userAgent);
    return detectInApp() || isAlternateBrowser ? 'ios-inapp' : 'ios';
  }
  return 'chromium';
}

export function InstallPrompt() {
  const { t } = useI18n();
  const [mode, setMode] = useState<Mode>(null);
  const [shown, setShown] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);

  const dismiss = useCallback(() => {
    window.localStorage.setItem(DISMISS_KEY, String(Date.now()));
    setGuideOpen(false);
    setShown(false);
    window.setTimeout(() => setMode(null), 250);
  }, []);

  // biome-ignore lint/correctness/useExhaustiveDependencies: install detection runs once on mount
  useEffect(() => {
    if (window.location.pathname.startsWith('/superadmin')) return;

    let timer: number | undefined;
    const reveal = (nextMode: Mode, delay = 2500) => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        setMode(nextMode);
        requestAnimationFrame(() => setShown(true));
      }, delay);
    };

    const onManualOpen = () => {
      if (isStandalone()) return;
      const pending = window.__korttesInstallEvent;
      if (pending) setDeferred(pending);
      setMode(detectMode());
      setGuideOpen(true);
      setShown(true);
    };
    window.addEventListener(OPEN_GUIDE_EVENT, onManualOpen);

    if (!isStandalone() && !isSnoozed()) {
      const ios = detectIOS();
      if (ios) {
        reveal(detectMode());
      } else {
        const onInstallable = (event: Event) => {
          const installEvent = event as BeforeInstallPromptEvent;
          setDeferred(installEvent);
          reveal('chromium');
        };
        const pending = window.__korttesInstallEvent;
        if (pending) onInstallable(pending);
        window.addEventListener('beforeinstallprompt', onInstallable as EventListener);

        const onCapturedInstallable = () => {
          const installEvent = window.__korttesInstallEvent;
          if (installEvent) onInstallable(installEvent);
        };
        window.addEventListener('korttes:installable', onCapturedInstallable);

        const onInstalled = () => dismiss();
        window.addEventListener('appinstalled', onInstalled);

        return () => {
          window.clearTimeout(timer);
          window.removeEventListener(OPEN_GUIDE_EVENT, onManualOpen);
          window.removeEventListener('beforeinstallprompt', onInstallable as EventListener);
          window.removeEventListener('korttes:installable', onCapturedInstallable);
          window.removeEventListener('appinstalled', onInstalled);
        };
      }
    }

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener(OPEN_GUIDE_EVENT, onManualOpen);
    };
  }, []);

  useEffect(() => {
    if (!guideOpen) return;
    const previousOverflow = document.body.style.overflow;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') dismiss();
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [guideOpen, dismiss]);

  async function install() {
    if (!deferred) {
      setGuideOpen(true);
      return;
    }
    await deferred.prompt();
    const choice = await deferred.userChoice;
    if (choice.outcome === 'accepted') dismiss();
    setDeferred(null);
  }

  if (!mode) return null;

  if (guideOpen) {
    return (
      <InstallGuide
        mode={mode}
        canInstall={Boolean(deferred)}
        onInstall={install}
        onClose={dismiss}
      />
    );
  }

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
        {mode === 'chromium' ? (
          <div className="flex items-center gap-3 p-3.5">
            <AppMark />
            <div className="min-w-0 flex-1">
              <p className="font-display text-sm font-bold leading-tight">{t('Instala korttes')}</p>
              <p className="truncate text-xs text-paper/60">
                {t('Reserva más rápido desde tu pantalla de inicio')}
              </p>
            </div>
            <button
              type="button"
              onClick={install}
              className="shrink-0 rounded-pill bg-lime px-4 py-2 font-display text-sm font-bold text-on-lime"
            >
              {deferred ? t('Instalar') : t('Ver los pasos')}
            </button>
            <CloseButton onClick={dismiss} />
          </div>
        ) : (
          <div className="p-4">
            <div className="flex items-center gap-3">
              <AppMark />
              <div className="min-w-0 flex-1">
                <p className="font-display text-sm font-bold leading-tight">
                  {mode === 'ios-inapp'
                    ? t('Abre korttes en Safari para instalarla')
                    : t('Instálala en tu iPhone')}
                </p>
                <p className="mt-0.5 text-xs text-paper/60">
                  {t('Te enseñamos dónde pulsar, paso a paso')}
                </p>
              </div>
              <CloseButton onClick={dismiss} />
            </div>
            <button
              type="button"
              onClick={() => setGuideOpen(true)}
              className="mt-3 w-full rounded-pill bg-lime py-2.5 font-display text-sm font-bold text-on-lime"
            >
              {t('Ver los pasos')}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function InstallGuide({
  mode,
  canInstall,
  onInstall,
  onClose,
}: {
  mode: Exclude<Mode, null>;
  canInstall: boolean;
  onInstall: () => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const isIOS = mode === 'ios' || mode === 'ios-inapp';

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center md:items-center md:p-5">
      <button
        type="button"
        aria-label={t('Cerrar')}
        className="absolute inset-0 size-full bg-ink/70 backdrop-blur-sm"
        onClick={onClose}
      />
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="install-guide-title"
        className="relative w-full max-w-md overflow-y-auto rounded-t-[28px] bg-paper shadow-2xl md:rounded-[28px]"
        style={{
          maxHeight: 'calc(100svh - env(safe-area-inset-top) - 12px)',
          paddingBottom: 'env(safe-area-inset-bottom)',
        }}
      >
        <header className="sticky top-0 z-10 flex items-center gap-3 border-b border-hairline bg-paper/95 px-5 py-4 backdrop-blur">
          <AppMark size={46} />
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted">
              {t('Guía de instalación')}
            </p>
            <h2 id="install-guide-title" className="font-display text-lg font-bold">
              {isIOS ? t('Instalar Korttes en tu iPhone') : t('Instalar Korttes')}
            </h2>
          </div>
          <GuideCloseButton onClick={onClose} />
        </header>

        <div className="px-5 pb-5 pt-6">
          <h3 className="max-w-[11ch] font-display text-[34px] font-bold uppercase leading-[0.92] tracking-tight">
            {mode === 'ios-inapp'
              ? t('Cinco pasos y listo')
              : isIOS
                ? t('Cuatro toques y listo')
                : t('Tu app, a un toque')}
          </h3>
          <p className="mt-3 max-w-sm text-sm leading-relaxed text-muted">
            {isIOS
              ? t('Hazlo una sola vez. No necesitas buscarla en App Store.')
              : t('No ocupa casi espacio y podrás abrirla como cualquier otra app.')}
          </p>

          <div className="mt-7">
            {mode === 'ios-inapp' ? (
              <InstallStep
                number={1}
                icon={<DotsIcon />}
                title={t('Abre esta página en Safari')}
                body={t('Abre el menú (••• o Compartir) y elige «Abrir en Safari».')}
              />
            ) : null}

            {isIOS ? (
              <>
                <InstallStep
                  number={mode === 'ios-inapp' ? 2 : 1}
                  icon={<ShareIcon />}
                  title={t('Pulsa el botón Compartir')}
                  body={t(
                    'Es el cuadrado con una flecha hacia arriba. Suele estar en la barra inferior de Safari.',
                  )}
                />
                <InstallStep
                  number={mode === 'ios-inapp' ? 3 : 2}
                  icon={<AddToHomeIcon />}
                  title={t('Busca «Añadir a pantalla de inicio»')}
                  body={t('Desliza el menú hacia arriba si no aparece a primera vista.')}
                />
                <InstallStep
                  number={mode === 'ios-inapp' ? 4 : 3}
                  icon={<ConfirmIcon />}
                  title={t('Confirma con «Añadir»')}
                  body={t('Está arriba a la derecha. No necesitas cambiar el nombre.')}
                />
                <InstallStep
                  number={mode === 'ios-inapp' ? 5 : 4}
                  icon={<AppMark size={24} />}
                  title={t('Abre Korttes desde su nuevo icono')}
                  body={t(
                    'Busca el icono negro con la k verde. Entra y vuelve a Ajustes para activar las notificaciones.',
                  )}
                  last
                />
              </>
            ) : (
              <>
                <InstallStep
                  number={1}
                  icon={<DownloadIcon />}
                  title={canInstall ? t('Pulsa «Instalar ahora»') : t('Abre el menú del navegador')}
                  body={
                    canInstall
                      ? t('Se abrirá la confirmación de tu navegador.')
                      : t('Pulsa ⋮ y busca «Instalar aplicación» o «Añadir a pantalla de inicio».')
                  }
                />
                <InstallStep
                  number={2}
                  icon={<ConfirmIcon />}
                  title={t('Confirma la instalación')}
                  body={t('Pulsa «Instalar» cuando te lo pregunte el navegador.')}
                />
                <InstallStep
                  number={3}
                  icon={<AppMark size={24} />}
                  title={t('Busca el icono de Korttes')}
                  body={t('Aparecerá junto al resto de tus aplicaciones.')}
                  last
                />
              </>
            )}
          </div>

          <button
            type="button"
            onClick={isIOS ? onClose : onInstall}
            className="mt-2 min-h-12 w-full rounded-pill bg-ink px-5 font-display text-[15px] font-bold text-paper"
          >
            {isIOS ? t('Ya sé cómo hacerlo') : canInstall ? t('Instalar ahora') : t('Entendido')}
          </button>
          {isIOS ? (
            <p className="mt-3 text-center text-xs leading-relaxed text-muted">
              {t('Al terminar, abre Korttes desde el icono nuevo, no desde Safari.')}
            </p>
          ) : null}
        </div>
      </section>
    </div>
  );
}

function InstallStep({
  number,
  icon,
  title,
  body,
  last = false,
}: {
  number: number;
  icon: ReactNode;
  title: string;
  body: string;
  last?: boolean;
}) {
  return (
    <div className="grid grid-cols-[42px_1fr] gap-3">
      <div className="flex flex-col items-center">
        <div className="relative flex size-10 items-center justify-center rounded-xl bg-lime text-ink">
          {icon}
          <span className="absolute -right-1.5 -top-1.5 flex size-5 items-center justify-center rounded-full border-2 border-paper bg-ink font-display text-[10px] font-bold text-paper">
            {number}
          </span>
        </div>
        {!last ? <span className="my-1 h-full min-h-7 w-px bg-hairline" /> : null}
      </div>
      <div className="pb-5">
        <p className="font-display text-[15px] font-bold leading-tight">{title}</p>
        <p className="mt-1 text-[13px] leading-relaxed text-muted">{body}</p>
      </div>
    </div>
  );
}

/** Lime "k" squircle, the same mark as the app icon. */
function AppMark({ size = 40 }: { size?: number }) {
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} className="shrink-0" aria-hidden="true">
      <rect width="100" height="100" rx="24" fill="#1c1c19" />
      <g fill="none" stroke="#CCFF00" strokeWidth="13" strokeLinecap="round" strokeLinejoin="round">
        <path d="M34 18 V82" />
        <path d="M71 30 L39 51 L73 82" />
      </g>
    </svg>
  );
}

function CloseButton({ onClick }: { onClick: () => void }) {
  const { t } = useI18n();
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={t('Cerrar')}
      className="shrink-0 rounded-full p-1 text-paper/50 hover:text-paper"
    >
      <CloseIcon />
    </button>
  );
}

function GuideCloseButton({ onClick }: { onClick: () => void }) {
  const { t } = useI18n();
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={t('Cerrar')}
      className="flex size-9 shrink-0 items-center justify-center rounded-full border border-hairline bg-surface text-muted"
    >
      <CloseIcon />
    </button>
  );
}

function CloseIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function ShareIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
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

function DotsIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="5" cy="12" r="1.7" fill="currentColor" />
      <circle cx="12" cy="12" r="1.7" fill="currentColor" />
      <circle cx="19" cy="12" r="1.7" fill="currentColor" />
    </svg>
  );
}

function AddToHomeIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="4" y="4" width="16" height="16" rx="3" stroke="currentColor" strokeWidth="2" />
      <path d="M12 8v8M8 12h8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function ConfirmIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2" />
      <path
        d="m8 12 2.5 2.5L16.5 9"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function DownloadIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 3v12m0 0 4-4m-4 4-4-4M5 19h14"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

import { Bell, BellRing, ChevronRight, Download } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { openInstallGuide } from '@/components/install-prompt';
import { useI18n } from '@/lib/i18n';
import { enablePush, isIosNeedsInstall, type PushState, pushState } from '@/lib/push';
import { cn } from '@/lib/utils';

/** Card/button to enable Web Push notifications for the current account. */
export function EnablePush({
  description,
  className,
}: {
  description?: string;
  className?: string;
}) {
  const { t } = useI18n();
  const [state, setState] = useState<PushState | 'loading'>('loading');

  useEffect(() => {
    setState(pushState());
  }, []);

  if (state === 'loading') return null;

  if (state === 'unsupported') {
    // iOS only delivers push once the PWA is installed on the home screen.
    if (isIosNeedsInstall()) {
      return (
        <button
          type="button"
          onClick={openInstallGuide}
          className={cn(
            'w-full rounded-card border border-hairline bg-surface px-4 py-4 text-left transition-colors hover:bg-paper-soft',
            className,
          )}
        >
          <span className="flex items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-lime/25 text-ink">
              <Download className="size-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-semibold text-ink">
                {t('Instalar Korttes en tu iPhone')}
              </span>
              <span className="mt-0.5 block text-xs leading-relaxed text-muted">
                {t(
                  'Para recibir avisos en iPhone, primero instala Korttes. Te guiamos paso a paso.',
                )}
              </span>
            </span>
            <ChevronRight className="size-4 shrink-0 text-muted" />
          </span>
          <span className="mt-3 flex min-h-9 items-center justify-center rounded-pill bg-ink px-4 font-display text-sm font-bold text-paper">
            {t('Ver los pasos')}
          </span>
        </button>
      );
    }
    return null;
  }

  if (state === 'granted') {
    return (
      <div
        className={cn(
          'flex items-center gap-3 rounded-card border border-lime/50 bg-lime/10 px-4 py-3',
          className,
        )}
      >
        <BellRing className="size-5 shrink-0 text-ink" />
        <p className="text-sm font-medium text-ink">{t('Notificaciones activadas')}</p>
      </div>
    );
  }

  async function activate() {
    const ok = await enablePush();
    setState(pushState());
    if (ok) {
      toast.success(t('Notificaciones activadas'));
    } else if (typeof Notification !== 'undefined' && Notification.permission === 'denied') {
      toast.error(t('Has bloqueado las notificaciones en el navegador'));
    }
  }

  return (
    <button
      type="button"
      onClick={activate}
      className={cn(
        'flex w-full items-center gap-3 rounded-card border border-hairline bg-surface px-4 py-3 text-left transition-colors hover:bg-paper-soft',
        className,
      )}
    >
      <Bell className="size-5 shrink-0 text-ink" />
      <div>
        <p className="text-[15px] font-medium">{t('Activar notificaciones')}</p>
        <p className="text-xs text-muted">{description ?? t('No te pierdas ninguna cita')}</p>
      </div>
    </button>
  );
}

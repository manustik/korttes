import { useQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { Copy, Gift } from 'lucide-react';
import { toast } from 'sonner';
import { SettingsHeader } from '@/components/panel/settings-header';
import { Button } from '@/components/ui/button';
import { PageLoader } from '@/components/ui/spinner';
import { adminApi } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { tx } from '@/lib/i18n-core';

export const Route = createFileRoute('/panel/settings/referral')({
  component: ReferralPage,
});

interface ReferralInfo {
  code: string;
  earnedMonths: number;
}

function ReferralPage() {
  const { t } = useI18n();
  const query = useQuery({
    queryKey: ['referral'],
    queryFn: () => adminApi<ReferralInfo>('/referral'),
  });

  if (query.isLoading || !query.data) {
    return (
      <main className="safe-top px-5">
        <SettingsHeader title={t('Invita y gana')} />
        <PageLoader />
      </main>
    );
  }

  const { code, earnedMonths } = query.data;
  const link = `${window.location.origin}/negocio?ref=${code}`;
  const message = t(
    'Te invito a korttes, el sistema de reservas para peluquerías. Usa mi código {code} al suscribirte.',
  ).replace('{code}', code);

  async function copyCode() {
    await navigator.clipboard.writeText(code);
    toast.success(tx('Código copiado'));
  }
  async function share() {
    if (navigator.share) {
      try {
        await navigator.share({ title: 'korttes', text: message, url: link });
        return;
      } catch {
        // user dismissed — fall through to copying the link
      }
    }
    await navigator.clipboard.writeText(link);
    toast.success(tx('Enlace copiado'));
  }

  return (
    <main className="safe-top px-5">
      <SettingsHeader title={t('Invita y gana')} />

      <div className="rounded-card border border-lime/50 bg-lime/10 p-5 text-center">
        <Gift className="mx-auto size-7 text-ink" />
        <h2 className="mt-2 font-display text-xl font-bold tracking-tight">
          {t('Invita y gana un mes gratis')}
        </h2>
        <p className="mt-1 text-sm text-muted">
          {t(
            'Cuando otra peluquería se suscriba con tu código, te regalamos un mes gratis. Sin límite.',
          )}
        </p>
      </div>

      <p className="mt-5 text-xs font-semibold uppercase tracking-wide text-muted">
        {t('Tu código')}
      </p>
      <button
        type="button"
        onClick={copyCode}
        className="mt-1 flex w-full items-center justify-between gap-3 rounded-card border border-hairline bg-surface px-4 py-3 transition-colors hover:bg-paper-soft"
      >
        <span className="font-display text-2xl font-bold tracking-[0.2em]">{code}</span>
        <Copy className="size-5 shrink-0 text-muted" />
      </button>

      <Button size="lg" className="mt-3 w-full" onClick={share}>
        {t('Compartir invitación')}
      </Button>

      <div className="mt-6 flex items-center justify-between gap-3 rounded-card border border-hairline bg-surface px-4 py-3">
        <span className="text-[15px] font-medium">{t('Meses gratis ganados')}</span>
        <span className="font-display text-2xl font-bold tabular-nums">{earnedMonths}</span>
      </div>
    </main>
  );
}

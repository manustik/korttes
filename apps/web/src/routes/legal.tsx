import { createFileRoute, Link, Outlet } from '@tanstack/react-router';
import { ChevronLeft } from 'lucide-react';
import { LangToggle } from '@/components/ui/lang-toggle';
import { useI18n } from '@/lib/i18n';

export const Route = createFileRoute('/legal')({
  component: LegalLayout,
});

function LegalLayout() {
  const { t } = useI18n();
  return (
    <div className="mx-auto min-h-dvh w-full md:max-w-2xl">
      <header className="safe-top sticky top-0 z-10 flex items-center justify-between border-b border-hairline bg-paper/90 px-5 py-4 backdrop-blur">
        <Link
          to="/"
          aria-label={t('Atrás')}
          className="flex items-center gap-1.5 text-ink transition-opacity hover:opacity-70"
        >
          <ChevronLeft className="size-5" />
          <span className="font-display text-xl font-bold tracking-tight">korttes</span>
        </Link>
        <LangToggle />
      </header>
      <Outlet />
    </div>
  );
}

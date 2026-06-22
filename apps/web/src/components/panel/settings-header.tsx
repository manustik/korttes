import { Link } from '@tanstack/react-router';
import { ChevronLeft } from 'lucide-react';

export function SettingsHeader({
  title,
  back = '/panel/settings',
}: {
  title: string;
  back?: string;
}) {
  return (
    <header className="flex items-center gap-2 py-4">
      <Link
        to={back}
        className="-ml-2 flex size-10 items-center justify-center rounded-full hover:bg-paper-soft"
        aria-label="back"
      >
        <ChevronLeft className="size-5" />
      </Link>
      <h1 className="font-display text-2xl font-bold tracking-tight">{title}</h1>
    </header>
  );
}

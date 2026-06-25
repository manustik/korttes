import { useQuery } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { ChevronRight, Search } from 'lucide-react';
import { useState } from 'react';
import { eur } from '@/components/superadmin/ui';
import { PageLoader } from '@/components/ui/spinner';
import { adminApi } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { currentLocale } from '@/lib/i18n-core';
import { cn } from '@/lib/utils';

interface ClientRow {
  customerId: string;
  name: string | null;
  phone: string | null;
  email: string | null;
  total: number;
  noShows: number;
  spentCents: number;
  lastVisit: string | null;
  blocked: boolean;
}

export const Route = createFileRoute('/panel/clients/')({
  component: ClientsPage,
});

function ClientsPage() {
  const { t } = useI18n();
  const [q, setQ] = useState('');
  const [absences, setAbsences] = useState(false);

  const query = useQuery({
    queryKey: ['clients', q, absences],
    queryFn: () =>
      adminApi<{ customers: ClientRow[] }>(
        `/customers?${new URLSearchParams({
          ...(q.trim() ? { q: q.trim() } : {}),
          ...(absences ? { filter: 'absences' } : {}),
        })}`,
      ),
  });

  const rebookQuery = useQuery({
    queryKey: ['rebook-due'],
    queryFn: () =>
      adminApi<{ customers: { id: string; name: string | null; phone: string | null; lastVisit: string }[] }>(
        '/rebook-due',
      ),
  });

  const clients = query.data?.customers ?? [];
  const due = rebookQuery.data?.customers ?? [];

  return (
    <main className="safe-top px-5">
      <header className="py-4">
        <h1 className="font-display text-3xl font-bold tracking-tight">{t('Clientes')}</h1>
      </header>

      {due.length > 0 ? (
        <section className="mb-4">
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">
            {t('A recuperar')} ({due.length})
          </h2>
          <div className="flex flex-col gap-2">
            {due.map((cu) => (
              <Link
                key={cu.id}
                to="/panel/clients/$id"
                params={{ id: cu.id }}
                className="flex items-center gap-3 rounded-card border border-lime/50 bg-lime/10 p-4 transition-colors hover:bg-lime/15"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-medium">{cu.name || cu.phone || '—'}</p>
                  <p className="mt-0.5 text-sm text-muted">
                    {t('Última visita')}:{' '}
                    {new Intl.DateTimeFormat(currentLocale(), {
                      day: 'numeric',
                      month: 'short',
                    }).format(new Date(cu.lastVisit))}
                  </p>
                </div>
                <ChevronRight className="size-4 shrink-0 text-muted" />
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      <div className="flex items-center gap-2 rounded-full border border-hairline bg-surface px-3">
        <Search className="size-4 shrink-0 text-muted" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t('Buscar por nombre o teléfono')}
          className="h-11 min-w-0 flex-1 bg-transparent text-[15px] outline-none"
        />
      </div>

      <div className="mt-3 flex gap-2">
        <Chip active={!absences} onClick={() => setAbsences(false)}>
          {t('Todos')}
        </Chip>
        <Chip active={absences} onClick={() => setAbsences(true)}>
          {t('Ausencias')}
        </Chip>
      </div>

      <section className="mt-4 flex flex-col gap-2 pb-4">
        {query.isLoading ? (
          <PageLoader />
        ) : clients.length === 0 ? (
          <div className="rounded-card border border-dashed border-hairline py-14 text-center text-[15px] text-muted">
            {t('Aún no tienes clientes')}
          </div>
        ) : (
          clients.map((cu) => (
            <Link
              key={cu.customerId}
              to="/panel/clients/$id"
              params={{ id: cu.customerId }}
              className="flex items-center gap-3 rounded-card border border-hairline bg-surface p-4 transition-colors hover:bg-paper-soft"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] font-medium">
                  {cu.name || cu.phone || cu.email || '—'}
                </p>
                <p className="mt-0.5 truncate text-sm text-muted">
                  {cu.total} {t('Citas')}
                  {cu.spentCents > 0 ? ` · ${eur(cu.spentCents)}` : ''}
                  {cu.lastVisit
                    ? ` · ${new Intl.DateTimeFormat(currentLocale(), {
                        day: 'numeric',
                        month: 'short',
                      }).format(new Date(cu.lastVisit))}`
                    : ''}
                </p>
              </div>
              {cu.blocked ? (
                <span className="shrink-0 rounded-full bg-coral-soft px-2 py-0.5 text-xs font-semibold text-coral">
                  {t('Bloqueado')}
                </span>
              ) : cu.noShows > 0 ? (
                <span className="shrink-0 rounded-full bg-coral-soft px-2 py-0.5 text-xs font-semibold text-coral">
                  {cu.noShows} {t('Ausencias')}
                </span>
              ) : null}
              <ChevronRight className="size-4 shrink-0 text-muted" />
            </Link>
          ))
        )}
      </section>
    </main>
  );
}

function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'rounded-full border px-4 py-2 text-sm font-medium transition-colors',
        active
          ? 'border-ink bg-ink text-paper'
          : 'border-hairline bg-surface text-muted hover:bg-paper-soft',
      )}
    >
      {children}
    </button>
  );
}

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { Check, ChevronRight, Clock3, Copy, Plus, Trash2, UserRoundPlus, X } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { toast } from 'sonner';
import { SettingsHeader } from '@/components/panel/settings-header';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { PageLoader } from '@/components/ui/spinner';
import { ApiError, adminApi } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { tx } from '@/lib/i18n-core';
import type { Stylist } from '@/lib/types';
import { cn } from '@/lib/utils';

export const Route = createFileRoute('/panel/settings/stylists')({
  component: StylistsPage,
});

type Tab = 'team' | 'leave' | 'hours';
type AssignmentStrategy = 'balanced' | 'round_robin' | 'least_busy' | 'manual';

interface TeamMember extends Stylist {
  worker: { uid: string; name: string | null; photoUrl: string | null } | null;
  resolvedPermissions: {
    agenda: boolean;
    clients: boolean;
    stats: boolean;
    operations: boolean;
  };
}

interface LeaveRow {
  id: string;
  stylistId: string;
  stylistName: string;
  startsOn: string;
  endsOn: string;
  reason: string | null;
  status: 'pending' | 'approved' | 'rejected' | 'cancelled';
  reviewedAt: string | null;
  createdAt: string;
}

interface TimeEntry {
  id: string;
  stylistId: string;
  stylistName: string;
  clockedInAt: string;
  clockedOutAt: string | null;
  note: string | null;
}

function StylistsPage() {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<Tab>('team');
  const [newName, setNewName] = useState('');
  const [uid, setUid] = useState('');
  const [selected, setSelected] = useState<TeamMember | null>(null);

  const teamQuery = useQuery({
    queryKey: ['team'],
    queryFn: () =>
      adminApi<{ team: TeamMember[]; assignmentStrategy: AssignmentStrategy }>('/team'),
  });
  const inviteQuery = useQuery({
    queryKey: ['worker-invite'],
    queryFn: () => adminApi<{ code: string }>('/worker-invite'),
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['team'] });
    queryClient.invalidateQueries({ queryKey: ['stylists'] });
  };
  const onError = () => toast.error(tx('No se ha podido guardar'));
  const addByUid = useMutation({
    mutationFn: (code: string) =>
      adminApi('/stylists/by-uid', { method: 'POST', body: JSON.stringify({ uid: code }) }),
    onSuccess: () => {
      setUid('');
      invalidate();
      toast.success(tx('Añadido al equipo'));
    },
    onError: (error) => {
      if (error instanceof ApiError && error.status === 404) toast.error(tx('UID no encontrado'));
      else if (error instanceof ApiError && error.status === 409)
        toast.error(tx('Ya está en tu equipo'));
      else onError();
    },
  });
  const add = useMutation({
    mutationFn: (name: string) =>
      adminApi('/stylists', { method: 'POST', body: JSON.stringify({ name }) }),
    onSuccess: () => {
      setNewName('');
      invalidate();
    },
    onError,
  });
  const remove = useMutation({
    mutationFn: (id: string) => adminApi(`/stylists/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      setSelected(null);
      invalidate();
    },
    onError,
  });
  const updateAssignment = useMutation({
    mutationFn: (assignmentStrategy: AssignmentStrategy) =>
      adminApi('/salon', {
        method: 'PATCH',
        body: JSON.stringify({ assignmentStrategy }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['team'] });
      toast.success(tx('Reparto actualizado'));
    },
    onError,
  });

  function onAdd(event: FormEvent) {
    event.preventDefault();
    if (newName.trim()) add.mutate(newName.trim());
  }
  function onAddUid(event: FormEvent) {
    event.preventDefault();
    if (uid.trim()) addByUid.mutate(uid.trim().toUpperCase());
  }

  const inviteLink = inviteQuery.data
    ? `${window.location.origin}/trabajador?invite=${inviteQuery.data.code}`
    : null;
  const team = teamQuery.data?.team ?? [];

  return (
    <main className="safe-top px-5 pb-10">
      <SettingsHeader title={t('Equipo')} />

      <div className="mb-5 grid grid-cols-3 rounded-full border border-hairline bg-surface p-1">
        {(
          [
            ['team', 'Personas'],
            ['leave', 'Ausencias'],
            ['hours', 'Fichajes'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={cn(
              'h-9 rounded-full text-xs font-semibold',
              tab === id ? 'bg-ink text-paper' : 'text-muted',
            )}
          >
            {t(label)}
          </button>
        ))}
      </div>

      {tab === 'team' ? (
        <>
          <div className="mb-5 rounded-card border border-hairline bg-surface p-4">
            <p className="font-semibold">{t('Reservas sin profesional elegido')}</p>
            <p className="mt-1 text-sm leading-relaxed text-muted">
              {t('Decide cómo se reparten automáticamente entre las personas disponibles.')}
            </p>
            <select
              aria-label={t('Método de reparto')}
              className={`${selectCls} mt-3`}
              value={teamQuery.data?.assignmentStrategy ?? 'balanced'}
              disabled={teamQuery.isLoading || updateAssignment.isPending}
              onChange={(event) =>
                updateAssignment.mutate(event.target.value as AssignmentStrategy)
              }
            >
              <option value="balanced">{t('Equilibrar por número de citas')}</option>
              <option value="least_busy">{t('Equilibrar por tiempo ocupado')}</option>
              <option value="round_robin">{t('Rotación automática')}</option>
              <option value="manual">{t('Priorizar el orden del equipo')}</option>
            </select>
          </div>
          <TeamPanel
            team={team}
            loading={teamQuery.isLoading}
            inviteLink={inviteLink}
            newName={newName}
            uid={uid}
            adding={add.isPending || addByUid.isPending}
            setNewName={setNewName}
            setUid={setUid}
            onAdd={onAdd}
            onAddUid={onAddUid}
            onSelect={setSelected}
          />
        </>
      ) : null}
      {tab === 'leave' ? <LeavePanel team={team} /> : null}
      {tab === 'hours' ? <TimePanel /> : null}

      {selected ? (
        <MemberSheet
          member={selected}
          onClose={() => setSelected(null)}
          onSaved={(member) => {
            setSelected(member);
            invalidate();
          }}
          onRemove={() => remove.mutate(selected.id)}
        />
      ) : null}
    </main>
  );
}

function TeamPanel({
  team,
  loading,
  inviteLink,
  newName,
  uid,
  adding,
  setNewName,
  setUid,
  onAdd,
  onAddUid,
  onSelect,
}: {
  team: TeamMember[];
  loading: boolean;
  inviteLink: string | null;
  newName: string;
  uid: string;
  adding: boolean;
  setNewName: (value: string) => void;
  setUid: (value: string) => void;
  onAdd: (event: FormEvent) => void;
  onAddUid: (event: FormEvent) => void;
  onSelect: (member: TeamMember) => void;
}) {
  const { t } = useI18n();
  const [addingOpen, setAddingOpen] = useState(false);
  function copyInvite() {
    if (!inviteLink) return;
    navigator.clipboard?.writeText(inviteLink);
    toast.success(tx('Enlace copiado'));
  }
  return (
    <>
      <div className="mb-4 flex items-start justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold">{t('Tu equipo')}</h2>
          <p className="mt-1 text-sm text-muted">
            {t('Define quién ve agenda, clientes, estadísticas y operaciones.')}
          </p>
        </div>
        <button
          type="button"
          aria-label={t('Añadir')}
          onClick={() => setAddingOpen((value) => !value)}
          className="flex size-10 shrink-0 items-center justify-center rounded-full bg-lime"
        >
          <Plus className={cn('size-4 transition-transform', addingOpen && 'rotate-45')} />
        </button>
      </div>

      {addingOpen ? (
        <div className="mb-5 rounded-card border border-lime/50 bg-lime/5 p-4">
          <p className="mb-3 text-sm font-semibold">{t('Añadir persona')}</p>
          <form onSubmit={onAdd} className="flex gap-2">
            <Input
              placeholder={t('Nombre sin cuenta')}
              value={newName}
              onChange={(event) => setNewName(event.target.value)}
            />
            <Button type="submit" disabled={!newName.trim() || adding} className="h-12 shrink-0">
              {t('Añadir')}
            </Button>
          </form>
          <div className="my-3 flex items-center gap-2 text-xs text-muted">
            <span className="h-px flex-1 bg-hairline" />
            {t('o vincula su cuenta')}
            <span className="h-px flex-1 bg-hairline" />
          </div>
          <form onSubmit={onAddUid} className="flex gap-2">
            <Input
              placeholder={t('UID del trabajador')}
              value={uid}
              onChange={(event) => setUid(event.target.value.toUpperCase())}
            />
            <Button
              type="submit"
              variant="outline"
              disabled={!uid.trim() || adding}
              className="h-12 shrink-0"
            >
              {t('Vincular')}
            </Button>
          </form>
          <button
            type="button"
            onClick={copyInvite}
            className="mt-3 flex min-h-11 w-full items-center gap-3 rounded-chip border border-hairline bg-surface px-3 text-left"
          >
            <UserRoundPlus className="size-4 shrink-0" />
            <span className="min-w-0 flex-1 truncate text-sm text-muted">
              {inviteLink ?? t('Generando enlace…')}
            </span>
            <Copy className="size-4 shrink-0 text-muted" />
          </button>
        </div>
      ) : null}

      {loading ? <PageLoader /> : null}
      {!loading && team.length === 0 ? (
        <p className="rounded-card border border-dashed border-hairline py-10 text-center text-[15px] text-muted">
          {t('Aún no tienes equipo')}
        </p>
      ) : null}
      <div className="flex flex-col gap-2">
        {team.map((member) => (
          <button
            key={member.id}
            type="button"
            onClick={() => onSelect(member)}
            className="flex items-center gap-3 rounded-card border border-hairline bg-surface p-3 text-left"
          >
            {member.worker?.photoUrl ? (
              <img
                src={member.worker.photoUrl}
                alt=""
                className="size-11 shrink-0 rounded-full object-cover"
              />
            ) : (
              <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-lime/20 font-display text-lg font-bold">
                {member.name.charAt(0).toUpperCase()}
              </span>
            )}
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <p className="truncate text-[15px] font-semibold">{member.name}</p>
                {!member.isActive ? (
                  <span className="rounded-full bg-hairline px-2 py-0.5 text-[10px] text-muted">
                    {t('Inactivo')}
                  </span>
                ) : null}
              </div>
              <p className="mt-0.5 text-xs text-muted">
                {roleLabel(member.role, t)}
                {member.worker ? ` · UID ${member.worker.uid}` : ` · ${t('Sin cuenta')}`}
              </p>
            </div>
            <ChevronRight className="size-4 text-muted" />
          </button>
        ))}
      </div>
    </>
  );
}

function MemberSheet({
  member,
  onClose,
  onSaved,
  onRemove,
}: {
  member: TeamMember;
  onClose: () => void;
  onSaved: (member: TeamMember) => void;
  onRemove: () => void;
}) {
  const { t } = useI18n();
  const [name, setName] = useState(member.name);
  const [role, setRole] = useState(member.role);
  const [isActive, setIsActive] = useState(member.isActive);
  const [commission, setCommission] = useState(String(member.commissionBps / 100));
  const [productCommission, setProductCommission] = useState(
    String(member.productCommissionBps / 100),
  );
  const [target, setTarget] = useState(
    member.monthlyTargetCents == null ? '' : String(member.monthlyTargetCents / 100),
  );
  const [startedAt, setStartedAt] = useState(member.employmentStartedAt ?? '');
  const [allowWalkIns, setAllowWalkIns] = useState(member.allowWalkIns);
  const [notifyNew, setNotifyNew] = useState(member.notifyNewBooking);
  const [notifyCancel, setNotifyCancel] = useState(member.notifyCancellation);
  const [permissions, setPermissions] = useState(member.resolvedPermissions);

  const save = useMutation({
    mutationFn: () =>
      adminApi<{ stylist: TeamMember }>(`/stylists/${member.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: name.trim(),
          role,
          isActive,
          commissionBps: Math.round(Number(commission || 0) * 100),
          productCommissionBps: Math.round(Number(productCommission || 0) * 100),
          monthlyTargetCents: target ? Math.round(Number(target) * 100) : null,
          employmentStartedAt: startedAt || null,
          allowWalkIns,
          notifyNewBooking: notifyNew,
          notifyCancellation: notifyCancel,
          permissions,
        }),
      }),
    onSuccess: (result) => {
      onSaved({ ...member, ...result.stylist, resolvedPermissions: permissions });
      toast.success(tx('Cambios guardados'));
    },
    onError: () => toast.error(tx('No se ha podido guardar')),
  });

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/50 px-0 pt-8 backdrop-blur-sm">
      <button
        type="button"
        aria-label={t('Cerrar')}
        onClick={onClose}
        className="absolute inset-0"
      />
      <section className="safe-bottom relative max-h-[calc(100svh-1rem)] w-full max-w-md overflow-y-auto rounded-t-[28px] bg-paper px-5 pt-5 pb-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-muted">
              {t('Ajustes del profesional')}
            </p>
            <h2 className="font-display text-2xl font-bold">{member.name}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex size-10 items-center justify-center rounded-full border border-hairline bg-surface"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="mt-5 flex flex-col gap-4">
          <Field
            label={t('Nombre visible')}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <Field label={t('Rol')}>
            <select
              className={selectCls}
              value={role}
              onChange={(event) => setRole(event.target.value as Stylist['role'])}
            >
              <option value="worker">{t('Profesional')}</option>
              <option value="receptionist">{t('Recepción')}</option>
              <option value="manager">{t('Responsable')}</option>
            </select>
          </Field>
          <SettingToggle
            label={t('Visible y disponible para reservas')}
            on={isActive}
            onClick={() => setIsActive((value) => !value)}
          />
          <SettingToggle
            label={t('Puede atender clientes sin cita')}
            on={allowWalkIns}
            onClick={() => setAllowWalkIns((value) => !value)}
          />

          <div className="rounded-card border border-hairline bg-surface p-4">
            <p className="font-semibold">{t('Permisos')}</p>
            <p className="mt-0.5 text-xs text-muted">
              {t('Nunca podrá editar la suscripción ni ser propietario del negocio.')}
            </p>
            <div className="mt-3 flex flex-col divide-y divide-hairline">
              {(
                [
                  ['agenda', 'Agenda'],
                  ['clients', 'Clientes'],
                  ['stats', 'Estadísticas'],
                  ['operations', 'Operaciones'],
                ] as const
              ).map(([key, label]) => (
                <SettingToggle
                  key={key}
                  compact
                  label={t(label)}
                  on={permissions[key]}
                  onClick={() =>
                    setPermissions((current) => ({ ...current, [key]: !current[key] }))
                  }
                />
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field
              label={t('Comisión servicios (%)')}
              type="number"
              min="0"
              max="100"
              step="0.01"
              value={commission}
              onChange={(event) => setCommission(event.target.value)}
            />
            <Field
              label={t('Comisión productos (%)')}
              type="number"
              min="0"
              max="100"
              step="0.01"
              value={productCommission}
              onChange={(event) => setProductCommission(event.target.value)}
            />
          </div>
          <Field
            label={t('Objetivo mensual (€)')}
            type="number"
            min="0"
            step="0.01"
            placeholder={t('Sin objetivo')}
            value={target}
            onChange={(event) => setTarget(event.target.value)}
          />
          <Field
            label={t('Fecha de incorporación')}
            type="date"
            value={startedAt}
            onChange={(event) => setStartedAt(event.target.value)}
          />

          <div className="rounded-card border border-hairline bg-surface p-4">
            <p className="mb-2 font-semibold">{t('Notificaciones')}</p>
            <SettingToggle
              compact
              label={t('Nueva reserva')}
              on={notifyNew}
              onClick={() => setNotifyNew((value) => !value)}
            />
            <SettingToggle
              compact
              label={t('Reserva cancelada')}
              on={notifyCancel}
              onClick={() => setNotifyCancel((value) => !value)}
            />
          </div>

          <Link
            to="/panel/settings/stylist-hours/$id"
            params={{ id: member.id }}
            className="flex min-h-12 items-center justify-between rounded-card border border-hairline bg-surface px-4 text-[15px] font-medium"
          >
            <span className="flex items-center gap-2">
              <Clock3 className="size-4" />
              {t('Horario individual')}
            </span>
            <ChevronRight className="size-4 text-muted" />
          </Link>

          <Button size="lg" disabled={!name.trim() || save.isPending} onClick={() => save.mutate()}>
            {save.isPending ? t('Guardando…') : t('Guardar')}
          </Button>
          <button
            type="button"
            onClick={() =>
              window.confirm(t('¿Quitar a esta persona del equipo? Su cuenta no se borrará.')) &&
              onRemove()
            }
            className="flex min-h-11 items-center justify-center gap-2 rounded-full border border-coral/30 text-sm font-semibold text-coral"
          >
            <Trash2 className="size-4" />
            {t('Quitar del equipo')}
          </button>
        </div>
      </section>
    </div>
  );
}

function LeavePanel({ team }: { team: TeamMember[] }) {
  const { t } = useI18n();
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ['team-leave'],
    queryFn: () => adminApi<{ leave: LeaveRow[] }>('/team/leave'),
  });
  const [open, setOpen] = useState(false);
  const [stylistId, setStylistId] = useState('');
  const [startsOn, setStartsOn] = useState('');
  const [endsOn, setEndsOn] = useState('');
  const [reason, setReason] = useState('');
  const create = useMutation({
    mutationFn: () =>
      adminApi('/team/leave', {
        method: 'POST',
        body: JSON.stringify({
          stylistId,
          startsOn,
          endsOn,
          reason: reason.trim() || null,
          status: 'approved',
        }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['team-leave'] });
      setOpen(false);
      setReason('');
      toast.success(tx('Ausencia añadida'));
    },
    onError: () => toast.error(tx('No se ha podido guardar')),
  });
  const review = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'approved' | 'rejected' | 'cancelled' }) =>
      adminApi(`/team/leave/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['team-leave'] }),
  });
  const valid = Boolean(stylistId && startsOn && endsOn && endsOn >= startsOn);

  return (
    <section>
      <div className="mb-4 flex items-start justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold">{t('Vacaciones y ausencias')}</h2>
          <p className="mt-1 text-sm text-muted">
            {t('Las aprobadas bloquean automáticamente la disponibilidad del profesional.')}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          className="flex size-10 shrink-0 items-center justify-center rounded-full bg-lime"
        >
          <Plus className={cn('size-4 transition-transform', open && 'rotate-45')} />
        </button>
      </div>
      {open ? (
        <div className="mb-4 flex flex-col gap-3 rounded-card border border-lime/50 bg-lime/5 p-4">
          <Field label={t('Profesional')}>
            <select
              className={selectCls}
              value={stylistId}
              onChange={(event) => setStylistId(event.target.value)}
            >
              <option value="">{t('Selecciona…')}</option>
              {team.map((member) => (
                <option key={member.id} value={member.id}>
                  {member.name}
                </option>
              ))}
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field
              label={t('Desde')}
              type="date"
              value={startsOn}
              onChange={(event) => setStartsOn(event.target.value)}
            />
            <Field
              label={t('Hasta')}
              type="date"
              min={startsOn}
              value={endsOn}
              onChange={(event) => setEndsOn(event.target.value)}
            />
          </div>
          <Field
            label={t('Motivo')}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
          <Button disabled={!valid || create.isPending} onClick={() => create.mutate()}>
            {t('Añadir ausencia')}
          </Button>
        </div>
      ) : null}
      {query.isLoading ? <PageLoader /> : null}
      <div className="flex flex-col gap-2">
        {query.data?.leave.map((leave) => (
          <div key={leave.id} className="rounded-card border border-hairline bg-surface p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-semibold">{leave.stylistName}</p>
                <p className="mt-0.5 text-sm text-muted">
                  {leave.startsOn} – {leave.endsOn}
                </p>
                {leave.reason ? <p className="mt-1 text-xs text-muted">{leave.reason}</p> : null}
              </div>
              <StatusBadge status={leave.status} />
            </div>
            {leave.status === 'pending' ? (
              <div className="mt-3 grid grid-cols-2 gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => review.mutate({ id: leave.id, status: 'rejected' })}
                >
                  {t('Rechazar')}
                </Button>
                <Button
                  size="sm"
                  onClick={() => review.mutate({ id: leave.id, status: 'approved' })}
                >
                  <Check className="size-4" />
                  {t('Aprobar')}
                </Button>
              </div>
            ) : leave.status === 'approved' ? (
              <button
                type="button"
                onClick={() => review.mutate({ id: leave.id, status: 'cancelled' })}
                className="mt-3 text-xs font-semibold text-coral underline"
              >
                {t('Cancelar ausencia')}
              </button>
            ) : null}
          </div>
        ))}
      </div>
      {!query.isLoading && !query.data?.leave.length ? (
        <p className="rounded-card border border-dashed border-hairline p-6 text-center text-sm text-muted">
          {t('No hay ausencias registradas.')}
        </p>
      ) : null}
    </section>
  );
}

function TimePanel() {
  const { t } = useI18n();
  const query = useQuery({
    queryKey: ['team-time-entries'],
    queryFn: () => adminApi<{ entries: TimeEntry[] }>('/team/time-entries'),
  });
  return (
    <section>
      <h2 className="font-display text-xl font-bold">{t('Registro horario')}</h2>
      <p className="mt-1 mb-4 text-sm text-muted">
        {t('Cada profesional ficha desde su perfil. Aquí puedes revisar los últimos registros.')}
      </p>
      {query.isLoading ? <PageLoader /> : null}
      <div className="flex flex-col gap-2">
        {query.data?.entries.map((entry) => {
          const duration = entry.clockedOutAt
            ? Math.round(
                (new Date(entry.clockedOutAt).getTime() - new Date(entry.clockedInAt).getTime()) /
                  60000,
              )
            : null;
          return (
            <div
              key={entry.id}
              className="flex items-center gap-3 rounded-card border border-hairline bg-surface p-3"
            >
              <span
                className={cn(
                  'flex size-10 items-center justify-center rounded-full',
                  entry.clockedOutAt ? 'bg-paper' : 'bg-lime/20',
                )}
              >
                <Clock3 className="size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{entry.stylistName}</p>
                <p className="text-xs text-muted">
                  {new Intl.DateTimeFormat('es-ES', {
                    day: '2-digit',
                    month: 'short',
                    hour: '2-digit',
                    minute: '2-digit',
                  }).format(new Date(entry.clockedInAt))}
                </p>
              </div>
              <p className="text-sm font-semibold tabular-nums">
                {duration == null ? t('En curso') : formatDuration(duration)}
              </p>
            </div>
          );
        })}
      </div>
      {!query.isLoading && !query.data?.entries.length ? (
        <p className="rounded-card border border-dashed border-hairline p-6 text-center text-sm text-muted">
          {t('Aún no hay fichajes.')}
        </p>
      ) : null}
    </section>
  );
}

const selectCls =
  'h-12 w-full rounded-chip border border-hairline bg-surface px-3 text-[15px] outline-none focus:border-ink';

function SettingToggle({
  label,
  on,
  onClick,
  compact = false,
}: {
  label: string;
  on: boolean;
  onClick: () => void;
  compact?: boolean;
}) {
  return (
    <div
      className={cn(
        'flex items-center justify-between gap-4',
        compact ? 'py-2.5' : 'rounded-card border border-hairline bg-surface p-3',
      )}
    >
      <p className="text-[15px] font-medium">{label}</p>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        onClick={onClick}
        className={cn(
          'relative h-7 w-12 shrink-0 rounded-full transition-colors',
          on ? 'bg-lime' : 'bg-hairline',
        )}
      >
        <span
          className={cn(
            'absolute left-0.5 top-0.5 size-6 rounded-full bg-white shadow transition-transform',
            on ? 'translate-x-5' : 'translate-x-0',
          )}
        />
      </button>
    </div>
  );
}

function StatusBadge({ status }: { status: LeaveRow['status'] }) {
  const { t } = useI18n();
  const config = {
    pending: [t('Pendiente'), 'bg-amber-100 text-amber-900'],
    approved: [t('Aprobada'), 'bg-lime/20 text-ink'],
    rejected: [t('Rechazada'), 'bg-coral/10 text-coral'],
    cancelled: [t('Cancelada'), 'bg-hairline text-muted'],
  }[status];
  return (
    <span className={cn('rounded-full px-2 py-1 text-[10px] font-bold uppercase', config[1])}>
      {config[0]}
    </span>
  );
}

function roleLabel(role: Stylist['role'], t: (key: string) => string): string {
  return { worker: t('Profesional'), receptionist: t('Recepción'), manager: t('Responsable') }[
    role
  ];
}

function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return hours ? `${hours}h ${rest ? `${rest}m` : ''}` : `${rest}m`;
}

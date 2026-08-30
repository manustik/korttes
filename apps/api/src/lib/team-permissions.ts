import type { Stylist } from '@korttes/db';

export type TeamPermission = 'agenda' | 'clients' | 'stats' | 'operations';

const roleDefaults: Record<Stylist['role'], Record<TeamPermission, boolean>> = {
  worker: { agenda: false, clients: false, stats: false, operations: false },
  receptionist: { agenda: true, clients: true, stats: false, operations: false },
  manager: { agenda: true, clients: true, stats: true, operations: true },
};

export function resolvedTeamPermissions(stylist: Stylist): Record<TeamPermission, boolean> {
  const defaults = roleDefaults[stylist.role];
  return {
    agenda: stylist.permissions.agenda ?? defaults.agenda,
    clients: stylist.permissions.clients ?? defaults.clients,
    stats: stylist.permissions.stats ?? defaults.stats,
    operations: stylist.permissions.operations ?? defaults.operations,
  };
}

import type { Stylist } from '@korttes/db';
import { describe, expect, it } from 'vitest';
import { resolvedTeamPermissions } from './team-permissions.js';

function stylist(role: Stylist['role'], permissions: Stylist['permissions'] = {}): Stylist {
  return { role, permissions } as Stylist;
}

describe('resolvedTeamPermissions', () => {
  it('keeps a regular worker restricted to their own profile and appointments', () => {
    expect(resolvedTeamPermissions(stylist('worker'))).toEqual({
      agenda: false,
      clients: false,
      stats: false,
      operations: false,
    });
  });

  it('gives receptionists only agenda and client read access by default', () => {
    expect(resolvedTeamPermissions(stylist('receptionist'))).toEqual({
      agenda: true,
      clients: true,
      stats: false,
      operations: false,
    });
  });

  it('gives managers every read-only management view by default', () => {
    expect(resolvedTeamPermissions(stylist('manager'))).toEqual({
      agenda: true,
      clients: true,
      stats: true,
      operations: true,
    });
  });

  it('respects explicit per-membership overrides', () => {
    expect(
      resolvedTeamPermissions(
        stylist('manager', { agenda: true, clients: false, stats: false, operations: true }),
      ),
    ).toEqual({ agenda: true, clients: false, stats: false, operations: true });
  });
});

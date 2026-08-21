import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  selectResults: [] as unknown[][],
  updateResults: [] as unknown[][],
  setValues: [] as Record<string, unknown>[],
  sendPush: vi.fn(),
}));

function updateChain(result: unknown[]) {
  const chain = {
    set(values: Record<string, unknown>) {
      mocks.setValues.push(values);
      return chain;
    },
    where() {
      return chain;
    },
    returning: async () => result,
  };
  return chain;
}

function selectChain(result: unknown[]) {
  const chain = {
    from: () => chain,
    innerJoin: () => chain,
    where: () => chain,
    orderBy: () => chain,
    limit: async () => result,
  };
  return chain;
}

vi.mock('@korttes/db', () => {
  const table = new Proxy({}, { get: (_target, property) => String(property) });
  return {
    bookings: table,
    customers: table,
    salons: table,
    services: table,
    getDb: () => ({
      update: () => updateChain(mocks.updateResults.shift() ?? []),
      select: () => selectChain(mocks.selectResults.shift() ?? []),
    }),
  };
});
vi.mock('@korttes/shared/env', () => ({
  env: { VAPID_PUBLIC_KEY: 'public', VAPID_PRIVATE_KEY: 'private' },
}));
vi.mock('drizzle-orm', () => ({
  and: (...conditions: unknown[]) => conditions,
  asc: (value: unknown) => value,
  eq: (column: unknown, value: unknown) => ({ column, value, op: 'eq' }),
  gt: (column: unknown, value: unknown) => ({ column, value, op: 'gt' }),
  isNotNull: (value: unknown) => ({ value, op: 'not-null' }),
  isNull: (value: unknown) => ({ value, op: 'null' }),
  lt: (column: unknown, value: unknown) => ({ column, value, op: 'lt' }),
  lte: (column: unknown, value: unknown) => ({ column, value, op: 'lte' }),
  or: (...conditions: unknown[]) => conditions,
  sql: (parts: TemplateStringsArray) => parts.join(''),
}));
vi.mock('./push.js', () => ({
  formatWhen: () => 'sáb, 22 ago · 12:00',
  sendPush: mocks.sendPush,
}));

import { processReminderBatch } from './reminders.js';

const now = new Date('2026-08-21T08:00:00Z');
const startsAt = new Date('2026-08-22T10:00:00Z');
const claim = { id: 'booking-1', startsAt, attempts: 1 };
const reminder = {
  status: 'confirmed',
  customerLang: 'es',
  customerAuthUserId: 'user-1',
  salonName: 'Peluquería Uno',
  salonTimezone: 'Europe/Madrid',
  serviceName: 'Corte',
};

describe('persistent push reminders', () => {
  beforeEach(() => {
    mocks.selectResults = [[{ id: 'booking-1' }], [reminder]];
    mocks.updateResults = [[], [claim], []];
    mocks.setValues = [];
    mocks.sendPush.mockReset();
  });

  it('marks a claimed reminder as sent after at least one delivery', async () => {
    mocks.sendPush.mockResolvedValue({
      configured: true,
      subscriptions: 1,
      delivered: 1,
      failed: 0,
      pruned: 0,
    });

    const result = await processReminderBatch(now);

    expect(result).toEqual({ claimed: 1, sent: 1, retried: 0, skipped: 0 });
    expect(mocks.sendPush).toHaveBeenCalledWith('user-1', {
      title: 'Recordatorio de cita',
      body: 'Peluquería Uno\nCorte · sáb, 22 ago · 12:00',
      url: '/mis-reservas',
    });
    expect(mocks.setValues).toContainEqual(
      expect.objectContaining({ reminderStatus: 'sent', reminderClaimedAt: null }),
    );
  });

  it('persists a retry when the customer has not enabled push yet', async () => {
    mocks.sendPush.mockResolvedValue({
      configured: true,
      subscriptions: 0,
      delivered: 0,
      failed: 0,
      pruned: 0,
    });

    const result = await processReminderBatch(now);

    expect(result).toEqual({ claimed: 1, sent: 0, retried: 1, skipped: 0 });
    expect(mocks.setValues).toContainEqual(
      expect.objectContaining({
        reminderStatus: 'failed',
        reminderLastError: 'no_subscription',
        reminderClaimedAt: null,
      }),
    );
  });
});

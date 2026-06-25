import { randomBytes } from 'node:crypto';
import { getDb, type Worker, workers } from '@korttes/db';
import { eq } from 'drizzle-orm';

// Unambiguous alphabet (no I, O, 0, 1) for a short shareable UID.
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function generateUid(len = 8): string {
  const b = randomBytes(len);
  let s = '';
  for (let i = 0; i < len; i++) s += ALPHABET[(b[i] ?? 0) % ALPHABET.length];
  return s;
}

/** Find-or-create the worker account for an auth user, assigning a unique UID. */
export async function ensureWorker(
  authUserId: string,
  profile: { name?: string | null } = {},
): Promise<Worker> {
  const db = getDb();
  const existing = await db.query.workers.findFirst({
    where: eq(workers.authUserId, authUserId),
  });
  if (existing) {
    if (!existing.name && profile.name) {
      const [updated] = await db
        .update(workers)
        .set({ name: profile.name })
        .where(eq(workers.id, existing.id))
        .returning();
      return updated ?? existing;
    }
    return existing;
  }

  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const [created] = await db
        .insert(workers)
        .values({
          authUserId,
          uid: generateUid(),
          name: profile.name ?? null,
          acceptedTermsAt: new Date(),
        })
        .returning();
      if (created) return created;
    } catch {
      // UID collision or a concurrent insert → if the worker now exists, use it.
      const again = await db.query.workers.findFirst({
        where: eq(workers.authUserId, authUserId),
      });
      if (again) return again;
    }
  }
  throw new Error('Failed to create worker');
}

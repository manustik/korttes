import { createFileRoute, redirect } from '@tanstack/react-router';

/** Keeps old referral and marketing links working after moving the landing to the root. */
export const Route = createFileRoute('/negocio')({
  validateSearch: (search: Record<string, unknown>): { ref?: string } => ({
    ...(typeof search.ref === 'string' ? { ref: search.ref } : {}),
  }),
  beforeLoad: ({ search }) => {
    throw redirect({ to: '/', search: search.ref ? { ref: search.ref } : {} });
  },
});

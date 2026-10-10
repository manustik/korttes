import { hasProPlan } from '@korttes/shared';
import { createMiddleware } from 'hono/factory';
import { HTTPException } from 'hono/http-exception';
import type { SalonVariables } from './auth.js';

export function requiresProAdminPath(path: string, method: string): boolean {
  const relative = path.replace(/^.*\/admin/, '');
  return (
    /^\/(analytics|stats|team|operations|promotions|loyalty|rebook|rebook-due|reviews|worker-invite)(\/|$)/.test(
      relative,
    ) ||
    /^\/customers(?:\/|$)/.test(relative) ||
    relative === '/stylists/by-uid' ||
    (relative.startsWith('/crm/') && !/^\/crm\/clients(?:\/[^/]+)?$/.test(relative)) ||
    (relative === '/protection' && method !== 'GET')
  );
}

export const requirePlanFeature = createMiddleware<{ Variables: SalonVariables }>(
  async (c, next) => {
    if (requiresProAdminPath(c.req.path, c.req.method) && !hasProPlan(c.get('salon'))) {
      throw new HTTPException(402, { message: 'pro_required' });
    }
    await next();
  },
);

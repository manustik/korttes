import { createFileRoute } from '@tanstack/react-router';
import { MarketingLanding } from '@/components/marketing/marketing-landing';

export const Route = createFileRoute('/')({
  validateSearch: (search: Record<string, unknown>): { ref?: string } => ({
    ...(typeof search.ref === 'string' ? { ref: search.ref } : {}),
  }),
  component: LandingPage,
});

function LandingPage() {
  const { ref } = Route.useSearch();
  return <MarketingLanding referralCode={ref} />;
}

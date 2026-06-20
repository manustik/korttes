import type { QueryClient } from '@tanstack/react-query';
import { createRootRouteWithContext, Outlet } from '@tanstack/react-router';
import { Toaster } from 'sonner';
import { InstallPrompt } from '@/components/install-prompt';

interface RouterContext {
  queryClient: QueryClient;
}

export const Route = createRootRouteWithContext<RouterContext>()({
  component: RootLayout,
});

function RootLayout() {
  return (
    <div className="min-h-svh">
      <Outlet />
      <Toaster position="top-center" richColors />
      <InstallPrompt />
    </div>
  );
}

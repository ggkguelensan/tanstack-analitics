import { QueryClient } from '@tanstack/react-query';
import { createRouter } from '@tanstack/react-router';
import { setupRouterSsrQueryIntegration } from '@tanstack/react-router-ssr-query';
import type { ReactNode } from 'react';
import { bindQueryClientAnalytics } from 'tanstack-analitics/query';
import { AnalyticsProvider } from 'tanstack-analitics/react';
import { connectRouterAnalytics } from 'tanstack-analitics/router';
import { appAnalytics } from './integrations/analytics';
import { routeTree } from './routeTree.gen';

export function getRouter() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
      },
    },
  });

  const analyticsScope = appAnalytics.createScope({
    queryClient,
  });

  bindQueryClientAnalytics(queryClient, analyticsScope);

  const router = createRouter({
    routeTree,
    context: {
      queryClient,
      analyticsScope,
    },
    defaultPreload: 'intent',
    Wrap: ({ children }: { children: ReactNode }) => (
      <AnalyticsProvider scope={analyticsScope}>{children}</AnalyticsProvider>
    ),
  });

  setupRouterSsrQueryIntegration({
    router,
    queryClient,
  });

  if (!router.isServer) {
    connectRouterAnalytics(router, analyticsScope);
  }

  return router;
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}

import {
  HeadContent,
  Link,
  Outlet,
  Scripts,
  createRootRouteWithContext,
} from '@tanstack/react-router';
import type { QueryClient } from '@tanstack/react-query';
import type { AnalyticsScope } from 'tanstack-analitics';
import { AnalyticsInspectorPanel } from '@/components/AnalyticsInspectorPanel';
import type { AppAnalyticsContext } from '@/integrations/analytics';

export interface RouterContext {
  readonly queryClient: QueryClient;
  readonly analyticsScope: AnalyticsScope<AppAnalyticsContext>;
}

export const Route = createRootRouteWithContext<RouterContext>()({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      {
        title:
          'tanstack-analitics — Fact-driven analytics on TanStack Start + Query + Router',
      },
    ],
  }),
  component: RootLayout,
});

function RootLayout() {
  return (
    <html lang="ru">
      <head>
        <HeadContent />
      </head>
      <body
        style={{
          margin: 0,
          fontFamily:
            '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
          background: '#f8fafc',
          color: '#0f172a',
        }}
      >
        <header
          style={{
            background: '#ffffff',
            borderBottom: '1px solid #e2e8f0',
            padding: '14px 24px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
            <Link
              to="/"
              style={{
                textDecoration: 'none',
                color: '#0f172a',
                fontWeight: 800,
                fontSize: 18,
              }}
            >
              tanstack-analitics
            </Link>
            <nav style={{ display: 'flex', gap: 14, fontSize: 14 }}>
              <Link to="/" style={{ color: '#2563eb', textDecoration: 'none' }}>
                Каталог событий
              </Link>
            </nav>
          </div>
          <span style={{ fontSize: 12, color: '#64748b' }}>
            TanStack Start · Router · Query · Store (Zero Effector)
          </span>
        </header>

        <div
          style={{
            maxWidth: 1280,
            margin: '0 auto',
            padding: 24,
            display: 'grid',
            gridTemplateColumns: 'minmax(0, 1fr) 420px',
            gap: 24,
            alignItems: 'start',
          }}
        >
          <main>
            <Outlet />
          </main>
          <AnalyticsInspectorPanel />
        </div>
        <Scripts />
      </body>
    </html>
  );
}

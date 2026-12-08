import { defineConfig } from 'tsup';

export default defineConfig({
  entry: [
    'src/index.ts',
    'src/query.ts',
    'src/router.ts',
    'src/react.tsx',
    'src/adapters/amplitude.ts',
    'src/adapters/google.ts',
    'src/adapters/google-analytics.ts',
    'src/adapters/yandex.ts',
    'src/adapters/posthog.ts',
    'src/adapters/mixpanel.ts',
    'src/adapters/webhook.ts',
    'src/adapters/console.ts',
  ],
  format: ['esm'],
  dts: true,
  clean: true,
  sourcemap: true,
  treeshake: true,
  external: [
    'react',
    '@tanstack/store',
    '@tanstack/react-store',
    '@tanstack/query-core',
    '@tanstack/react-query',
    '@tanstack/router-core',
    '@tanstack/react-router',
    '@amplitude/analytics-browser',
  ],
});

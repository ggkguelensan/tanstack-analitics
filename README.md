# tanstack-analitics

Продуктовая аналитика на доменных фактах с декларативной идентичностью событий (`key` / `value`) и методными spread-адаптерами (`...amplitude.track({ ... })`, `...google.track({ ... })`), построенная **исключительно на примитивах экосистемы TanStack**:

- **`@tanstack/store`** — реактивный `ctx.app` (`launchId`, `visitId`, `pathname`, локаль) и изолированные клиентские сторы (`defineScopedStore` / `fromStore`).
- **`@tanstack/query-core`** — детерминированный `hashKey` для подавления дубликатов событий, синхронное чтение серверного кэша в `ctx.domain` (`fromQueryData`) и публикация фактов из `.mo.ts` (`emitQueryFact`).
- **`@tanstack/router-core` / `@tanstack/react-router`** — автоматический расчёт `visitId` на `router.subscribe('onLoad')` при смене `pathname` до рендера экрана (`connectRouterAnalytics`).
- **TanStack Start (SSR-safe)** — изоляция `AnalyticsScope` на запрос в `getRouter()` рядом с `QueryClient`, автоматическое отключение отправки на сервере и code-splitting аналитики вместе с чанками владельцев фактов (`connectAnalytics`).

Никаких зависимостей от Effector или сторонних state-менеджеров.

---

## Быстрый обзор API

### 1. Конфигурация адаптеров и приложения

Из коробки доступны изолированные (tree-shakable) адаптеры:
- `tanstack-analitics/adapters/amplitude` (`.track`, `.identify`, `.group`, `.revenue`)
- `tanstack-analitics/adapters/google` (`.track`, `.ecommerce`, `.setUser`)
- `tanstack-analitics/adapters/yandex` (`.track` / `.reachGoal`, `.hit`, `.userParams`, `.ecommerce`)
- `tanstack-analitics/adapters/posthog` (`.track`, `.identify`, `.group`, `.reset`)
- `tanstack-analitics/adapters/mixpanel` (`.track`, `.identify`, `.reset`)
- `tanstack-analitics/adapters/webhook` (`.track` через `fetch` `keepalive` / `sendBeacon`)
- `tanstack-analitics/adapters/console` (`.track` для локальной отладки и e2e)
- `createAdapter({ id, methods, send })` — конструктор собственных адаптеров.

```ts
import { createAnalytics, type BaseAnalyticsAppContext } from 'tanstack-analitics';
import { createAmplitudeAdapter } from 'tanstack-analitics/adapters/amplitude';
import { createGoogleAdapter } from 'tanstack-analitics/adapters/google';

export interface AppContext extends BaseAnalyticsAppContext {
  readonly locale: 'ru' | 'kk' | 'en';
}

export const amplitude = createAmplitudeAdapter<{
  listing_viewed: { listing_id: string; sector_id: number | null; locale: string };
}>({
  apiKey: import.meta.env.VITE_AMPLITUDE_KEY, // лениво загрузит @amplitude/analytics-browser при первом событии
});

export const google = createGoogleAdapter<{
  listing_viewed: { value: number; currency: string };
}>({
  measurementId: 'G-XXXXXXX',
});

export const appAnalytics = createAnalytics<AppContext>({
  adapters: [amplitude, google],
  app: { locale: 'ru' },
});
```

### 2. Чистая фабрика события со spread-методами `.track()` и `key`

```ts
// features/listing/analytics/listing-viewed.analytics-event.ts
export const createListingViewed = ({ payload, domain, app }: ListingViewedContext) => ({
  // «Один раз за визит на лот и сектор» (проверяется через hashKey из @tanstack/query-core)
  key: ['listing_viewed', app.visitId, payload.listingId, domain.sectorId],
  ...amplitude.track({
    eventName: 'listing_viewed',
    params: {
      listing_id: payload.listingId,
      sector_id: domain.sectorId,
      locale: app.locale,
    },
  }),
  ...google.track({
    eventName: 'listing_viewed',
    params: { value: payload.price, currency: 'KZT' },
  }),
});
```

Три режима идентичности в фабрике:
- **Без `key`** — отправляется на каждый факт (клики по CTA, отправка формы).
- **`key: [...]`** — режим «один раз» в рамках `app.visitId` / `app.launchId` и сущностей (защищает от дублей в React `StrictMode`, `Suspense`, ремаунтах).
- **`key: [...], value: payload.sort`** — режим «только изменения» (`A → A → B → A` отправит `A`, `B`, `A`).

### 3. Связь с фактом владельца и активация в чанке владельца

```ts
// features/listing/listing.model.ts
import { connectAnalytics, createFact, defineScopedStore } from 'tanstack-analitics';
import { listingAnalytics } from './analytics/listing.analytics-connection';

export const sectorStore = defineScopedStore('sector', () => ({ sectorId: null as number | null }));

export const listingFacts = {
  listingViewed: createFact<{ listingId: string; price: number }>('listing/viewed'),
};

// Последняя инструкция модуля владельца — аналитика грузится только с этим чанком!
connectAnalytics({ connection: listingAnalytics, facts: listingFacts });
```

### 4. Подключение в TanStack Start (`getRouter()`)

```tsx
export function getRouter() {
  const queryClient = new QueryClient();
  const analyticsScope = appAnalytics.createScope({ queryClient });
  bindQueryClientAnalytics(queryClient, analyticsScope);

  const router = createRouter({
    routeTree,
    context: { queryClient, analyticsScope },
    Wrap: ({ children }) => (
      <AnalyticsProvider scope={analyticsScope}>{children}</AnalyticsProvider>
    ),
  });

  setupRouterSsrQueryIntegration({ router, queryClient });
  if (!router.isServer) {
    connectRouterAnalytics(router, analyticsScope);
  }
  return router;
}
```

---

## Структура репозитория

- [`packages/tanstack-analitics`](packages/tanstack-analitics) — основная библиотека (`tanstack-analitics`, `./query`, `./router`, `./react`, `./adapters/*`).
- [`examples/start-app`](examples/start-app) — полноценное приложение на **TanStack Start + TanStack Router + TanStack Query** (со слоями `.qk.ts` / `.qo.ts` / `.mo.ts`) и встроенной панелью **Live Analytics Inspector**.
- [`docs/`](docs/analytics.md) — архитектурная спецификация модели аналитики на фактах.

## Команды

```bash
pnpm install
pnpm test        # Unit-тесты библиотеки (Vitest)
pnpm typecheck   # Проверка типов библиотеки и Start-приложения
pnpm build       # Сборка пакета tanstack-analitics и SSR/client бандлов TanStack Start
pnpm dev         # Запуск демо-приложения TanStack Start на http://localhost:3000
```

# tanstack-analitics

Продуктовая аналитика на доменных фактах с декларативной идентичностью событий (`key` / `value`) и методными spread-адаптерами (`...amplitude.track({ ... })`, `...google.track({ ... })`), построенная **исключительно на примитивах экосистемы TanStack**:

- **`@tanstack/store`** — реактивный `ctx.app` (`launchId`, `visitId`, `pathname`, локаль) и изолированные клиентские сторы (`defineScopedStore` / `fromStore`).
- **`@tanstack/query-core`** — детерминированный `hashKey` для подавления дубликатов событий, синхронное чтение серверного кэша в `ctx.domain` (`fromQueryData`) и публикация фактов из `.mo.ts` (`emitQueryFact`).
- **`@tanstack/router-core` / `@tanstack/react-router`** — автоматический расчёт `visitId` на `router.subscribe('onLoad')` при смене `pathname` до рендера экрана (`connectRouterAnalytics`).
- **TanStack Start (SSR-safe)** — изоляция `AnalyticsScope` на запрос в `getRouter()` рядом с `QueryClient`, автоматическое отключение отправки на сервере и code-splitting аналитики вместе с чанками владельцев фактов (`connectAnalytics`).

Никаких зависимостей от Effector или сторонних state-менеджеров.

---

## Встроенные адаптеры

Каждый адаптер — отдельный tree-shakable подмодуль весом **~0.4–1.2 KB gzip** без жёстких runtime-зависимостей от вендорских SDK:

- `tanstack-analitics/adapters/amplitude` — `.track()`, `.identify()`, `.group()`, `.revenue()`
- `tanstack-analitics/adapters/google` — `.track()`, `.ecommerce()` (с автосбросом `{ ecommerce: null }`), `.setUser()`
- `tanstack-analitics/adapters/yandex` — `.track()` / `.reachGoal()`, `.hit()`, `.userParams()`, `.ecommerce()`
- `tanstack-analitics/adapters/posthog` — `.track()`, `.identify()`, `.group()`, `.reset()`
- `tanstack-analitics/adapters/mixpanel` — `.track()`, `.identify()`, `.reset()`
- `tanstack-analitics/adapters/webhook` — `.track()` через `fetch(..., { keepalive: true })` или `navigator.sendBeacon`
- `tanstack-analitics/adapters/console` — `.track()` для локальной отладки и e2e
- `createAdapter({ id, methods, send })` — конструктор собственных адаптеров.

---

## Сквозной пример: Зоопарк и кормление животных (`@tanstack/store` + 2 разных SDK)

Разберём, как две независимые доменные модели на `@tanstack/store` и два аналитических SDK с **разными схемами** соединяются без единого следа аналитики внутри бизнес-логики:

1. **Контекстная модель (`zooZoneModel`)** хранит активный вольер и климат, где сейчас гуляет посетитель (`savanna`, `arctic`, `tropics`).
2. **Модель-владелец факта (`feedingModel`)** отвечает за покупку лакомства и кормление животного. Когда посетитель кормит капибару или пингвина, модель публикует факт `animalFed`. Про вольер и аналитику она ничего не знает.
3. **Одно аналитическое событие для двух SDK с отличающимися схемами**:
   - **Amplitude** ожидает продуктовое событие `animal_fed` с плоскими `snake_case` полями (`animal_id`, `species`, `food_type`, `biome`, `portions_left`, `locale`).
   - **Google Analytics 4** ожидает стандартное событие `spend_virtual_currency` со своей схемой (`virtual_currency_name`, `value`, `item_name`, `item_category`).

### 1. Конфигурация двух адаптеров с разными схемами (`integrations/analytics.ts`)

```ts
import { createAnalytics, type BaseAnalyticsAppContext } from 'tanstack-analitics';
import { createAmplitudeAdapter } from 'tanstack-analitics/adapters/amplitude';
import { createGoogleAdapter } from 'tanstack-analitics/adapters/google';

export interface ZooAppContext extends BaseAnalyticsAppContext {
  readonly locale: 'ru' | 'en';
}

// Схема Amplitude: плоская продуктовая аналитика зоопарка
type AmplitudeEvents = {
  animal_fed: {
    animal_id: string;
    species: 'capybara' | 'penguin' | 'giraffe';
    food_type: string;
    biome: 'savanna' | 'arctic' | 'tropics' | null;
    is_indoor: boolean;
    portions_left: number;
    locale: string;
  };
};

// Схема Google Analytics 4: стандартный контракт GA4 со своими именами полей
type GoogleEvents = {
  spend_virtual_currency: {
    virtual_currency_name: 'zoo_tokens';
    value: number;
    item_name: string;
    item_category: string;
  };
};

export const amplitude = createAmplitudeAdapter<AmplitudeEvents>({
  apiKey: import.meta.env.VITE_AMPLITUDE_KEY,
});

export const google = createGoogleAdapter<GoogleEvents>({
  measurementId: 'G-ZOO12345',
});

export const zooAnalytics = createAnalytics<ZooAppContext>({
  adapters: [amplitude, google],
  app: { locale: 'ru' },
});
```

### 2. Соседняя доменная модель с состоянием для контекста (`features/zoo-zone/zoo-zone.model.ts`)

Обычная модель на `@tanstack/store` (`defineScopedStore` создаёт изолированный `Store` на каждый `AnalyticsScope` для SSR и тестов):

```ts
import { defineScopedStore, type AnalyticsScope } from 'tanstack-analitics';

export type ZooBiome = 'savanna' | 'arctic' | 'tropics';

export interface ZooZoneState {
  readonly activeBiome: ZooBiome | null;
  readonly isIndoorPavilion: boolean;
}

export const zooZoneStore = defineScopedStore<ZooZoneState>('zooZone', () => ({
  activeBiome: null,
  isIndoorPavilion: false,
}));

export function enterZooZone(
  scope: AnalyticsScope<any>,
  biome: ZooBiome,
  isIndoorPavilion: boolean,
) {
  scope.getStore(zooZoneStore).setState(() => ({
    activeBiome: biome,
    isIndoorPavilion,
  }));
}
```

### 3. Модель-владелец факта (`features/feeding/feeding.model.ts`)

Модель кормления не импортирует ни `zooZoneStore`, ни `amplitude`, ни `google`. Она меняет свой `@tanstack/store`, публикует факт `animalFed` с тем, что знает сама, и последней строкой активирует подключение:

```ts
import {
  connectAnalytics,
  createFact,
  defineScopedStore,
  type AnalyticsScope,
} from 'tanstack-analitics';
import { feedingAnalytics } from './analytics/feeding.analytics-connection';

export type AnimalSpecies = 'capybara' | 'penguin' | 'giraffe';

export const feedingBagStore = defineScopedStore<{ readonly portionsLeft: number }>(
  'feedingBag',
  () => ({ portionsLeft: 5 }),
);

export const feedingFacts = {
  animalFed: createFact<{
    readonly animalId: string;
    readonly species: AnimalSpecies;
    readonly foodType: string;
    readonly tokenCost: number;
    readonly portionsLeft: number;
  }>('feeding/animalFed'),
};

export function feedAnimal(
  scope: AnalyticsScope<any>,
  params: {
    readonly animalId: string;
    readonly species: AnimalSpecies;
    readonly foodType: string;
    readonly tokenCost: number;
  },
) {
  const bag = scope.getStore(feedingBagStore);
  if (bag.state.portionsLeft <= 0) return;

  const portionsLeft = bag.state.portionsLeft - 1;
  bag.setState(() => ({ portionsLeft }));

  // Чистый факт предметной области: только то, что знает владелец сценария
  scope.emit(feedingFacts.animalFed, {
    ...params,
    portionsLeft,
  });
}

// Единственная точка связи с аналитикой (аналитика уедет в тот же lazy-чанк, что и feeding.model.ts)
connectAnalytics({ connection: feedingAnalytics, facts: feedingFacts });
```

### 4. Одно аналитическое событие для двух разных SDK (`features/feeding/analytics/animal-fed.analytics-event.ts`)

TypeScript одновременно проверяет обе схемы: плоскую продуктовую для Amplitude и схему виртуальной валюты для GA4, при этом идентичность события (`key`) задаётся один раз:

```ts
import { amplitude, google, type ZooAppContext } from '@/integrations/analytics';
import type { AnimalSpecies } from '../feeding.model';
import type { ZooBiome } from '@/features/zoo-zone/zoo-zone.model';

export interface AnimalFedContext {
  readonly payload: {
    readonly animalId: string;
    readonly species: AnimalSpecies;
    readonly foodType: string;
    readonly tokenCost: number;
    readonly portionsLeft: number;
  };
  readonly domain: {
    readonly biome: ZooBiome | null;
    readonly isIndoor: boolean;
  };
  readonly app: Pick<ZooAppContext, 'visitId' | 'locale'>;
}

export const createAnimalFedEvent = ({
  payload,
  domain,
  app,
}: AnimalFedContext) => ({
  // «Один раз за визит вольера на конкретное животное» (например, первое кормление капибары Марфы за визит)
  // Чтобы отправлять каждое кормление — просто уберите поле `key`!
  key: ['animal_fed', app.visitId, payload.animalId],

  // 1. Amplitude получает богатую продуктовую телеметрию зоопарка
  ...amplitude.track({
    eventName: 'animal_fed',
    params: {
      animal_id: payload.animalId,
      species: payload.species,
      food_type: payload.foodType,
      biome: domain.biome,
      is_indoor: domain.isIndoor,
      portions_left: payload.portionsLeft,
      locale: app.locale,
    },
  }),

  // 2. Google Analytics 4 получает строго типизированный spend_virtual_currency
  ...google.track({
    eventName: 'spend_virtual_currency',
    params: {
      virtual_currency_name: 'zoo_tokens',
      value: payload.tokenCost,
      item_name: `${payload.species}:${payload.foodType}`,
      item_category: domain.biome ?? 'unassigned_zone',
    },
  }),
});
```

### 5. Аналитическая модель и подключение контекстной модели (`features/feeding/analytics/`)

```ts
// features/feeding/analytics/feeding-analytics.model.ts
import {
  fromStore,
  type AnalyticsModelRuntime,
  type Fact,
  type ScopedStore,
} from 'tanstack-analitics';
import type { ZooAppContext } from '@/integrations/analytics';
import type { ZooZoneState } from '@/features/zoo-zone/zoo-zone.model';
import type { AnimalSpecies } from '../feeding.model';
import { createAnimalFedEvent } from './animal-fed.analytics-event';

export interface FeedingAnalyticsFacts {
  readonly animalFed: Fact<{
    readonly animalId: string;
    readonly species: AnimalSpecies;
    readonly foodType: string;
    readonly tokenCost: number;
    readonly portionsLeft: number;
  }>;
}

export const createFeedingAnalyticsModel = (deps: {
  readonly facts: FeedingAnalyticsFacts;
  readonly zooZone: ScopedStore<ZooZoneState>;
  readonly runtime: AnalyticsModelRuntime<ZooAppContext>;
}) => {
  deps.runtime.track({
    fact: deps.facts.animalFed,
    // Синхронно читаем состояние соседней модели вольера в момент факта кормления:
    domain: {
      biome: fromStore(deps.zooZone, (s) => s.activeBiome),
      isIndoor: fromStore(deps.zooZone, (s) => s.isIndoorPavilion),
    },
    create: createAnimalFedEvent,
  });
};
```

```ts
// features/feeding/analytics/feeding.analytics-connection.ts
import { defineAnalyticsConnection } from 'tanstack-analitics';
import type { ZooAppContext } from '@/integrations/analytics';
import { zooZoneStore } from '@/features/zoo-zone/zoo-zone.model';
import {
  createFeedingAnalyticsModel,
  type FeedingAnalyticsFacts,
} from './feeding-analytics.model';

export const feedingAnalytics = defineAnalyticsConnection<
  FeedingAnalyticsFacts,
  ZooAppContext
>({
  name: 'feeding',
  subscribe: (facts, runtime) =>
    createFeedingAnalyticsModel({
      facts,
      zooZone: zooZoneStore, // подключаем контекстную модель вольера для ctx.domain
      runtime,
    }),
});
```

---

## Режимы идентичности события (`key` и `value`)

Проверяются детерминированным `hashKey` из `@tanstack/query-core` внутри ограниченного LRU-реестра `AnalyticsScope`:

1. **Без `key` («каждый факт»)** — отправляется при каждом срабатывании факта (клики по промо-кнопкам, каждое брошенное яблоко).
2. **Только `key: [...]` («один раз»)** — отправляется один раз для комбинации области (`app.visitId` или `app.launchId`) и идентификаторов сущностей (`animalId`, `biome`). Защищает от дублей в React `StrictMode`, `Suspense` и ремаунтах.
3. **`key: [...]` + `value` («только изменения»)** — например, `key: ['diet_filter_changed', app.visitId], value: payload.diet`: переключения `herbivore → herbivore → carnivore → herbivore` отправят ровно 3 события (`herbivore`, `carnivore`, `herbivore`), подавив повторный клик `herbivore → herbivore`.

---

## Подключение в TanStack Start (`getRouter()`)

```tsx
export function getRouter() {
  const queryClient = new QueryClient();
  const analyticsScope = zooAnalytics.createScope({ queryClient });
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
    // Обновляет app.visitId при смене pathname в router.subscribe('onLoad') до рендера экрана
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

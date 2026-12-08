# Аналитические события и декларативные адаптеры

- Одно событие — одна чистая фабрика в файле `<event-name>.analytics-event.ts`.
- Фабрика называется `create<EventName>`, тип её аргумента `ctx` — `<EventName>Context`.
- Фабрика — **100% чистая функция** `ctx` → plain-объект `AnalyticsEvent`, без состояния, сетевых вызовов, загрузки SDK и чтения глобального окружения.
- `<EventName>Context` перечисляет только реально нужные фабрике поля `payload`, `domain` и `app`.
- Фабрика возвращает одно событие приложения на один факт, раскладывая его по нужным сервисам с помощью **методных spread-хелперов адаптеров** (`...amplitude.track(...)`, `...google.track(...)`, `...yandex.track(...)` и т.д.).
- Сервис, чей адаптер не распылён в объекте события, этот факт не получает.
- Разные сервисы одного факта никогда не отправляются раздельными подписками.
- Идентичность и режим подавления повторов (`key`, `value`) задаёт сама фабрика → [идентичность события](event-identity.md).
- У каждой фабрики есть unit-тест, проверяющий возвращаемые части сервисов и `key`.

## Встроенные адаптеры из коробки

| Подмодуль | Фабрика | Декларативные методы в фабрике события |
| --- | --- | --- |
| `tanstack-analitics/adapters/amplitude` | `createAmplitudeAdapter<TEvents>()` | `.track()`, `.identify()`, `.group()`, `.revenue()` |
| `tanstack-analitics/adapters/google` | `createGoogleAdapter<TEvents>()` | `.track()`, `.ecommerce()` (с автосбросом `{ ecommerce: null }`), `.setUser()` |
| `tanstack-analitics/adapters/yandex` | `createYandexAdapter<TGoals>()` | `.track()` / `.reachGoal()`, `.hit()`, `.userParams()`, `.ecommerce()` |
| `tanstack-analitics/adapters/posthog` | `createPostHogAdapter<TEvents>()` | `.track()`, `.identify()`, `.group()`, `.reset()` |
| `tanstack-analitics/adapters/mixpanel` | `createMixpanelAdapter<TEvents>()` | `.track()`, `.identify()`, `.reset()` |
| `tanstack-analitics/adapters/webhook` | `createWebhookAdapter<TEvents>()` | `.track()` (`fetch` с `keepalive: true` или `navigator.sendBeacon`) |
| `tanstack-analitics/adapters/console` | `createConsoleAdapter<TEvents>()` | `.track()` (для локальной разработки и e2e) |
| `tanstack-analitics` | `createAdapter({ id, methods, send })` | Любые собственные методы под внутренний SDK или WebView-мост |

## Пример фабрики со spread-адаптерами

```ts
// features/listing-details/analytics/listing-viewed.analytics-event.ts
import { amplitude, google, type AppAnalyticsContext } from '@/integrations/analytics';

export interface ListingViewedContext {
  readonly payload: { listingId: string; price: number };
  readonly domain: { sectorId: number | null; sellerTier: string | null };
  readonly app: Pick<AppAnalyticsContext, 'visitId' | 'locale'>;
}

export const createListingViewed = ({
  payload,
  domain,
  app,
}: ListingViewedContext) => ({
  key: ['listing_viewed', app.visitId, payload.listingId, domain.sectorId],
  ...amplitude.track({
    eventName: 'listing_viewed',
    params: {
      listing_id: payload.listingId,
      sector_id: domain.sectorId,
      seller_tier: domain.sellerTier,
      locale: app.locale,
    },
  }),
  ...google.track({
    eventName: 'listing_viewed',
    params: {
      item_id: payload.listingId,
      value: payload.price,
      currency: 'KZT',
    },
  }),
});
```

Вызов `amplitude.track({ ... })` не вызывает SDK в момент работы фабрики — он возвращает сериализуемый фрагмент `{ [amplitude.id]: { type: 'track', eventName, params } }` со строгой проверкой схемы событий TypeScript. Реальный SDK вызывается адаптером только в браузере и только после прохождения проверки `hashKey(key)`.

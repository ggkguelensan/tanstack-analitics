# Идентичность события и повторы

## Визит (`visitId`) и запуск (`launchId`) в TanStack Router

- При создании клиентского `AnalyticsScope` генерируется `launchId`, неизменный до перезагрузки страницы.
- `connectRouterAnalytics(router, analyticsScope)` подписывается на `router.subscribe('onLoad')`:
  - `visitId` имеет формат `${launchId}:${navigationCount}`.
  - Счётчик навигаций растёт **при смене `pathname` до рендера экрана** (переход на новый экран, кнопка «Назад»/«Вперёд»).
  - Полная перезагрузка создаёт новый `launchId` → новый `visitId`.
  - React `StrictMode`, `Suspense`, перемонтирование компонентов, фоновый refetch TanStack Query и обновление `search`-параметров на том же `pathname` **`visitId` не меняют**.
- Любые локальные источники визита в UI (`useId`, `useState(randomUUID)`, `location.state.key`) запрещены.

## Ключ события (`key`) и режимы отправки

1. **Без `key` («каждый факт»)**:
   Событие отправляется на каждое срабатывание факта (клики по CTA, отправка формы).
2. **Только `key` («один раз»)**:
   ```ts
   key: ['listing_viewed', app.visitId, payload.listingId, domain.sectorId]
   ```
   Событие отправляется один раз для данной комбинации имени события, области повтора (`app.visitId` или `app.launchId`) и доменных идентификаторов. Повторный факт с тем же `hashKey(key)` подавляется.
3. **`key` + `value` («только изменения»)**:
   ```ts
   key: ['sort_applied', app.visitId],
   value: payload.sort,
   ```
   Отправляется, только если `value` изменилось относительно последнего отправленного значения для этого `key`. Переключения `A → A → B → A` отправят три события (`A`, `B`, `A`), подавив дубликат `A → A`.

## Проверка `hashKey` в `AnalyticsScope`

- Ключ сериализуется через `hashKey` из `@tanstack/query-core` (с сохранением различия между `null` и `undefined` и канонической сортировкой ключей объектов).
- Bounded LRU-реестр хэшей (`maxIdentityKeys`, по умолчанию `1000`) хранится внутри `AnalyticsScope`:
  - Не разрастается бесконечно в долгих SPA-сессиях (старые ключи вытесняются).
  - Не смешивает параллельные SSR-запросы в TanStack Start.

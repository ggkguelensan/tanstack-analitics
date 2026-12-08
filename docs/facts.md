# Факты для аналитики

- Факт объявляется через `createFact<Payload>('owner/factName')` и называется в прошедшем времени по смыслу предметной области (`listingViewed`, `sortApplied`, `checkoutSubmitted`, `checkoutSucceeded`).
- `createFact` создаёт иммутабельный токен без мутабельного состояния запроса, поэтому объявление на уровне модуля полностью безопасно для SSR в TanStack Start.
- Факт объявляет владелец сценария, а не модуль аналитики.
- Payload содержит только то, что владелец знает о произошедшем в этот момент.
- Payload не содержит идентификаторы UI: `useId`, `useState(uuid)`, ключи `history.state`, счётчики монтирования.
- Значения, нужные только аналитике, владелец в payload не добавляет.
- Недостающие значения аналитическая модель синхронно читает в `ctx.domain` (через `fromStore` из `@tanstack/store` и `fromQueryData` из `QueryClient`) и `ctx.app` в момент факта.
- Параметр, неизвестный в момент факта, принадлежит другому факту.

## Источники фактов в стеке TanStack

1. **Клиентская доменная модель (`@tanstack/store` / `defineScopedStore`)**:
   Действие модели обновляет `Store` и вызывает `scope.emit(facts.sortApplied, { sort })`.
2. **Серверные мутации (`.mo.ts` в TanStack Query)**:
   Отправка запроса и ответ сервера — **два разных факта**. В `.mo.ts` используется `QueryClient` из контекста мутации (`{ client }`):
   ```ts
   onMutate: (variables, { client }) => {
     emitQueryFact(client, checkoutFacts.checkoutSubmitted, { listingId: variables.listingId });
   },
   onSuccess: async (result, _vars, _ctx, { client }) => {
     // ...обновление кэша QueryClient...
     emitQueryFact(client, checkoutFacts.checkoutSucceeded, {
       listingId: result.listingId,
       orderId: result.orderId,
     });
   },
   ```
3. **Намерения пользователя и вход на экран в UI (`useFact`)**:
   Клик по промо-баннеру без изменения состояния или сигнал входа на экран публикует факт владельца через `const onPromoClick = useFact(catalogFacts.promoCtaClicked)`. Сам компонент не знает, какие аналитические сервисы подписаны на этот факт.

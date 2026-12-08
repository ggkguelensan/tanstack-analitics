# Тестирование аналитики

- **Фабрика события** тестируется как обычная чистая функция: передали `ctx` → проверили объект события, `key`, `value` и фрагменты адаптеров (`amplitude`, `googleAnalytics`), без инициализации SDK.
- **Аналитическая модель** тестируется через свою фабрику `create<Owner>AnalyticsModel` в изолированном `createAnalyticsScope({ registry: null, initialStores: [...], queryClient })` — прямой эквивалент `fork` в мире TanStack!
- Тест модели подменяет факты, `ScopedStore`, кэш `QueryClient`, `app` и шпион отправки через зависимости и `createModelRuntime(scope, spy)`, **без `vi.mock`**.
- Подавление повторов (`hashKey`, режимы «один раз», «только изменения» `A → B → A`, LRU-вытеснение) тестируется один раз на уровне `AnalyticsScope.report`.
- Файл `*.analytics-connection.ts` отдельно не тестируется: он только связывает модель с production-источниками.

## Пример теста модели без `vi.mock`

```ts
it('отправляет listing_viewed с сектором из ScopedStore и tier из QueryClient на момент факта', () => {
  const listingViewed = createFact<{ listingId: string; price: number }>('test/listingViewed');
  const queryClient = new QueryClient();
  queryClient.setQueryData(listingDetailQO({ listingId: 'L-1' }).queryKey, {
    id: 'L-1',
    sellerTier: 'gold',
  });

  const scope = createAnalyticsScope<AppAnalyticsContext>({
    isServer: false,
    registry: null,
    queryClient,
    app: { launchId: 'L1', visitId: 'L1:0', locale: 'ru' },
    initialStores: [[sectorSelectionStore, { selectedByListing: { 'L-1': 7 } }]],
  });

  const spy = vi.fn();
  const runtime = createModelRuntime(scope, (event) => {
    spy(event);
    return { status: 'sent', deliveredTo: [] };
  });

  createListingDetailsAnalyticsModel({
    facts: { listingViewed },
    sectorStore: sectorSelectionStore,
    runtime,
  });

  scope.emit(listingViewed, { listingId: 'L-1', price: 18000 });

  expect(spy).toHaveBeenCalledWith(
    createListingViewed({
      payload: { listingId: 'L-1', price: 18000 },
      domain: { sectorId: 7, sellerTier: 'gold' },
      app: scope.getApp(),
    }),
  );
});
```

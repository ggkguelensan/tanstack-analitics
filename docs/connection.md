# Подключение и активация аналитики

## Аналитическая модель (`<owner>-analytics.model.ts`)

- Аналитическая модель — фабрика `create<Owner>AnalyticsModel(deps)`.
- Зависимости модели: факты владельца (`facts`), токены/источники для `ctx.domain` и `runtime: AnalyticsModelRuntime<AppContext>`.
- Модель не импортирует глобальные синглтоны клиентов аналитики.
- Модель декларативно связывает факт, синхронные чтения `domain` (`fromStore`, `fromQueryData`) и чистую фабрику события через `deps.runtime.track({ fact, domain, create })`.
- Модель не фильтрует повторы: это делает `AnalyticsScope.report` по `key` / `value`.

## Подключение (`<owner>.analytics-connection.ts`)

- Подключение объявляется через `defineAnalyticsConnection` в `<owner>.analytics-connection.ts`.
- Подключение передаёт production-источники доменных сторов / `QO` в `create<Owner>AnalyticsModel`.
- `ctx.app` и `QueryClient` предоставляются самим `AnalyticsScope` приложения.
- Импорт файла подключения ничего не запускает и не подписывает.

## Активация

- Модуль владельца фактов (`<owner>.model.ts` или `<owner>.mo.ts`) вызывает `connectAnalytics({ connection, facts })` **последней инструкцией**.
- Модуль владельца импортирует только `connection`, а не аналитическую модель или SDK.
- Аналитику не подключают `index.ts`, side-effect импорты, точка входа `router.tsx` или компоненты маршрутов.
- Благодаря активации в модуле владельца аналитика автоматически разделяется по lazy-чанкам TanStack Router: пока чанк владельца не загружен, его аналитические фабрики не попадают в initial bundle; как только чанк подгружается при навигации, активный клиентский `AnalyticsScope` мгновенно подхватывает подключение.

## Размещение файлов

```text
<owner>/
├── <owner>.model.ts                        # или <owner>.mo.ts; последняя строка — connectAnalytics
└── analytics/
    ├── <owner>.analytics-connection.ts     # defineAnalyticsConnection
    ├── <owner>-analytics.model.ts          # create<Owner>AnalyticsModel(deps)
    ├── <owner>-analytics.model.test.ts
    ├── <event>.analytics-event.ts          # create<Event>(ctx) со spread-адаптерами
    └── <event>.analytics-event.test.ts
```

import type { QueryKey } from '@tanstack/query-core';
import type {
  AnalyticsScope,
  BaseAnalyticsAppContext,
  DomainReader,
  Fact,
  QueryClientLike,
} from './types';

/**
 * Minimal structural shape of TanStack Query `queryOptions(...)` / `infiniteQueryOptions(...)`.
 * Preserves inference from `@tanstack/query-core`'s `DataTag` when passed to `QueryClient.getQueryData`.
 */
export interface QueryOptionsLike<
  TQueryKey extends QueryKey = QueryKey,
  TData = unknown,
> {
  readonly queryKey: TQueryKey;
  readonly __dataTagHint?: TData;
}

type InferQueryOptionsData<TOptions> = TOptions extends {
  queryFn?: (...args: any[]) => Promise<infer TData> | infer TData;
}
  ? TData
  : TOptions extends QueryOptionsLike<any, infer TData>
    ? TData
    : unknown;

const scopeByQueryClient = new WeakMap<
  QueryClientLike,
  AnalyticsScope<any>
>();

/**
 * Links an `AnalyticsScope` to a `QueryClient` (called once per request / client in `getRouter()`).
 * Enables `.mo.ts` mutation callbacks (`onMutate`, `onSuccess`, `onError`) to publish domain facts
 * through `emitQueryFact(context.client, fact, payload)` without importing UI or analytics singletons!
 */
export function bindQueryClientAnalytics<
  TApp extends BaseAnalyticsAppContext = BaseAnalyticsAppContext,
>(queryClient: QueryClientLike, scope: AnalyticsScope<TApp>): void {
  scope.setQueryClient(queryClient);
  scopeByQueryClient.set(queryClient, scope);
}

/**
 * Retrieves the `AnalyticsScope` bound to a `QueryClient`, if any.
 */
export function getQueryClientAnalyticsScope<
  TApp extends BaseAnalyticsAppContext = BaseAnalyticsAppContext,
>(queryClient: QueryClientLike): AnalyticsScope<TApp> | undefined {
  return scopeByQueryClient.get(queryClient) as
    | AnalyticsScope<TApp>
    | undefined;
}

/**
 * Publishes a domain fact using the `QueryClient` available in TanStack Query's
 * `MutationFunctionContext` (`{ client }`) or `QueryFunctionContext` (`{ client }`).
 *
 * Keeps `.mo.ts` completely ignorant of analytics services, adapters, or event factories:
 * - Form/request submission and server response remain two distinct domain facts.
 * - If no `AnalyticsScope` is bound (or on SSR), safely no-ops.
 */
export function emitQueryFact<TPayload>(
  queryClient: QueryClientLike,
  ...args: undefined extends TPayload
    ? [fact: Fact<TPayload>, payload?: TPayload]
    : [fact: Fact<TPayload>, payload: TPayload]
): void {
  const scope = scopeByQueryClient.get(queryClient);
  if (!scope || scope.isServer) {
    return;
  }
  const [fact, payload] = args;
  (scope.emit as (f: Fact<TPayload>, p: TPayload) => void)(
    fact,
    payload as TPayload,
  );
}

/**
 * Synchronously reads cached server state from `QueryClient` into `ctx.domain`
 * at the exact moment a fact occurs — accepting a `queryOptions(...)` object or a factory `(payload) => queryOptions(...)`.
 *
 * Respects `tanstack-query-kit` boundaries: consumers pass `QO` directly without manually importing `.qk.ts`!
 */
export function fromQueryData<
  TOptions extends { readonly queryKey: QueryKey },
  TSelected = InferQueryOptionsData<TOptions> | undefined,
  TPayload = any,
>(
  optionsOrFactory: TOptions | ((payload: TPayload) => TOptions),
  select?: (
    data: InferQueryOptionsData<TOptions> | undefined,
    payload: TPayload,
  ) => TSelected,
): DomainReader<TSelected, any, any> {
  return ({ queryClient, payload }) => {
    const resolvedOptions =
      typeof optionsOrFactory === 'function'
        ? (optionsOrFactory as (p: TPayload) => TOptions)(payload)
        : optionsOrFactory;

    const rawData = queryClient?.getQueryData(
      resolvedOptions.queryKey,
    ) as InferQueryOptionsData<TOptions> | undefined;

    return select
      ? select(rawData, payload)
      : (rawData as unknown as TSelected);
  };
}

import type { QueryKey } from '@tanstack/query-core';
import type { ReadonlyStore, Store } from '@tanstack/store';

/**
 * Structural subset of TanStack Query's `QueryClient` (`@tanstack/query-core`).
 * Using a structural interface instead of the nominal `QueryClient` class (which has `#private` fields)
 * ensures seamless interoperability across any 5.x minor version of `@tanstack/query-core` / `@tanstack/react-query`!
 */
export interface QueryClientLike {
  getQueryData<TQueryFnData = unknown>(
    queryKey: QueryKey,
  ): TQueryFnData | undefined;
}

/**
 * Identity key that determines whether an analytics event is a duplicate.
 * Serialized deterministically with `hashKey` from `@tanstack/query-core`.
 */
export type AnalyticsEventKey = readonly unknown[];

/**
 * Base application context managed by `AnalyticsScope` via `@tanstack/store`.
 * Applications can extend this with custom fields (`locale`, `userId`, `market`, etc.).
 */
export interface BaseAnalyticsAppContext {
  readonly launchId: string;
  readonly visitId: string;
  readonly pathname: string;
  readonly navigationCount: number;
}

/**
 * Context passed into every pure analytics event factory: `{ payload, domain, app }`.
 */
export interface AnalyticsEventContext<
  TPayload = unknown,
  TDomain = Record<string, never>,
  TApp = BaseAnalyticsAppContext,
> {
  readonly payload: TPayload;
  readonly domain: TDomain;
  readonly app: TApp;
}

/**
 * Fragment produced by a declarative adapter helper such as `...amplitude({ ... })`.
 * Plain data object keyed by `[adapter.id]` — completely pure and serializable for unit tests.
 */
export type AnalyticsServiceFragment<
  TId extends string = string,
  TMessage = unknown,
> = {
  readonly [K in TId]: TMessage;
};

/**
 * Event object returned by an analytics event factory `create<EventName>(ctx)`.
 * Combines optional identity fields (`key`, `value`) with one or more spread adapter fragments.
 */
export type AnalyticsEvent = {
  readonly key?: AnalyticsEventKey;
  readonly value?: unknown;
  readonly [adapterId: string]: unknown;
};

/**
 * Pure event factory contract: `ctx -> AnalyticsEvent`.
 */
export type AnalyticsEventFactory<
  TCtx extends AnalyticsEventContext<any, any, any>,
  TEvent extends AnalyticsEvent = AnalyticsEvent,
> = (ctx: TCtx) => TEvent;

/**
 * Runtime delivery adapter for an analytics vendor/service (Amplitude, GA4, Yandex, PostHog, Mixpanel, Webhook).
 * All SDK initialization, lazy loading, and network side effects live inside `send`.
 */
export interface AnalyticsAdapterRuntime<
  TId extends string = string,
  TMessage = unknown,
> {
  readonly id: TId;
  readonly send: (message: TMessage) => void | Promise<void>;
  readonly flush?: () => Promise<void>;
}

/**
 * Declarative adapter object with at least a `.track(...)` method paired with its runtime delivery definition.
 */
export type AnalyticsAdapter<
  TId extends string = string,
  TTrackInput = unknown,
  TMessage = TTrackInput,
> = AnalyticsAdapterRuntime<TId, TMessage> & {
  readonly track: (
    input: TTrackInput,
  ) => AnalyticsServiceFragment<TId, TMessage>;
};

/**
 * Immutable token representing a domain fact owned by a scenario/model.
 * Carries zero request-mutable state so module-level declarations remain 100% SSR-safe.
 */
export interface Fact<TPayload = void> {
  readonly name: string;
  readonly __payloadType?: TPayload;
}

/**
 * Extracts payload type from a `Fact<TPayload>`.
 */
export type FactPayload<TFact> = TFact extends Fact<infer TPayload>
  ? TPayload
  : never;

/**
 * Scoped domain store token backed by `@tanstack/store`.
 * Each `AnalyticsScope` gets its own isolated `Store<TState>` instance (analogous to `fork`).
 */
export interface ScopedStore<TState> {
  readonly name: string;
  readonly createInitialState: () => TState;
}

export interface DomainReaderEnv<
  TPayload = any,
  TApp extends object = any,
> {
  readonly scope: AnalyticsScope<TApp>;
  readonly queryClient: QueryClientLike | undefined;
  readonly payload: TPayload;
}

/**
 * Synchronous reader for `ctx.domain` fields at the exact moment a fact occurs.
 */
export type DomainReader<
  TValue,
  TPayload = any,
  TApp extends object = any,
> = ((env: DomainReaderEnv<TPayload, TApp>) => TValue) & {
  readonly __domainValueType?: TValue;
};

export type DomainReaderSource<TValue = any> =
  | DomainReader<TValue, any, any>
  | Store<TValue, any>
  | ReadonlyStore<TValue>
  | ScopedStore<TValue>;

export type InferDomainReaderValue<TReader> = TReader extends {
  readonly __domainValueType?: infer TVal;
}
  ? TReader extends (...args: any[]) => infer TRet
    ? TRet
    : TVal
  : TReader extends ScopedStore<infer TState>
    ? TState
    : TReader extends Store<infer TState, any>
      ? TState
      : TReader extends ReadonlyStore<infer TState>
        ? TState
        : TReader extends (...args: any[]) => infer TRet
          ? TRet
          : never;

/**
 * Infer resolved `ctx.domain` type from a map of domain readers / stores.
 */
export type InferDomainFromReaders<
  TReaders extends Record<string, DomainReaderSource<any>>,
> = {
  readonly [K in keyof TReaders]: InferDomainReaderValue<TReaders[K]>;
};

/**
 * Map of `ctx.domain` readers resolved synchronously when a fact fires.
 */
export type DomainReadersMap<
  TDomain extends Record<string, unknown>,
  TPayload = any,
  TApp extends object = any,
> = {
  readonly [K in keyof TDomain]:
    | DomainReader<TDomain[K], TPayload, TApp>
    | Store<TDomain[K], any>
    | ReadonlyStore<TDomain[K]>
    | ScopedStore<TDomain[K]>;
};

/**
 * Outcome of `scope.report(event)` for diagnostics and testing.
 */
export type AnalyticsReportStatus =
  | 'sent'
  | 'deduped_once'
  | 'deduped_unchanged'
  | 'skipped_server'
  | 'no_matching_adapters';

export interface AnalyticsReportResult {
  readonly status: AnalyticsReportStatus;
  readonly keyHash?: string;
  readonly deliveredTo: readonly string[];
}

/**
 * Diagnostic error emitted when an adapter's `send` throws or rejects.
 * Adapter failures never bubble into business actions or React renders.
 */
export interface AnalyticsAdapterError {
  readonly adapterId: string;
  readonly error: unknown;
  readonly message: unknown;
  readonly event: AnalyticsEvent;
}

/**
 * Per-request / per-client isolated analytics container (analogous to `QueryClient`).
 * Holds `@tanstack/store` app context, bounded `hashKey` dedupe registry, and fact subscriptions.
 */
export interface AnalyticsScope<
  TApp extends object = BaseAnalyticsAppContext,
> {
  readonly isServer: boolean;
  readonly appStore: Store<TApp>;
  readonly queryClient: QueryClientLike | undefined;
  /** Read current `ctx.app` snapshot synchronously. */
  getApp(): TApp;
  /** Update `ctx.app` fields (e.g. `locale`, `userId`, `visitId`). */
  setApp(updater: Partial<TApp> | ((prev: TApp) => TApp)): void;
  /** Read or lazily materialize an isolated `@tanstack/store` instance for a `ScopedStore<T>`. */
  getStore<TState>(scopedStore: ScopedStore<TState>): Store<TState>;
  /** Publish a domain fact in this scope. */
  emit<TPayload>(
    ...args: undefined extends TPayload
      ? [fact: Fact<TPayload>, payload?: TPayload]
      : [fact: Fact<TPayload>, payload: TPayload]
  ): void;
  /** Subscribe to a fact within this scope. Returns an unsubscribe function. */
  onFact<TPayload>(
    fact: Fact<TPayload>,
    listener: (payload: TPayload) => void,
  ): () => void;
  /** Deliver an `AnalyticsEvent` through `hashKey` identity deduplication to matching adapters. */
  report(event: AnalyticsEvent): AnalyticsReportResult;
  /** Attach or replace the `QueryClient` associated with this scope. */
  setQueryClient(queryClient: QueryClientLike | undefined): void;
  /** Dispose active subscriptions in this scope. */
  dispose(): void;
}

import { Store } from '@tanstack/store';
import { EventIdentityRegistry } from './dedupe';
import { resolveDomainSnapshot } from './facts';
import type {
  AnalyticsAdapterError,
  AnalyticsAdapterRuntime,
  AnalyticsEvent,
  AnalyticsEventContext,
  AnalyticsReportResult,
  AnalyticsScope,
  BaseAnalyticsAppContext,
  Fact,
  InferDomainReaderValue,
  QueryClientLike,
  ScopedStore,
} from './types';

/**
 * Runtime binding handle exposed inside `create<Owner>AnalyticsModel(deps)`
 * to declaratively wire domain facts to pure event factories without manual boilerplate.
 */
export interface AnalyticsModelRuntime<
  TApp extends object = BaseAnalyticsAppContext,
> {
  readonly scope: AnalyticsScope<TApp>;
  /**
   * Declaratively connects a domain `Fact<TPayload>` to an event factory.
   * Synchronously captures `ctx = { payload, domain, app }` at the moment of the fact
   * and forwards the returned `AnalyticsEvent` to `scope.report` (no dedupe inside models!).
   */
  track<
    TPayload,
    TReaders extends Record<string, unknown> = Record<never, never>,
  >(config: {
    readonly fact: Fact<TPayload>;
    readonly domain?: TReaders;
    readonly create: (
      ctx: AnalyticsEventContext<
        NoInfer<TPayload>,
        { readonly [K in keyof TReaders]: InferDomainReaderValue<TReaders[K]> },
        NoInfer<TApp>
      >,
    ) => AnalyticsEvent | null | undefined;
  }): () => void;
  /** Report an already constructed `AnalyticsEvent` directly. */
  report(event: AnalyticsEvent): AnalyticsReportResult;
}

/**
 * Declarative analytics connection definition (`<owner>.analytics-connection.ts`).
 * Importing a file with `defineAnalyticsConnection` triggers zero subscriptions or SDK loads.
 */
export interface AnalyticsConnection<
  TFacts,
  TApp extends object = BaseAnalyticsAppContext,
> {
  readonly name: string;
  readonly subscribe: (
    facts: TFacts,
    runtime: AnalyticsModelRuntime<TApp>,
  ) => void | (() => void);
}

/**
 * Declares an analytics connection for a fact owner.
 * Calling `defineAnalyticsConnection` is side-effect free.
 */
export function defineAnalyticsConnection<
  TFacts,
  TApp extends object = BaseAnalyticsAppContext,
>(
  config: AnalyticsConnection<TFacts, TApp>,
): AnalyticsConnection<TFacts, TApp> {
  return config;
}

/**
 * Helper to create a `AnalyticsModelRuntime` around any `AnalyticsScope`
 * (used both by production connections and directly in unit tests of `create<Owner>AnalyticsModel`).
 */
export function createModelRuntime<
  TApp extends object = BaseAnalyticsAppContext,
>(
  scope: AnalyticsScope<TApp>,
  reportOverride?: (event: AnalyticsEvent) => AnalyticsReportResult,
): AnalyticsModelRuntime<TApp> {
  const report = reportOverride ?? ((event) => scope.report(event));

  return {
    scope,
    report,
    track(config: {
      readonly fact: Fact<any>;
      readonly domain?: Record<string, any>;
      readonly create: (
        ctx: AnalyticsEventContext<any, any, TApp>,
      ) => AnalyticsEvent | null | undefined;
    }) {
      const { fact, domain, create } = config;
      return scope.onFact(fact, (payload) => {
        const domainSnapshot = resolveDomainSnapshot(domain, {
          scope,
          queryClient: scope.queryClient,
          payload,
        });
        const appSnapshot = scope.getApp();
        const event = create({
          payload,
          domain: domainSnapshot,
          app: appSnapshot,
        });
        if (event) {
          report(event);
        }
      });
    },
  };
}

interface ActivatedConnectionRecord {
  readonly id: symbol;
  readonly connection: AnalyticsConnection<any, any>;
  readonly facts: unknown;
}

export interface AnalyticsRegistry {
  activate<TFacts, TApp extends object = BaseAnalyticsAppContext>(params: {
    readonly connection: AnalyticsConnection<TFacts, TApp>;
    readonly facts: TFacts;
  }): () => void;
  attachScope(scope: AnalyticsScope<any>): () => void;
}

/**
 * Creates an isolated registry of activated `(connection, facts)` pairs.
 * Supports lazy code-split chunks:
 * - Chunks loaded before `scope` creation are subscribed when `scope` starts (browser only).
 * - Chunks loaded dynamically on navigation immediately attach to active browser scopes.
 */
export function createAnalyticsRegistry(): AnalyticsRegistry {
  const records = new Map<symbol, ActivatedConnectionRecord>();
  const activeScopes = new Map<
    AnalyticsScope<any>,
    Map<symbol, () => void>
  >();

  const mountRecordOnScope = (
    scope: AnalyticsScope<any>,
    record: ActivatedConnectionRecord,
    cleanups: Map<symbol, () => void>,
  ) => {
    if (scope.isServer || cleanups.has(record.id)) {
      return;
    }

    const trackedUnsubs: Array<() => void> = [];
    const baseRuntime = createModelRuntime(scope);
    const trackedRuntime: AnalyticsModelRuntime<any> = {
      ...baseRuntime,
      track(config: any) {
        const unsub = baseRuntime.track(config);
        trackedUnsubs.push(unsub);
        return unsub;
      },
    };

    const customCleanup = record.connection.subscribe(
      record.facts,
      trackedRuntime,
    );

    cleanups.set(record.id, () => {
      for (const unsub of trackedUnsubs) {
        unsub();
      }
      if (typeof customCleanup === 'function') {
        customCleanup();
      }
    });
  };

  return {
    activate({ connection, facts }) {
      const id = Symbol(connection.name);
      const record: ActivatedConnectionRecord = { id, connection, facts };
      records.set(id, record);

      for (const [scope, cleanups] of activeScopes.entries()) {
        mountRecordOnScope(scope, record, cleanups);
      }

      return () => {
        records.delete(id);
        for (const cleanups of activeScopes.values()) {
          const cleanup = cleanups.get(id);
          if (cleanup) {
            cleanup();
            cleanups.delete(id);
          }
        }
      };
    },

    attachScope(scope) {
      if (scope.isServer) {
        return () => {};
      }

      const cleanups = new Map<symbol, () => void>();
      activeScopes.set(scope, cleanups);

      for (const record of records.values()) {
        mountRecordOnScope(scope, record, cleanups);
      }

      return () => {
        for (const cleanup of cleanups.values()) {
          cleanup();
        }
        cleanups.clear();
        activeScopes.delete(scope);
      };
    },
  };
}

/**
 * Default module-chunk registry used by `connectAnalytics` so feature owner modules
 * don't have to import the application's root analytics instance (avoiding circular deps).
 */
export const defaultAnalyticsRegistry: AnalyticsRegistry =
  createAnalyticsRegistry();

/**
 * Activates an analytics connection as the last statement of the fact owner's module:
 *
 * ```ts
 * // <owner>/<owner>.model.ts
 * export const ownerFacts = {
 *   listingViewed: createFact<{ listingId: string; price: number }>('owner/listingViewed'),
 * };
 *
 * connectAnalytics({ connection: ownerAnalytics, facts: ownerFacts });
 * ```
 *
 * Keeps analytics co-split with the owner's chunk without a central `app/analytics.ts` bundle.
 */
export function connectAnalytics<
  TFacts,
  TApp extends object = BaseAnalyticsAppContext,
>(params: {
  readonly connection: AnalyticsConnection<TFacts, TApp>;
  readonly facts: TFacts;
  readonly registry?: AnalyticsRegistry;
}): () => void {
  const targetRegistry = params.registry ?? defaultAnalyticsRegistry;
  return targetRegistry.activate({
    connection: params.connection,
    facts: params.facts,
  });
}

export interface CreateAnalyticsScopeOptions<
  TApp extends object = BaseAnalyticsAppContext,
> {
  /** Registered delivery adapters (`amplitude`, `googleAnalytics`, custom bridges, etc.). */
  readonly adapters?: ReadonlyArray<AnalyticsAdapterRuntime<string, any>>;
  /** Initial custom fields merged with `{ launchId, visitId, pathname, navigationCount }`. */
  readonly app?: Omit<TApp, keyof BaseAnalyticsAppContext> &
    Partial<BaseAnalyticsAppContext>;
  /** Associated TanStack `QueryClient` for synchronous `ctx.domain` reads. */
  readonly queryClient?: QueryClientLike;
  /** Initial values for `ScopedStore`s (handy in unit tests, analogous to `fork({ values })`). */
  readonly initialStores?: ReadonlyArray<readonly [ScopedStore<any>, any]>;
  /** Explicit server flag (defaults to `typeof window === 'undefined'`). */
  readonly isServer?: boolean;
  /** Maximum number of identity key hashes retained in the scope registry (default `1000`). */
  readonly maxIdentityKeys?: number;
  /** Custom launch identifier generator. */
  readonly createLaunchId?: () => string;
  /** Connection registry to bind (defaults to `defaultAnalyticsRegistry`; pass `null` in isolated unit tests). */
  readonly registry?: AnalyticsRegistry | null;
  /** Operational error observer for adapter `send` failures. */
  readonly onAdapterError?: (diagnostic: AnalyticsAdapterError) => void;
  /** Optional observer invoked after every `report()` evaluation (ideal for devtools / e2e). */
  readonly onEventEvaluated?: (
    event: AnalyticsEvent,
    result: AnalyticsReportResult,
  ) => void;
}

function defaultCreateLaunchId(): string {
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.randomUUID === 'function'
  ) {
    return crypto.randomUUID().slice(0, 8);
  }
  return Math.random().toString(36).slice(2, 10);
}

/**
 * Creates an isolated `AnalyticsScope` backed by `@tanstack/store` and `@tanstack/query-core`'s `hashKey`.
 *
 * - In TanStack Start `getRouter()`, create one `AnalyticsScope` alongside `QueryClient` and place both in router `context`.
 * - On the server (`isServer: true`), `report` and connection subscriptions are no-ops: zero cross-request leakage, zero SSR analytics calls.
 * - In unit tests, pass `registry: null` and `initialStores` for complete `fork`-like isolation without `vi.mock`.
 */
export function createAnalyticsScope<
  TApp extends BaseAnalyticsAppContext = BaseAnalyticsAppContext,
>(options: CreateAnalyticsScopeOptions<TApp> = {}): AnalyticsScope<TApp> {
  const isServer =
    options.isServer ?? (typeof window === 'undefined');

  const launchId =
    options.app?.launchId ??
    (isServer
      ? 'ssr'
      : (options.createLaunchId ?? defaultCreateLaunchId)());

  const navigationCount = options.app?.navigationCount ?? 0;
  const pathname =
    options.app?.pathname ??
    (!isServer && typeof window !== 'undefined'
      ? window.location.pathname
      : '/');
  const visitId = options.app?.visitId ?? `${launchId}:${navigationCount}`;

  const initialApp = {
    ...(options.app as object | undefined),
    launchId,
    visitId,
    pathname,
    navigationCount,
  } as TApp;

  const appStore = new Store<TApp>(initialApp);
  const identityRegistry = new EventIdentityRegistry(
    options.maxIdentityKeys ?? 1000,
  );

  const adaptersMap = new Map<string, AnalyticsAdapterRuntime<string, any>>();
  for (const adapter of options.adapters ?? []) {
    adaptersMap.set(adapter.id, adapter);
  }

  const scopedStores = new Map<ScopedStore<any>, Store<any>>();
  for (const [token, value] of options.initialStores ?? []) {
    scopedStores.set(token, new Store(value));
  }

  const factListeners = new Map<Fact<any>, Set<(payload: any) => void>>();
  let currentQueryClient = options.queryClient;
  let detachRegistry: (() => void) | undefined;

  const reportError = (diagnostic: AnalyticsAdapterError) => {
    options.onAdapterError?.(diagnostic);
  };

  const scope: AnalyticsScope<TApp> = {
    isServer,
    appStore,

    get queryClient() {
      return currentQueryClient;
    },

    setQueryClient(nextClient) {
      currentQueryClient = nextClient;
    },

    getApp() {
      return appStore.state;
    },

    setApp(updater) {
      appStore.setState((prev) =>
        typeof updater === 'function'
          ? (updater as (prev: TApp) => TApp)(prev)
          : ({ ...prev, ...updater } as TApp),
      );
    },

    getStore<TState>(token: ScopedStore<TState>): Store<TState> {
      let instance = scopedStores.get(token);
      if (!instance) {
        instance = new Store<TState>(token.createInitialState());
        scopedStores.set(token, instance);
      }
      return instance;
    },

    emit(fact: Fact<any>, payload?: any) {
      if (isServer) {
        return;
      }
      const listeners = factListeners.get(fact);
      if (!listeners || listeners.size === 0) {
        return;
      }
      for (const listener of Array.from(listeners)) {
        listener(payload);
      }
    },

    onFact(fact, listener) {
      let listeners = factListeners.get(fact);
      if (!listeners) {
        listeners = new Set();
        factListeners.set(fact, listeners);
      }
      listeners.add(listener);

      return () => {
        const current = factListeners.get(fact);
        if (!current) return;
        current.delete(listener);
        if (current.size === 0) {
          factListeners.delete(fact);
        }
      };
    },

    report(event: AnalyticsEvent): AnalyticsReportResult {
      if (isServer) {
        const result: AnalyticsReportResult = {
          status: 'skipped_server',
          deliveredTo: [],
        };
        options.onEventEvaluated?.(event, result);
        return result;
      }

      // Determine matching adapters BEFORE recording key identity so events with no
      // matching adapters or typos don't silently burn an identity key.
      const matchedAdapters: Array<{
        adapter: AnalyticsAdapterRuntime<string, any>;
        message: unknown;
      }> = [];

      for (const [adapterId, adapter] of adaptersMap.entries()) {
        if (
          Object.prototype.hasOwnProperty.call(event, adapterId) &&
          event[adapterId] !== undefined
        ) {
          matchedAdapters.push({
            adapter,
            message: event[adapterId],
          });
        }
      }

      const check = identityRegistry.checkAndRecord(event);
      if (!check.allowed) {
        const result: AnalyticsReportResult = {
          status: check.reason ?? 'deduped_once',
          keyHash: check.keyHash,
          deliveredTo: [],
        };
        options.onEventEvaluated?.(event, result);
        return result;
      }

      if (matchedAdapters.length === 0) {
        const result: AnalyticsReportResult = {
          status: 'no_matching_adapters',
          keyHash: check.keyHash,
          deliveredTo: [],
        };
        options.onEventEvaluated?.(event, result);
        return result;
      }

      const deliveredTo: string[] = [];
      for (const { adapter, message } of matchedAdapters) {
        deliveredTo.push(adapter.id);
        try {
          const maybePromise = adapter.send(message);
          if (
            maybePromise &&
            typeof (maybePromise as Promise<void>).catch === 'function'
          ) {
            (maybePromise as Promise<void>).catch((error) => {
              reportError({
                adapterId: adapter.id,
                error,
                message,
                event,
              });
            });
          }
        } catch (error) {
          reportError({
            adapterId: adapter.id,
            error,
            message,
            event,
          });
        }
      }

      const result: AnalyticsReportResult = {
        status: 'sent',
        keyHash: check.keyHash,
        deliveredTo,
      };
      options.onEventEvaluated?.(event, result);
      return result;
    },

    dispose() {
      detachRegistry?.();
      detachRegistry = undefined;
      factListeners.clear();
      identityRegistry.clear();
    },
  };

  const registryToUse =
    options.registry === undefined
      ? defaultAnalyticsRegistry
      : options.registry;

  if (registryToUse) {
    detachRegistry = registryToUse.attachScope(scope);
  }

  return scope;
}

/**
 * Convenience application-level factory that pre-configures adapters and `TApp` typing
 * for `createScope(...)` calls inside `getRouter()`.
 */
export function createAnalytics<
  TApp extends BaseAnalyticsAppContext = BaseAnalyticsAppContext,
>(defaults: Omit<CreateAnalyticsScopeOptions<TApp>, 'queryClient'> = {}) {
  return {
    createScope: (
      overrides: CreateAnalyticsScopeOptions<TApp> = {},
    ): AnalyticsScope<TApp> =>
      createAnalyticsScope<TApp>({
        ...defaults,
        ...overrides,
        adapters: overrides.adapters ?? defaults.adapters,
        app:
          defaults.app || overrides.app
            ? ({ ...defaults.app, ...overrides.app } as CreateAnalyticsScopeOptions<TApp>['app'])
            : undefined,
      }),
  };
}

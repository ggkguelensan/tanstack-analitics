import { ReadonlyStore, Store } from '@tanstack/store';
import type {
  AnalyticsScope,
  DomainReader,
  DomainReadersMap,
  Fact,
  QueryClientLike,
  ScopedStore,
} from './types';

/**
 * Declares an immutable domain fact token.
 * Safe to declare at module top level in SSR / code-split chunks: holds no mutable state.
 */
export function createFact<TPayload = void>(name: string): Fact<TPayload> {
  return Object.freeze({ name });
}

/**
 * Declares an isolated `@tanstack/store` definition that gets its own `Store<TState>`
 * instance per `AnalyticsScope` (just like `QueryClient` per SSR request or test).
 */
export function defineScopedStore<TState>(
  name: string,
  createInitialState: () => TState,
): ScopedStore<TState> {
  return Object.freeze({
    name,
    createInitialState,
  });
}

export function isScopedStore<TState = unknown>(
  value: unknown,
): value is ScopedStore<TState> {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as ScopedStore<TState>).name === 'string' &&
    typeof (value as ScopedStore<TState>).createInitialState === 'function'
  );
}

export function isTanStackStore<TState = unknown>(
  value: unknown,
): value is Store<TState, any> | ReadonlyStore<TState> {
  return (
    value instanceof Store ||
    value instanceof ReadonlyStore ||
    (typeof value === 'object' &&
      value !== null &&
      typeof (value as Store<TState>).get === 'function' &&
      typeof (value as Store<TState>).subscribe === 'function' &&
      'state' in value)
  );
}

/**
 * Reads a slice of a `@tanstack/store` `Store` or `ScopedStore` synchronously for `ctx.domain`.
 */
export function fromStore<
  TState,
  TSelected = TState,
  TPayload = any,
>(
  source: Store<TState, any> | ReadonlyStore<TState> | ScopedStore<TState>,
  select?: (state: TState, payload: NoInfer<TPayload>) => TSelected,
): DomainReader<TSelected, any, any> {
  return ({ scope, payload }) => {
    const state = isScopedStore(source)
      ? scope.getStore(source).state
      : source.state;
    return select ? select(state, payload) : (state as unknown as TSelected);
  };
}

/**
 * Resolves a `DomainReadersMap` synchronously at the exact moment a fact fires.
 */
export function resolveDomainSnapshot<
  TDomain extends Record<string, unknown>,
  TPayload,
  TApp extends object,
>(
  readers: DomainReadersMap<TDomain, TPayload, TApp> | undefined,
  env: {
    readonly scope: AnalyticsScope<TApp>;
    readonly queryClient: QueryClientLike | undefined;
    readonly payload: TPayload;
  },
): TDomain {
  if (!readers) {
    return {} as TDomain;
  }

  const domain: Record<string, unknown> = {};
  for (const key of Object.keys(readers) as Array<keyof TDomain & string>) {
    const reader = readers[key];
    if (typeof reader === 'function') {
      domain[key] = (reader as DomainReader<unknown, TPayload, TApp>)(env);
    } else if (isScopedStore(reader)) {
      domain[key] = env.scope.getStore(reader).state;
    } else if (isTanStackStore(reader)) {
      domain[key] = reader.state;
    } else {
      domain[key] = undefined;
    }
  }

  return domain as TDomain;
}

import {
  createContext,
  useCallback,
  useContext,
  useSyncExternalStore,
  type ReactElement,
  type ReactNode,
} from 'react';
import type { Store } from '@tanstack/store';
import type {
  AnalyticsScope,
  BaseAnalyticsAppContext,
  Fact,
  ScopedStore,
} from './types';

const AnalyticsScopeContext = createContext<AnalyticsScope<any> | null>(null);

export interface AnalyticsProviderProps<
  TApp extends BaseAnalyticsAppContext = BaseAnalyticsAppContext,
> {
  readonly scope: AnalyticsScope<TApp>;
  readonly children: ReactNode;
}

/**
 * Provides an `AnalyticsScope` to the React component tree.
 * Typically mounted in TanStack Router's `Wrap` option alongside `QueryClientProvider`.
 */
export function AnalyticsProvider<
  TApp extends BaseAnalyticsAppContext = BaseAnalyticsAppContext,
>({ scope, children }: AnalyticsProviderProps<TApp>): ReactElement {
  return (
    <AnalyticsScopeContext.Provider value={scope}>
      {children}
    </AnalyticsScopeContext.Provider>
  );
}

/**
 * Reads the current `AnalyticsScope` from React context.
 */
export function useAnalyticsScope<
  TApp extends BaseAnalyticsAppContext = BaseAnalyticsAppContext,
>(): AnalyticsScope<TApp> {
  const scope = useContext(AnalyticsScopeContext);
  if (!scope) {
    throw new Error(
      'useAnalyticsScope must be used within an <AnalyticsProvider scope={...}>.',
    );
  }
  return scope as AnalyticsScope<TApp>;
}

/**
 * Binds a domain `Fact<TPayload>` to a stable callback so UI components can report
 * user intent facts (e.g. `onClick={() => ctaClicked({ placement: 'header' })}`)
 * without importing analytics services, adapters, or event factories!
 */
export function useFact<TPayload>(
  fact: Fact<TPayload>,
): undefined extends TPayload
  ? (payload?: TPayload) => void
  : (payload: TPayload) => void {
  const scope = useAnalyticsScope();

  const emit = useCallback(
    (payload?: TPayload) => {
      (scope.emit as (f: Fact<TPayload>, p: TPayload) => void)(
        fact,
        payload as TPayload,
      );
    },
    [scope, fact],
  );

  return emit as undefined extends TPayload
    ? (payload?: TPayload) => void
    : (payload: TPayload) => void;
}

/**
 * Reads and subscribes to an isolated `ScopedStore<TState>` (`@tanstack/store`)
 * belonging to the current `AnalyticsScope`.
 */
export function useScopedStore<TState, TSelected = TState>(
  token: ScopedStore<TState>,
  select?: (state: TState) => TSelected,
): [TSelected, Store<TState>] {
  const scope = useAnalyticsScope();
  const store = scope.getStore(token);

  const getSnapshot = useCallback(
    () => (select ? select(store.state) : (store.state as unknown as TSelected)),
    [store, select],
  );

  const subscribe = useCallback(
    (onStoreChange: () => void) => {
      const sub = store.subscribe(onStoreChange);
      return () => sub.unsubscribe();
    },
    [store],
  );

  const selected = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  return [selected, store];
}

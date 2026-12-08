import type { AnalyticsScope, BaseAnalyticsAppContext } from './types';

/**
 * Minimal structural subset of `@tanstack/router-core` / `@tanstack/react-router` Router
 * required to track navigation visits before screen rendering.
 */
export interface RouterNavigationSource {
  readonly isServer?: boolean;
  readonly state: {
    readonly location: {
      readonly pathname: string;
    };
  };
  subscribe(
    eventType: 'onLoad',
    fn: (event: {
      readonly toLocation: { readonly pathname: string };
      readonly fromLocation?: { readonly pathname: string };
      readonly pathChanged?: boolean;
    }) => void,
  ): () => void;
}

/**
 * Connects a TanStack Router instance to an `AnalyticsScope` to maintain `ctx.app.visitId`
 * and `ctx.app.pathname` strictly according to the visit identity contract:
 *
 * - `visitId` = `${launchId}:${navigationCount}`.
 * - `navigationCount` increments in `router.subscribe('onLoad')` **before** screen render
 *   whenever `pathname` changes (new screen, browser back/forward).
 * - Full page reloads produce a new `launchId`, hence a distinct `visitId`.
 * - React `StrictMode`, `Suspense`, component remounts, query refetches, and `search` query
 *   parameter updates keep the same `pathname` and therefore preserve the exact same `visitId`!
 * - On the server (`router.isServer || scope.isServer`), does nothing.
 */
export function connectRouterAnalytics<
  TApp extends BaseAnalyticsAppContext = BaseAnalyticsAppContext,
>(router: RouterNavigationSource, scope: AnalyticsScope<TApp>): () => void {
  if (router.isServer || scope.isServer) {
    return () => {};
  }

  let lastPathname = router.state.location.pathname;

  // Synchronize initial location without incrementing navigationCount beyond initial visit 0
  scope.setApp((prev) => ({
    ...prev,
    pathname: lastPathname,
    visitId: `${prev.launchId}:${prev.navigationCount}`,
  }));

  const unsubscribe = router.subscribe('onLoad', ({ toLocation }) => {
    const nextPathname = toLocation.pathname;
    if (nextPathname === lastPathname) {
      return;
    }
    lastPathname = nextPathname;

    scope.setApp((prev) => {
      const nextCount = prev.navigationCount + 1;
      return {
        ...prev,
        pathname: nextPathname,
        navigationCount: nextCount,
        visitId: `${prev.launchId}:${nextCount}`,
      };
    });
  });

  return unsubscribe;
}

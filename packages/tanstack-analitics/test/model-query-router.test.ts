import { QueryClient, queryOptions } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import {
  connectAnalytics,
  createAnalyticsRegistry,
  createAnalyticsScope,
  createFact,
  createModelRuntime,
  defineAnalyticsConnection,
  defineScopedStore,
  fromStore,
  type AnalyticsEventContext,
  type AnalyticsModelRuntime,
  type BaseAnalyticsAppContext,
  type Fact,
  type ScopedStore,
} from '../src';
import { createAmplitudeAdapter } from '../src/adapters/amplitude';
import { createGoogleAdapter } from '../src/adapters/google';
import {
  bindQueryClientAnalytics,
  emitQueryFact,
  fromQueryData,
} from '../src/query';
import { connectRouterAnalytics } from '../src/router';

type AppAmplitudeEvents = {
  listing_viewed: {
    listing_id: string;
    sector_id: number | null;
    seller_tier: string | null;
    locale: string;
  };
  checkout_submitted: {
    listing_id: string;
  };
  checkout_succeeded: {
    listing_id: string;
    order_id: string;
  };
};

type AppGoogleEvents = {
  listing_viewed: {
    value: number;
  };
};

interface TestAppContext extends BaseAnalyticsAppContext {
  readonly locale: 'ru' | 'kk' | 'en';
}

const amplitude = createAmplitudeAdapter<AppAmplitudeEvents>({
  client: { track: () => {} },
});
const google = createGoogleAdapter<AppGoogleEvents>({
  gtag: () => {},
});

type ListingViewedContext = AnalyticsEventContext<
  { listingId: string; price: number },
  { sectorId: number | null; sellerTier: string | null },
  Pick<TestAppContext, 'visitId' | 'locale'>
>;

const createListingViewed = ({
  payload,
  domain,
  app,
}: ListingViewedContext) => ({
  key: ['listing_viewed', app.visitId, payload.listingId, domain.sectorId],
  ...amplitude.track({
    eventName: 'listing_viewed',
    params: {
      listing_id: payload.listingId,
      sector_id: domain.sectorId,
      seller_tier: domain.sellerTier,
      locale: app.locale,
    },
  }),
  ...google.track({
    eventName: 'listing_viewed',
    params: { value: payload.price },
  }),
});

const listingDetailQO = ({ listingId }: { listingId: string }) =>
  queryOptions({
    queryKey: ['listing', 'detail', { listingId }] as const,
    queryFn: async () => ({ id: listingId, sellerTier: 'verified' }),
  });

interface OwnerAnalyticsFacts {
  readonly listingViewed: Fact<{ listingId: string; price: number }>;
}

const createOwnerAnalyticsModel = (deps: {
  readonly facts: OwnerAnalyticsFacts;
  readonly sectorStore: ScopedStore<{ sectorId: number | null }>;
  readonly runtime: AnalyticsModelRuntime<TestAppContext>;
}) => {
  deps.runtime.track({
    fact: deps.facts.listingViewed,
    domain: {
      sectorId: fromStore(deps.sectorStore, (s) => s.sectorId),
      sellerTier: fromQueryData(
        (payload: { listingId: string }) =>
          listingDetailQO({ listingId: payload.listingId }),
        (data) => data?.sellerTier ?? null,
      ),
    },
    create: createListingViewed,
  });
};

describe('Fact-driven analytics model, Query & Router integration, and SSR isolation', () => {
  it('tests event factory as a pure function including its identity key and spread adapters', () => {
    const base = {
      payload: { listingId: 'L-42', price: 15000 },
      app: { visitId: 'abc:1', locale: 'ru' as const },
    };

    const ev7 = createListingViewed({
      ...base,
      domain: { sectorId: 7, sellerTier: 'gold' },
    });
    const ev8 = createListingViewed({
      ...base,
      domain: { sectorId: 8, sellerTier: 'gold' },
    });

    expect(ev7.key).not.toEqual(ev8.key);
    expect(ev7).toEqual({
      key: ['listing_viewed', 'abc:1', 'L-42', 7],
      amplitude: {
        type: 'track',
        eventName: 'listing_viewed',
        params: {
          listing_id: 'L-42',
          sector_id: 7,
          seller_tier: 'gold',
          locale: 'ru',
        },
      },
      google: {
        type: 'track',
        eventName: 'listing_viewed',
        params: { value: 15000 },
      },
    });
  });

  it('tests analytics model in an isolated AnalyticsScope (analogous to fork) without vi.mock', () => {
    const listingViewed = createFact<{ listingId: string; price: number }>(
      'test/listingViewed',
    );
    const sectorStore = defineScopedStore<{ sectorId: number | null }>(
      'sectorSelection',
      () => ({ sectorId: null }),
    );

    const queryClient = new QueryClient();
    queryClient.setQueryData(listingDetailQO({ listingId: 'L-1' }).queryKey, {
      id: 'L-1',
      sellerTier: 'verified',
    });

    const spy = vi.fn();
    const scope = createAnalyticsScope<TestAppContext>({
      isServer: false,
      registry: null,
      queryClient,
      app: {
        launchId: 'launch-test',
        visitId: 'launch-test:0',
        locale: 'kk',
      },
      initialStores: [[sectorStore, { sectorId: 7 }]],
    });

    const runtime = createModelRuntime(scope, (event) => {
      spy(event);
      return { status: 'sent', deliveredTo: [] };
    });

    createOwnerAnalyticsModel({
      facts: { listingViewed },
      sectorStore,
      runtime,
    });

    scope.emit(listingViewed, { listingId: 'L-1', price: 9500 });

    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy).toHaveBeenCalledWith(
      createListingViewed({
        payload: { listingId: 'L-1', price: 9500 },
        domain: { sectorId: 7, sellerTier: 'verified' },
        app: scope.getApp(),
      }),
    );
  });

  it('supports lazy code-split connections via defineAnalyticsConnection + connectAnalytics and skips SSR', () => {
    const registry = createAnalyticsRegistry();
    const ampTrack = vi.fn();
    const gaSend = vi.fn();

    const localAmp = createAmplitudeAdapter<AppAmplitudeEvents>({
      client: { track: ampTrack },
    });
    const localGoogle = createGoogleAdapter<AppGoogleEvents>({
      gtag: gaSend,
    });

    const sectorStore = defineScopedStore<{ sectorId: number | null }>(
      'sector',
      () => ({ sectorId: 12 }),
    );
    const ownerFacts = {
      listingViewed: createFact<{ listingId: string; price: number }>(
        'owner/listingViewed',
      ),
    };

    const ssrScope = createAnalyticsScope<TestAppContext>({
      isServer: true,
      registry,
      adapters: [localAmp, localGoogle],
      app: { locale: 'ru' },
    });

    const ownerAnalytics = defineAnalyticsConnection<
      OwnerAnalyticsFacts,
      TestAppContext
    >({
      name: 'owner',
      subscribe: (facts, runtime) =>
        createOwnerAnalyticsModel({ facts, sectorStore, runtime }),
    });

    const browserScope = createAnalyticsScope<TestAppContext>({
      isServer: false,
      registry,
      adapters: [localAmp, localGoogle],
      app: { launchId: 'L9', locale: 'ru' },
    });

    const disconnect = connectAnalytics({
      connection: ownerAnalytics,
      facts: ownerFacts,
      registry,
    });

    ssrScope.emit(ownerFacts.listingViewed, { listingId: 'SSR-1', price: 100 });
    expect(ampTrack).not.toHaveBeenCalled();

    browserScope.emit(ownerFacts.listingViewed, {
      listingId: 'B-1',
      price: 5000,
    });
    browserScope.emit(ownerFacts.listingViewed, {
      listingId: 'B-1',
      price: 5000,
    });

    expect(ampTrack).toHaveBeenCalledTimes(1);
    expect(ampTrack).toHaveBeenCalledWith('listing_viewed', {
      listing_id: 'B-1',
      sector_id: 12,
      seller_tier: null,
      locale: 'ru',
    });
    expect(gaSend).toHaveBeenCalledTimes(1);
    expect(gaSend).toHaveBeenCalledWith('event', 'listing_viewed', {
      value: 5000,
    });

    disconnect();
    browserScope.dispose();
  });

  it('updates visitId on TanStack Router pathname changes before render, ignoring search changes', () => {
    const listeners: Array<
      (ev: { toLocation: { pathname: string } }) => void
    > = [];
    const fakeRouter = {
      isServer: false,
      state: { location: { pathname: '/events' } },
      subscribe(_type: 'onLoad', fn: (typeof listeners)[number]) {
        listeners.push(fn);
        return () => {};
      },
    };

    const scope = createAnalyticsScope({
      isServer: false,
      registry: null,
      createLaunchId: () => 'launch42',
    });

    connectRouterAnalytics(fakeRouter, scope);
    expect(scope.getApp().visitId).toBe('launch42:0');
    expect(scope.getApp().pathname).toBe('/events');

    listeners[0]!({ toLocation: { pathname: '/events' } });
    expect(scope.getApp().visitId).toBe('launch42:0');

    listeners[0]!({ toLocation: { pathname: '/events/101' } });
    expect(scope.getApp().visitId).toBe('launch42:1');
    expect(scope.getApp().pathname).toBe('/events/101');

    listeners[0]!({ toLocation: { pathname: '/events' } });
    expect(scope.getApp().visitId).toBe('launch42:2');
  });

  it('publishes separate submission and response facts from TanStack Query mutations via emitQueryFact', () => {
    const checkoutSubmitted = createFact<{ listingId: string }>(
      'checkout/submitted',
    );
    const checkoutSucceeded = createFact<{
      listingId: string;
      orderId: string;
    }>('checkout/succeeded');

    const ampTrack = vi.fn();
    const localAmp = createAmplitudeAdapter<AppAmplitudeEvents>({
      client: { track: ampTrack },
    });

    const queryClient = new QueryClient();
    const scope = createAnalyticsScope({
      isServer: false,
      registry: null,
      adapters: [localAmp],
      queryClient,
    });
    bindQueryClientAnalytics(queryClient, scope);

    const runtime = createModelRuntime(scope);
    runtime.track({
      fact: checkoutSubmitted,
      create: ({ payload }) => ({
        ...localAmp.track({
          eventName: 'checkout_submitted',
          params: { listing_id: payload.listingId },
        }),
      }),
    });
    runtime.track({
      fact: checkoutSucceeded,
      create: ({ payload, app }) => ({
        key: ['checkout_succeeded', app.launchId, payload.orderId],
        ...localAmp.track({
          eventName: 'checkout_succeeded',
          params: {
            listing_id: payload.listingId,
            order_id: payload.orderId,
          },
        }),
      }),
    });

    emitQueryFact(queryClient, checkoutSubmitted, { listingId: 'L-77' });
    emitQueryFact(queryClient, checkoutSucceeded, {
      listingId: 'L-77',
      orderId: 'ORD-900',
    });

    expect(ampTrack).toHaveBeenCalledTimes(2);
    expect(ampTrack).toHaveBeenNthCalledWith(1, 'checkout_submitted', {
      listing_id: 'L-77',
    });
    expect(ampTrack).toHaveBeenNthCalledWith(2, 'checkout_succeeded', {
      listing_id: 'L-77',
      order_id: 'ORD-900',
    });
  });
});

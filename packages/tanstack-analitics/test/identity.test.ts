import { describe, expect, it, vi } from 'vitest';
import { createAdapter, createAnalyticsScope } from '../src';

describe('Event identity, hashKey deduplication, and bounded registry', () => {
  const setup = (maxIdentityKeys = 1000) => {
    const sent: unknown[] = [];
    const custom = createAdapter({
      id: 'custom',
      methods: {
        track: (msg: Record<string, unknown>) => msg,
      },
      send: (msg) => {
        sent.push(msg);
      },
    });
    const scope = createAnalyticsScope({
      isServer: false,
      registry: null,
      adapters: [custom],
      maxIdentityKeys,
    });
    return { sent, custom, scope };
  };

  it('sends events without a key on every report ("every click")', () => {
    const { sent, custom, scope } = setup();

    scope.report({ ...custom.track({ eventName: 'banner_clicked', slot: 1 }) });
    scope.report({ ...custom.track({ eventName: 'banner_clicked', slot: 1 }) });
    scope.report({ ...custom.track({ eventName: 'banner_clicked', slot: 1 }) });

    expect(sent).toHaveLength(3);
  });

  it('suppresses duplicate events with the same key hash ("once per visit/entity")', () => {
    const { sent, custom, scope } = setup();

    const first = scope.report({
      key: ['listing_viewed', 'launch1:0', { listingId: 'L-1', sectorId: 7 }],
      ...custom.track({ eventName: 'listing_viewed', listingId: 'L-1' }),
    });
    // Same semantic key with reversed object property order -> hashKey treats them identically!
    const second = scope.report({
      key: ['listing_viewed', 'launch1:0', { sectorId: 7, listingId: 'L-1' }],
      ...custom.track({ eventName: 'listing_viewed', listingId: 'L-1' }),
    });
    // Different sector -> sends again!
    const third = scope.report({
      key: ['listing_viewed', 'launch1:0', { listingId: 'L-1', sectorId: 8 }],
      ...custom.track({
        eventName: 'listing_viewed',
        listingId: 'L-1',
        sectorId: 8,
      }),
    });

    expect(first.status).toBe('sent');
    expect(second.status).toBe('deduped_once');
    expect(third.status).toBe('sent');
    expect(sent).toHaveLength(2);
  });

  it('distinguishes undefined and null inside key arrays', () => {
    const { sent, custom, scope } = setup();

    scope.report({
      key: ['listing_viewed', 'v1', null],
      ...custom.track({ kind: 'null' }),
    });
    scope.report({
      key: ['listing_viewed', 'v1', undefined],
      ...custom.track({ kind: 'undefined' }),
    });

    expect(sent).toHaveLength(2);
  });

  it('sends "only changes" when key + value are provided (A -> A -> B -> A sends 3 times)', () => {
    const { sent, custom, scope } = setup();

    const reportSort = (sort: string) =>
      scope.report({
        key: ['sort_applied', 'launch1:0'],
        value: sort,
        ...custom.track({ eventName: 'sort_applied', sort }),
      });

    expect(reportSort('price_asc').status).toBe('sent');
    expect(reportSort('price_asc').status).toBe('deduped_unchanged');
    expect(reportSort('price_desc').status).toBe('sent');
    expect(reportSort('price_desc').status).toBe('deduped_unchanged');
    expect(reportSort('price_asc').status).toBe('sent');

    expect(sent).toEqual([
      { eventName: 'sort_applied', sort: 'price_asc' },
      { eventName: 'sort_applied', sort: 'price_desc' },
      { eventName: 'sort_applied', sort: 'price_asc' },
    ]);
  });

  it('evicts oldest keys when bounded registry capacity is exceeded', () => {
    const { sent, custom, scope } = setup(2);

    scope.report({ key: ['ev', 1], ...custom.track({ n: 1 }) });
    scope.report({ key: ['ev', 2], ...custom.track({ n: 2 }) });
    // Capacity is 2; reporting key 1 again refreshes its recency, so key 2 becomes oldest
    expect(
      scope.report({ key: ['ev', 1], ...custom.track({ n: 1 }) }).status,
    ).toBe('deduped_once');
    // Adding key 3 evicts key 2
    scope.report({ key: ['ev', 3], ...custom.track({ n: 3 }) });

    // Key 1 is still remembered -> deduped
    expect(
      scope.report({ key: ['ev', 1], ...custom.track({ n: 1 }) }).status,
    ).toBe('deduped_once');
    // Key 2 was evicted -> sent again
    expect(
      scope.report({ key: ['ev', 2], ...custom.track({ n: 2 }) }).status,
    ).toBe('sent');
    expect(sent).toHaveLength(4);
  });

  it('isolates adapter errors so they never throw into business logic', () => {
    const onAdapterError = vi.fn();
    const broken = createAdapter({
      id: 'broken',
      methods: { track: (x: { bad: boolean }) => x },
      send: () => {
        throw new Error('vendor SDK exploded');
      },
    });
    const healthyCalls: unknown[] = [];
    const healthy = createAdapter({
      id: 'healthy',
      methods: { track: (x: { good: boolean }) => x },
      send: (msg) => {
        healthyCalls.push(msg);
      },
    });

    const scope = createAnalyticsScope({
      isServer: false,
      registry: null,
      adapters: [broken, healthy],
      onAdapterError,
    });

    expect(() =>
      scope.report({
        ...broken.track({ bad: true }),
        ...healthy.track({ good: true }),
      }),
    ).not.toThrow();

    expect(onAdapterError).toHaveBeenCalledTimes(1);
    expect(healthyCalls).toEqual([{ good: true }]);
  });
});

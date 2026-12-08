import {
  connectAnalytics,
  createFact,
  defineScopedStore,
  type AnalyticsScope,
} from 'tanstack-analitics';
import { catalogAnalytics } from './analytics/catalog.analytics-connection';

export type CatalogSort = 'recommended' | 'price_asc' | 'price_desc';

export const catalogSortStore = defineScopedStore<{
  readonly sort: CatalogSort;
}>('catalogSort', () => ({
  sort: 'recommended',
}));

export const catalogFacts = {
  catalogViewed: createFact('catalog/viewed'),
  sortApplied: createFact<{ readonly sort: CatalogSort }>('catalog/sortApplied'),
  promoCtaClicked: createFact<{
    readonly placement: 'hero' | 'card';
    readonly listingId?: string;
  }>('catalog/promoCtaClicked'),
};

export function applyCatalogSort(
  scope: AnalyticsScope<any>,
  sort: CatalogSort,
): void {
  scope.getStore(catalogSortStore).setState(() => ({ sort }));
  scope.emit(catalogFacts.sortApplied, { sort });
}

// Last statement of owner module: activates catalog analytics when catalog chunk loads!
connectAnalytics({ connection: catalogAnalytics, facts: catalogFacts });

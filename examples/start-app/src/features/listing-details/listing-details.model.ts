import {
  connectAnalytics,
  createFact,
  defineScopedStore,
  type AnalyticsScope,
} from 'tanstack-analitics';
import { listingDetailsAnalytics } from './analytics/listing-details.analytics-connection';

export const sectorSelectionStore = defineScopedStore<{
  readonly selectedByListing: Readonly<Record<string, number | null>>;
}>('sectorSelection', () => ({
  selectedByListing: {},
}));

export const listingDetailsFacts = {
  listingViewed: createFact<{
    readonly listingId: string;
    readonly price: number;
  }>('listingDetails/listingViewed'),
};

export function selectListingSector(
  scope: AnalyticsScope<any>,
  params: {
    readonly listingId: string;
    readonly sectorId: number | null;
    readonly price: number;
  },
): void {
  scope.getStore(sectorSelectionStore).setState((prev) => ({
    selectedByListing: {
      ...prev.selectedByListing,
      [params.listingId]: params.sectorId,
    },
  }));
  // Re-emitting listingViewed after sector change reports a fresh event ONLY when sectorId differs
  // because `sectorId` is part of `createListingViewed`'s `key`!
  scope.emit(listingDetailsFacts.listingViewed, {
    listingId: params.listingId,
    price: params.price,
  });
}

// Last statement of owner module: co-splits analytics with listing details chunk!
connectAnalytics({
  connection: listingDetailsAnalytics,
  facts: listingDetailsFacts,
});

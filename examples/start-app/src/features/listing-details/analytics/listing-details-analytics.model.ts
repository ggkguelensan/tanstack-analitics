import {
  fromStore,
  type AnalyticsModelRuntime,
  type Fact,
  type ScopedStore,
} from 'tanstack-analitics';
import { fromQueryData } from 'tanstack-analitics/query';
import { listingDetailQO } from '@/entities/listing/listing.qo';
import type { AppAnalyticsContext } from '@/integrations/analytics';
import { createListingViewed } from './listing-viewed.analytics-event';

export interface ListingDetailsAnalyticsFacts {
  readonly listingViewed: Fact<{
    readonly listingId: string;
    readonly price: number;
  }>;
}

export const createListingDetailsAnalyticsModel = (deps: {
  readonly facts: ListingDetailsAnalyticsFacts;
  readonly sectorStore: ScopedStore<{
    readonly selectedByListing: Readonly<Record<string, number | null>>;
  }>;
  readonly runtime: AnalyticsModelRuntime<AppAnalyticsContext>;
}) => {
  deps.runtime.track({
    fact: deps.facts.listingViewed,
    domain: {
      sectorId: fromStore(
        deps.sectorStore,
        (
          state,
          payload: { readonly listingId: string; readonly price: number },
        ) => state.selectedByListing[payload.listingId] ?? null,
      ),
      sellerTier: fromQueryData(
        (payload: { readonly listingId: string }) =>
          listingDetailQO({ listingId: payload.listingId }),
        (listing) => listing?.sellerTier ?? null,
      ),
    },
    create: createListingViewed,
  });
};

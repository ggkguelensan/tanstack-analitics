import { defineAnalyticsConnection } from 'tanstack-analitics';
import type { AppAnalyticsContext } from '@/integrations/analytics';
import { sectorSelectionStore } from '../listing-details.model';
import {
  createListingDetailsAnalyticsModel,
  type ListingDetailsAnalyticsFacts,
} from './listing-details-analytics.model';

export const listingDetailsAnalytics = defineAnalyticsConnection<
  ListingDetailsAnalyticsFacts,
  AppAnalyticsContext
>({
  name: 'listing-details',
  subscribe: (facts, runtime) =>
    createListingDetailsAnalyticsModel({
      facts,
      sectorStore: sectorSelectionStore,
      runtime,
    }),
});

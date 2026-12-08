import {
  amplitude,
  google,
  type AppAnalyticsContext,
} from '@/integrations/analytics';

export interface ListingViewedContext {
  readonly payload: {
    readonly listingId: string;
    readonly price: number;
  };
  readonly domain: {
    readonly sectorId: number | null;
    readonly sellerTier: string | null;
  };
  readonly app: Pick<AppAnalyticsContext, 'visitId' | 'locale'>;
}

/**
 * Direct adaptation of the canonical `createListingViewed` factory from MR !2711:
 * - `key` includes `app.visitId`, `payload.listingId`, and `domain.sectorId`.
 * - Spreads both `amplitude.track(...)` and `google.track(...)` parts from one domain fact.
 */
export const createListingViewed = ({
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
    params: {
      item_id: payload.listingId,
      value: payload.price,
      currency: 'KZT',
    },
  }),
});

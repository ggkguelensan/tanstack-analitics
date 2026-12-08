import { amplitude } from '@/integrations/analytics';

export interface CheckoutSubmittedContext {
  readonly payload: {
    readonly listingId: string;
    readonly sectorId: number | null;
  };
}

/**
 * Every checkout attempt is reported (no `key`).
 */
export const createCheckoutSubmitted = ({
  payload,
}: CheckoutSubmittedContext) => ({
  ...amplitude.track({
    eventName: 'checkout_submitted',
    params: {
      listing_id: payload.listingId,
      sector_id: payload.sectorId,
    },
  }),
});

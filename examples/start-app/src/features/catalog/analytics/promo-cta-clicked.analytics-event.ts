import { amplitude } from '@/integrations/analytics';

export interface PromoCtaClickedContext {
  readonly payload: {
    readonly placement: 'hero' | 'card';
    readonly listingId?: string;
  };
}

/**
 * Identity mode "Every fact" (no `key`): every CTA click is reported.
 */
export const createPromoCtaClicked = ({
  payload,
}: PromoCtaClickedContext) => ({
  ...amplitude.track({
    eventName: 'promo_cta_clicked',
    params: {
      placement: payload.placement,
      ...(payload.listingId ? { listing_id: payload.listingId } : {}),
    },
  }),
});

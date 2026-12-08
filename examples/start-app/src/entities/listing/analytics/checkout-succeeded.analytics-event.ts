import {
  amplitude,
  google,
  yandex,
  type AppAnalyticsContext,
} from '@/integrations/analytics';

export interface CheckoutSucceededContext {
  readonly payload: {
    readonly listingId: string;
    readonly orderId: string;
    readonly paidPrice: number;
  };
  readonly app: Pick<AppAnalyticsContext, 'launchId'>;
}

/**
 * Reported once per launch per `orderId` across Amplitude, Google Analytics, and Yandex.Metrika!
 */
export const createCheckoutSucceeded = ({
  payload,
  app,
}: CheckoutSucceededContext) => ({
  key: ['checkout_succeeded', app.launchId, payload.orderId],
  ...amplitude.track({
    eventName: 'checkout_succeeded',
    params: {
      listing_id: payload.listingId,
      order_id: payload.orderId,
      price: payload.paidPrice,
    },
  }),
  ...google.track({
    eventName: 'purchase',
    params: {
      transaction_id: payload.orderId,
      value: payload.paidPrice,
      currency: 'KZT',
    },
  }),
  ...yandex.track({
    eventName: 'ticket_purchased',
    params: {
      order_id: payload.orderId,
      price: payload.paidPrice,
    },
  }),
});

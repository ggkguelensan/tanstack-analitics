import type { AnalyticsModelRuntime, Fact } from 'tanstack-analitics';
import type { AppAnalyticsContext } from '@/integrations/analytics';
import { createCheckoutSubmitted } from './checkout-submitted.analytics-event';
import { createCheckoutSucceeded } from './checkout-succeeded.analytics-event';

export interface CheckoutAnalyticsFacts {
  readonly checkoutSubmitted: Fact<{
    readonly listingId: string;
    readonly sectorId: number | null;
  }>;
  readonly checkoutSucceeded: Fact<{
    readonly listingId: string;
    readonly orderId: string;
    readonly paidPrice: number;
  }>;
}

export const createCheckoutAnalyticsModel = (deps: {
  readonly facts: CheckoutAnalyticsFacts;
  readonly runtime: AnalyticsModelRuntime<AppAnalyticsContext>;
}) => {
  deps.runtime.track({
    fact: deps.facts.checkoutSubmitted,
    create: ({ payload }) => createCheckoutSubmitted({ payload }),
  });

  deps.runtime.track({
    fact: deps.facts.checkoutSucceeded,
    create: ({ payload, app }) => createCheckoutSucceeded({ payload, app }),
  });
};

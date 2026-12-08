import { defineAnalyticsConnection } from 'tanstack-analitics';
import type { AppAnalyticsContext } from '@/integrations/analytics';
import {
  createCheckoutAnalyticsModel,
  type CheckoutAnalyticsFacts,
} from './checkout-analytics.model';

export const checkoutAnalytics = defineAnalyticsConnection<
  CheckoutAnalyticsFacts,
  AppAnalyticsContext
>({
  name: 'checkout',
  subscribe: (facts, runtime) =>
    createCheckoutAnalyticsModel({ facts, runtime }),
});

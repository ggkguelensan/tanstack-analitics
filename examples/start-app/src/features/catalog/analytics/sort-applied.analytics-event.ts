import {
  amplitude,
  type AppAnalyticsContext,
} from '@/integrations/analytics';
import type { CatalogSort } from '../catalog.model';

export interface SortAppliedContext {
  readonly payload: { readonly sort: CatalogSort };
  readonly app: Pick<AppAnalyticsContext, 'visitId'>;
}

/**
 * Identity mode "Only changes" (`key` + `value`):
 * Switching `recommended -> price_asc -> price_asc -> recommended` reports 3 events (suppressing the duplicate click).
 */
export const createSortApplied = ({ payload, app }: SortAppliedContext) => ({
  key: ['sort_applied', app.visitId],
  value: payload.sort,
  ...amplitude.track({
    eventName: 'sort_applied',
    params: {
      sort: payload.sort,
    },
  }),
});

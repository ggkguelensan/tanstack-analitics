import {
  amplitude,
  type AppAnalyticsContext,
} from '@/integrations/analytics';
import type { CatalogSort } from '../catalog.model';

export interface CatalogViewedContext {
  readonly domain: {
    readonly totalItems: number;
    readonly sort: CatalogSort;
  };
  readonly app: Pick<AppAnalyticsContext, 'visitId' | 'locale'>;
}

export const createCatalogViewed = ({
  domain,
  app,
}: CatalogViewedContext) => ({
  key: ['catalog_viewed', app.visitId],
  ...amplitude.track({
    eventName: 'catalog_viewed',
    params: {
      total_items: domain.totalItems,
      sort: domain.sort,
      locale: app.locale,
    },
  }),
});

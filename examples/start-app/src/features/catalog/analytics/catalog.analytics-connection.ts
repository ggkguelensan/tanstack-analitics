import { defineAnalyticsConnection } from 'tanstack-analitics';
import type { AppAnalyticsContext } from '@/integrations/analytics';
import { catalogSortStore } from '../catalog.model';
import {
  createCatalogAnalyticsModel,
  type CatalogAnalyticsFacts,
} from './catalog-analytics.model';

export const catalogAnalytics = defineAnalyticsConnection<
  CatalogAnalyticsFacts,
  AppAnalyticsContext
>({
  name: 'catalog',
  subscribe: (facts, runtime) =>
    createCatalogAnalyticsModel({
      facts,
      sortStore: catalogSortStore,
      runtime,
    }),
});

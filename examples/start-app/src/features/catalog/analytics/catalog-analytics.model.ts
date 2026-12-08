import {
  fromStore,
  type AnalyticsModelRuntime,
  type Fact,
  type ScopedStore,
} from 'tanstack-analitics';
import { fromQueryData } from 'tanstack-analitics/query';
import { listingListQO } from '@/entities/listing/listing.qo';
import type { AppAnalyticsContext } from '@/integrations/analytics';
import type { CatalogSort } from '../catalog.model';
import { createCatalogViewed } from './catalog-viewed.analytics-event';
import { createPromoCtaClicked } from './promo-cta-clicked.analytics-event';
import { createSortApplied } from './sort-applied.analytics-event';

export interface CatalogAnalyticsFacts {
  readonly catalogViewed: Fact<void>;
  readonly sortApplied: Fact<{ readonly sort: CatalogSort }>;
  readonly promoCtaClicked: Fact<{
    readonly placement: 'hero' | 'card';
    readonly listingId?: string;
  }>;
}

export const createCatalogAnalyticsModel = (deps: {
  readonly facts: CatalogAnalyticsFacts;
  readonly sortStore: ScopedStore<{ readonly sort: CatalogSort }>;
  readonly runtime: AnalyticsModelRuntime<AppAnalyticsContext>;
}) => {
  deps.runtime.track({
    fact: deps.facts.catalogViewed,
    domain: {
      totalItems: fromQueryData(listingListQO(), (items) => items?.length ?? 0),
      sort: fromStore(deps.sortStore, (s) => s.sort),
    },
    create: ({ domain, app }) => createCatalogViewed({ domain, app }),
  });

  deps.runtime.track({
    fact: deps.facts.sortApplied,
    create: ({ payload, app }) => createSortApplied({ payload, app }),
  });

  deps.runtime.track({
    fact: deps.facts.promoCtaClicked,
    create: ({ payload }) => createPromoCtaClicked({ payload }),
  });
};

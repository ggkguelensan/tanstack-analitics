import { Store } from '@tanstack/store';
import {
  createAnalytics,
  type AnalyticsEvent,
  type AnalyticsReportResult,
  type BaseAnalyticsAppContext,
} from 'tanstack-analitics';
import { createAmplitudeAdapter } from 'tanstack-analitics/adapters/amplitude';
import { createGoogleAdapter } from 'tanstack-analitics/adapters/google';
import { createYandexAdapter } from 'tanstack-analitics/adapters/yandex';

export interface AppAnalyticsContext extends BaseAnalyticsAppContext {
  readonly locale: 'ru' | 'kk' | 'en';
}

export type AppAmplitudeEvents = {
  catalog_viewed: {
    total_items: number;
    sort: string;
    locale: string;
  };
  sort_applied: {
    sort: string;
  };
  promo_cta_clicked: {
    placement: 'hero' | 'card';
    listing_id?: string;
  };
  listing_viewed: {
    listing_id: string;
    sector_id: number | null;
    seller_tier: string | null;
    locale: string;
  };
  checkout_submitted: {
    listing_id: string;
    sector_id: number | null;
  };
  checkout_succeeded: {
    listing_id: string;
    order_id: string;
    price: number;
  };
};

export type AppGaEvents = {
  listing_viewed: {
    item_id: string;
    value: number;
    currency: 'KZT';
  };
  purchase: {
    transaction_id: string;
    value: number;
    currency: 'KZT';
  };
};

export interface CapturedLogEntry {
  readonly id: number;
  readonly timestamp: string;
  readonly status: AnalyticsReportResult['status'];
  readonly key?: readonly unknown[];
  readonly value?: unknown;
  readonly keyHash?: string;
  readonly deliveredTo: readonly string[];
  readonly event: AnalyticsEvent;
}

export interface VendorDeliveryEntry {
  readonly id: number;
  readonly vendor: 'amplitude' | 'google' | 'yandex';
  readonly summary: string;
  readonly payload: unknown;
}

/**
 * In-memory inspector store powered by `@tanstack/store` so the demo UI can display
 * every evaluated event (both sent and deduplicated) and vendor SDK calls live!
 */
export const analyticsInspectorStore = new Store<{
  readonly evaluations: readonly CapturedLogEntry[];
  readonly deliveries: readonly VendorDeliveryEntry[];
}>({
  evaluations: [],
  deliveries: [],
});

let nextLogId = 1;

export function clearInspectorLog(): void {
  analyticsInspectorStore.setState(() => ({
    evaluations: [],
    deliveries: [],
  }));
}

function recordVendorDelivery(
  vendor: 'amplitude' | 'google' | 'yandex',
  summary: string,
  payload: unknown,
) {
  const id = nextLogId++;
  analyticsInspectorStore.setState((prev) => ({
    ...prev,
    deliveries: [
      { id, vendor, summary, payload },
      ...prev.deliveries.slice(0, 49),
    ],
  }));
}

/**
 * Declarative spread adapter for Amplitude (`...amplitude({ eventName, params })`).
 */
export const amplitude = createAmplitudeAdapter<AppAmplitudeEvents>({
  client: {
    track(eventName, params) {
      recordVendorDelivery('amplitude', eventName, params ?? {});
    },
    revenue(rev) {
      recordVendorDelivery('amplitude', '$revenue', rev);
    },
  },
});

/**
 * Declarative spread adapter for Google Analytics (`...google.track({ eventName, params })`).
 */
export const google = createGoogleAdapter<AppGaEvents>({
  gtag(_cmd, eventName, params) {
    recordVendorDelivery('google', String(eventName), params ?? {});
  },
});

/**
 * Declarative spread adapter for Yandex.Metrika (`...yandex.track({ eventName, params })`).
 */
export const yandex = createYandexAdapter<{
  ticket_purchased: { order_id: string; price: number };
}>({
  counterId: 100500,
  ym(_counterId, method, target, params) {
    recordVendorDelivery('yandex', `${method}:${String(target)}`, params ?? {});
  },
});

/**
 * Application analytics configuration factory (`createScope` is called per request in `getRouter()`).
 */
export const appAnalytics = createAnalytics<AppAnalyticsContext>({
  adapters: [amplitude, google, yandex],
  app: {
    locale: 'ru',
  },
  onEventEvaluated(event, result) {
    const id = nextLogId++;
    const now = new Date().toISOString().slice(11, 23);
    analyticsInspectorStore.setState((prev) => ({
      ...prev,
      evaluations: [
        {
          id,
          timestamp: now,
          status: result.status,
          key: event.key,
          ...(Object.prototype.hasOwnProperty.call(event, 'value')
            ? { value: event.value }
            : {}),
          keyHash: result.keyHash,
          deliveredTo: result.deliveredTo,
          event,
        },
        ...prev.evaluations.slice(0, 49),
      ],
    }));
  },
});

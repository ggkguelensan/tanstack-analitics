import { createAdapter } from '../adapter';
import type {
  AnalyticsAdapterRuntime,
  AnalyticsServiceFragment,
} from '../types';

export type DefaultGoogleEventMap = Record<string, Record<string, unknown>>;

export type GoogleTrackInput<
  TEvents extends Record<
    string,
    Record<string, unknown> | undefined
  > = DefaultGoogleEventMap,
> = {
  [K in keyof TEvents & string]: undefined extends TEvents[K]
    ? {
        readonly eventName: K;
        readonly params?: TEvents[K];
      }
    : {
        readonly eventName: K;
        readonly params: TEvents[K];
      };
}[keyof TEvents & string];

export interface GoogleEcommerceInput {
  readonly eventName: string;
  readonly ecommerce: Record<string, unknown>;
}

export interface GoogleSetUserInput {
  readonly userId?: string | null;
  readonly properties?: Record<string, unknown>;
}

export type GoogleAnalyticsMessage =
  | {
      readonly type: 'track';
      readonly eventName: string;
      readonly params?: Record<string, unknown>;
    }
  | {
      readonly type: 'ecommerce';
      readonly eventName: string;
      readonly ecommerce: Record<string, unknown>;
    }
  | {
      readonly type: 'setUser';
      readonly userId?: string | null;
      readonly properties?: Record<string, unknown>;
    };

export type GtagFunction = (
  command: 'event' | 'config' | 'set',
  targetOrEventName: string | Record<string, unknown>,
  params?: Record<string, unknown>,
) => void;

export interface CreateGoogleAdapterOptions<TId extends string = 'google'> {
  /** Adapter key in `AnalyticsEvent` (defaults to `'google'`). */
  readonly id?: TId;
  /** Optional GA4 measurement ID (`G-XXXXXXX`). */
  readonly measurementId?: string;
  /** Custom `gtag` sender (defaults to `window.gtag` or pushing onto `window.dataLayer`). */
  readonly gtag?: GtagFunction;
}

export type GoogleAdapter<
  TEvents extends Record<
    string,
    Record<string, unknown> | undefined
  > = DefaultGoogleEventMap,
  TId extends string = 'google',
> = AnalyticsAdapterRuntime<TId, GoogleAnalyticsMessage> & {
  readonly track: (
    input: GoogleTrackInput<TEvents>,
  ) => AnalyticsServiceFragment<TId, GoogleAnalyticsMessage>;
  readonly ecommerce: (
    input: GoogleEcommerceInput,
  ) => AnalyticsServiceFragment<TId, GoogleAnalyticsMessage>;
  readonly setUser: (
    input: GoogleSetUserInput,
  ) => AnalyticsServiceFragment<TId, GoogleAnalyticsMessage>;
};

/**
 * Creates a strongly-typed Google Analytics 4 / Google Tag Manager adapter
 * with `.track()`, `.ecommerce()` (clears stale `ecommerce: null` automatically), and `.setUser()`:
 *
 * ```ts
 * export const google = createGoogleAdapter<AppGaEvents>({
 *   measurementId: 'G-XXXXXXX',
 * });
 *
 * export const createListingViewed = ({ payload, app }: ListingViewedContext) => ({
 *   key: ['listing_viewed', app.visitId, payload.listingId],
 *   ...google.track({
 *     eventName: 'listing_viewed',
 *     params: { value: payload.price, currency: 'KZT' },
 *   }),
 * });
 * ```
 */
export function createGoogleAdapter<
  TEvents extends Record<
    string,
    Record<string, unknown> | undefined
  > = DefaultGoogleEventMap,
  const TId extends string = 'google',
>(
  options: CreateGoogleAdapterOptions<TId> = {},
): GoogleAdapter<TEvents, TId> {
  const id = (options.id ?? 'google') as TId;

  return createAdapter({
    id,
    methods: {
      track: (input: GoogleTrackInput<TEvents>): GoogleAnalyticsMessage => ({
        type: 'track',
        eventName: input.eventName,
        ...(input.params !== undefined
          ? { params: input.params as Record<string, unknown> }
          : {}),
      }),
      ecommerce: (input: GoogleEcommerceInput): GoogleAnalyticsMessage => ({
        type: 'ecommerce',
        eventName: input.eventName,
        ecommerce: input.ecommerce,
      }),
      setUser: (input: GoogleSetUserInput): GoogleAnalyticsMessage => ({
        type: 'setUser',
        ...(input.userId !== undefined ? { userId: input.userId } : {}),
        ...(input.properties !== undefined
          ? { properties: input.properties }
          : {}),
      }),
    },
    send: (message) => {
      const win =
        typeof window !== 'undefined'
          ? (window as unknown as {
              gtag?: GtagFunction;
              dataLayer?: unknown[];
            })
          : undefined;

      const gtag = options.gtag ?? win?.gtag;

      switch (message.type) {
        case 'track': {
          if (typeof gtag === 'function') {
            gtag('event', message.eventName, {
              ...(options.measurementId
                ? { send_to: options.measurementId }
                : {}),
              ...message.params,
            });
            return;
          }
          if (win) {
            win.dataLayer = win.dataLayer ?? [];
            win.dataLayer.push({
              event: message.eventName,
              ...(options.measurementId
                ? { send_to: options.measurementId }
                : {}),
              ...message.params,
            });
          }
          break;
        }
        case 'ecommerce': {
          if (win) {
            win.dataLayer = win.dataLayer ?? [];
            // GA4 / GTM best practice: clear previous ecommerce object to avoid stale item merging
            win.dataLayer.push({ ecommerce: null });
            win.dataLayer.push({
              event: message.eventName,
              ecommerce: message.ecommerce,
            });
            return;
          }
          if (typeof gtag === 'function') {
            gtag('event', message.eventName, message.ecommerce);
          }
          break;
        }
        case 'setUser': {
          if (typeof gtag === 'function') {
            if (message.userId !== undefined && options.measurementId) {
              gtag('config', options.measurementId, {
                user_id: message.userId,
              });
            }
            if (message.properties) {
              gtag('set', 'user_properties', message.properties);
            }
            return;
          }
          if (win) {
            win.dataLayer = win.dataLayer ?? [];
            win.dataLayer.push({
              ...(message.userId !== undefined
                ? { user_id: message.userId }
                : {}),
              ...(message.properties
                ? { user_properties: message.properties }
                : {}),
            });
          }
          break;
        }
      }
    },
  });
}

export {
  createGoogleAdapter as createGoogleAnalyticsAdapter,
  type CreateGoogleAdapterOptions as CreateGoogleAnalyticsAdapterOptions,
  type GoogleAdapter as GoogleAnalyticsAdapter,
};

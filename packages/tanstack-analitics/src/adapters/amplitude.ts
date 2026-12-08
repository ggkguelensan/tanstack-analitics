import { createAdapter } from '../adapter';
import type {
  AnalyticsAdapterRuntime,
  AnalyticsServiceFragment,
} from '../types';

export type DefaultAmplitudeEventMap = Record<string, Record<string, unknown>>;

export type AmplitudeTrackInput<
  TEvents extends Record<
    string,
    Record<string, unknown> | undefined
  > = DefaultAmplitudeEventMap,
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

export interface AmplitudeIdentifyInput {
  readonly userId?: string | null;
  readonly properties?: Record<string, unknown>;
}

export interface AmplitudeGroupInput {
  readonly groupType: string;
  readonly groupName: string | readonly string[];
}

export interface AmplitudeRevenueInput {
  readonly productId: string;
  readonly price: number;
  readonly quantity?: number;
  readonly revenueType?: string;
  readonly properties?: Record<string, unknown>;
}

export type AmplitudeMessage =
  | {
      readonly type: 'track';
      readonly eventName: string;
      readonly params?: Record<string, unknown>;
    }
  | {
      readonly type: 'identify';
      readonly userId?: string | null;
      readonly properties?: Record<string, unknown>;
    }
  | {
      readonly type: 'group';
      readonly groupType: string;
      readonly groupName: string | readonly string[];
    }
  | {
      readonly type: 'revenue';
      readonly productId: string;
      readonly price: number;
      readonly quantity: number;
      readonly revenueType?: string;
      readonly properties?: Record<string, unknown>;
    };

export interface AmplitudeClientLike {
  track(
    eventInput: string,
    eventProperties?: Record<string, unknown>,
  ): unknown;
  setUserId?(userId: string | undefined): void;
  identify?(properties: Record<string, unknown>): unknown;
  setGroup?(
    groupType: string,
    groupName: string | string[],
  ): unknown;
  revenue?(revenueObj: AmplitudeRevenueInput & { quantity: number }): unknown;
  flush?(): { promise: Promise<unknown> } | Promise<unknown>;
}

export interface CreateAmplitudeAdapterOptions<
  TId extends string = 'amplitude',
> {
  /** Adapter key in `AnalyticsEvent` (defaults to `'amplitude'`). */
  readonly id?: TId;
  /**
   * Optional Amplitude API key. When provided without a custom `client` or `loadClient`,
   * the adapter lazily imports `@amplitude/analytics-browser` on the first delivered event.
   */
  readonly apiKey?: string;
  /** Optional options forwarded to `amplitude.init(apiKey, undefined, initOptions)`. */
  readonly initOptions?: Record<string, unknown>;
  /** Direct pre-configured client or synchronous mock. */
  readonly client?: AmplitudeClientLike;
  /** Custom lazy loader returning an `AmplitudeClientLike`. */
  readonly loadClient?: () => Promise<AmplitudeClientLike>;
}

export type AmplitudeAdapter<
  TEvents extends Record<
    string,
    Record<string, unknown> | undefined
  > = DefaultAmplitudeEventMap,
  TId extends string = 'amplitude',
> = AnalyticsAdapterRuntime<TId, AmplitudeMessage> & {
  readonly track: (
    input: AmplitudeTrackInput<TEvents>,
  ) => AnalyticsServiceFragment<TId, AmplitudeMessage>;
  readonly identify: (
    input: AmplitudeIdentifyInput,
  ) => AnalyticsServiceFragment<TId, AmplitudeMessage>;
  readonly group: (
    input: AmplitudeGroupInput,
  ) => AnalyticsServiceFragment<TId, AmplitudeMessage>;
  readonly revenue: (
    input: AmplitudeRevenueInput,
  ) => AnalyticsServiceFragment<TId, AmplitudeMessage>;
};

/**
 * Creates a strongly-typed Amplitude adapter with declarative `.track()`, `.identify()`, `.group()`, and `.revenue()` builders:
 *
 * ```ts
 * export const amplitude = createAmplitudeAdapter<AppAmplitudeSchema>({
 *   apiKey: import.meta.env.VITE_AMPLITUDE_API_KEY,
 * });
 *
 * export const createListingViewed = ({ payload, domain, app }: ListingViewedContext) => ({
 *   key: ['listing_viewed', app.visitId, payload.listingId, domain.sectorId],
 *   ...amplitude.track({
 *     eventName: 'listing_viewed',
 *     params: {
 *       listing_id: payload.listingId,
 *       sector_id: domain.sectorId,
 *     },
 *   }),
 * });
 * ```
 */
export function createAmplitudeAdapter<
  TEvents extends Record<
    string,
    Record<string, unknown> | undefined
  > = DefaultAmplitudeEventMap,
  const TId extends string = 'amplitude',
>(
  options: CreateAmplitudeAdapterOptions<TId> = {},
): AmplitudeAdapter<TEvents, TId> {
  const id = (options.id ?? 'amplitude') as TId;

  let resolvedClient: AmplitudeClientLike | undefined = options.client;
  let loadingPromise: Promise<AmplitudeClientLike> | undefined;

  const ensureClient = async (): Promise<AmplitudeClientLike> => {
    if (resolvedClient) {
      return resolvedClient;
    }
    if (!loadingPromise) {
      loadingPromise = (async () => {
        if (options.loadClient) {
          resolvedClient = await options.loadClient();
          return resolvedClient;
        }
        if (!options.apiKey) {
          throw new Error(
            `Amplitude adapter "${id}" requires either "apiKey", "client", or "loadClient".`,
          );
        }
        const sdk = await import('@amplitude/analytics-browser');
        sdk.init(options.apiKey, undefined, options.initOptions);
        resolvedClient = {
          track: (eventName, props) => sdk.track(eventName, props),
          setUserId: (userId) => sdk.setUserId(userId),
          identify: (properties) => {
            const identifyEvent = new sdk.Identify();
            for (const [k, v] of Object.entries(properties)) {
              identifyEvent.set(k, v as any);
            }
            return sdk.identify(identifyEvent);
          },
          setGroup: (groupType, groupName) =>
            sdk.setGroup(groupType, groupName),
          revenue: (input) => {
            const revenueEvent = new sdk.Revenue()
              .setProductId(input.productId)
              .setPrice(input.price)
              .setQuantity(input.quantity);
            if (input.revenueType) {
              revenueEvent.setRevenueType(input.revenueType);
            }
            if (input.properties) {
              revenueEvent.setEventProperties(
                input.properties as Parameters<
                  typeof revenueEvent.setEventProperties
                >[0],
              );
            }
            return sdk.revenue(revenueEvent);
          },
          flush: () => sdk.flush().promise,
        };
        return resolvedClient;
      })();
    }
    return loadingPromise;
  };

  const deliverMessage = (
    client: AmplitudeClientLike,
    message: AmplitudeMessage,
  ) => {
    switch (message.type) {
      case 'track': {
        client.track(message.eventName, message.params);
        break;
      }
      case 'identify': {
        if (message.userId !== undefined) {
          client.setUserId?.(message.userId ?? undefined);
        }
        if (message.properties && client.identify) {
          client.identify(message.properties);
        }
        break;
      }
      case 'group': {
        client.setGroup?.(
          message.groupType,
          Array.isArray(message.groupName)
            ? [...message.groupName]
            : (message.groupName as string),
        );
        break;
      }
      case 'revenue': {
        if (client.revenue) {
          client.revenue(message);
        } else {
          client.track('$revenue', {
            $productId: message.productId,
            $price: message.price,
            $quantity: message.quantity,
            ...(message.revenueType
              ? { $revenueType: message.revenueType }
              : {}),
            ...message.properties,
          });
        }
        break;
      }
    }
  };

  return createAdapter({
    id,
    methods: {
      track: (input: AmplitudeTrackInput<TEvents>): AmplitudeMessage => ({
        type: 'track',
        eventName: input.eventName,
        ...(input.params !== undefined
          ? { params: input.params as Record<string, unknown> }
          : {}),
      }),
      identify: (input: AmplitudeIdentifyInput): AmplitudeMessage => ({
        type: 'identify',
        ...(input.userId !== undefined ? { userId: input.userId } : {}),
        ...(input.properties !== undefined
          ? { properties: input.properties }
          : {}),
      }),
      group: (input: AmplitudeGroupInput): AmplitudeMessage => ({
        type: 'group',
        groupType: input.groupType,
        groupName: input.groupName,
      }),
      revenue: (input: AmplitudeRevenueInput): AmplitudeMessage => ({
        type: 'revenue',
        productId: input.productId,
        price: input.price,
        quantity: input.quantity ?? 1,
        ...(input.revenueType !== undefined
          ? { revenueType: input.revenueType }
          : {}),
        ...(input.properties !== undefined
          ? { properties: input.properties }
          : {}),
      }),
    },
    send: (message) => {
      if (resolvedClient) {
        deliverMessage(resolvedClient, message);
        return;
      }
      return ensureClient().then((client) => {
        deliverMessage(client, message);
      });
    },
    flush: async () => {
      if (!resolvedClient) return;
      const res = resolvedClient.flush?.();
      if (res && 'promise' in res) {
        await res.promise;
      } else if (res) {
        await res;
      }
    },
  });
}

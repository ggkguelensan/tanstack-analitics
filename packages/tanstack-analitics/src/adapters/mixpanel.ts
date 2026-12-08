import { createAdapter } from '../adapter';
import type {
  AnalyticsAdapterRuntime,
  AnalyticsServiceFragment,
} from '../types';

export type DefaultMixpanelEventMap = Record<string, Record<string, unknown>>;

export type MixpanelTrackInput<
  TEvents extends Record<
    string,
    Record<string, unknown> | undefined
  > = DefaultMixpanelEventMap,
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

export interface MixpanelIdentifyInput {
  readonly distinctId: string;
  readonly properties?: Record<string, unknown>;
}

export type MixpanelMessage =
  | {
      readonly type: 'track';
      readonly eventName: string;
      readonly params?: Record<string, unknown>;
    }
  | {
      readonly type: 'identify';
      readonly distinctId: string;
      readonly properties?: Record<string, unknown>;
    }
  | {
      readonly type: 'reset';
    };

export interface MixpanelClientLike {
  track(eventName: string, properties?: Record<string, unknown>): void;
  identify?(distinctId: string): void;
  people?: {
    set(properties: Record<string, unknown>): void;
  };
  reset?(): void;
}

export interface CreateMixpanelAdapterOptions<TId extends string = 'mixpanel'> {
  /** Adapter key in `AnalyticsEvent` (defaults to `'mixpanel'`). */
  readonly id?: TId;
  /** Pre-configured Mixpanel client instance. */
  readonly client?: MixpanelClientLike;
  /** Lazy loader returning a configured `MixpanelClientLike` on first event. */
  readonly loadClient?: () => Promise<MixpanelClientLike>;
}

export type MixpanelAdapter<
  TEvents extends Record<
    string,
    Record<string, unknown> | undefined
  > = DefaultMixpanelEventMap,
  TId extends string = 'mixpanel',
> = AnalyticsAdapterRuntime<TId, MixpanelMessage> & {
  readonly track: (
    input: MixpanelTrackInput<TEvents>,
  ) => AnalyticsServiceFragment<TId, MixpanelMessage>;
  readonly identify: (
    input: MixpanelIdentifyInput,
  ) => AnalyticsServiceFragment<TId, MixpanelMessage>;
  readonly reset: () => AnalyticsServiceFragment<TId, MixpanelMessage>;
};

/**
 * Creates a strongly-typed Mixpanel adapter with `.track()`, `.identify()` (`identify` + `people.set`), and `.reset()`.
 */
export function createMixpanelAdapter<
  TEvents extends Record<
    string,
    Record<string, unknown> | undefined
  > = DefaultMixpanelEventMap,
  const TId extends string = 'mixpanel',
>(
  options: CreateMixpanelAdapterOptions<TId> = {},
): MixpanelAdapter<TEvents, TId> {
  const id = (options.id ?? 'mixpanel') as TId;

  let resolvedClient: MixpanelClientLike | undefined = options.client;
  let loadingPromise: Promise<MixpanelClientLike> | undefined;

  const ensureClient = async (): Promise<MixpanelClientLike> => {
    if (resolvedClient) return resolvedClient;
    if (!loadingPromise) {
      loadingPromise = (async () => {
        if (options.loadClient) {
          resolvedClient = await options.loadClient();
          return resolvedClient;
        }
        const win =
          typeof window !== 'undefined'
            ? (window as unknown as { mixpanel?: MixpanelClientLike })
            : undefined;
        if (win?.mixpanel) {
          resolvedClient = win.mixpanel;
          return resolvedClient;
        }
        throw new Error(
          `Mixpanel adapter "${id}" requires "client", "loadClient", or "window.mixpanel".`,
        );
      })();
    }
    return loadingPromise;
  };

  const deliver = (client: MixpanelClientLike, message: MixpanelMessage) => {
    switch (message.type) {
      case 'track':
        client.track(message.eventName, message.params);
        break;
      case 'identify':
        client.identify?.(message.distinctId);
        if (message.properties) {
          client.people?.set(message.properties);
        }
        break;
      case 'reset':
        client.reset?.();
        break;
    }
  };

  return createAdapter({
    id,
    methods: {
      track: (input: MixpanelTrackInput<TEvents>): MixpanelMessage => ({
        type: 'track',
        eventName: input.eventName,
        ...(input.params !== undefined
          ? { params: input.params as Record<string, unknown> }
          : {}),
      }),
      identify: (input: MixpanelIdentifyInput): MixpanelMessage => ({
        type: 'identify',
        distinctId: input.distinctId,
        ...(input.properties !== undefined
          ? { properties: input.properties }
          : {}),
      }),
      reset: (): MixpanelMessage => ({ type: 'reset' }),
    },
    send: (message) => {
      if (resolvedClient) {
        deliver(resolvedClient, message);
        return;
      }
      return ensureClient().then((client) => deliver(client, message));
    },
  });
}

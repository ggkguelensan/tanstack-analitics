import { createAdapter } from '../adapter';
import type {
  AnalyticsAdapterRuntime,
  AnalyticsServiceFragment,
} from '../types';

export type DefaultPostHogEventMap = Record<string, Record<string, unknown>>;

export type PostHogTrackInput<
  TEvents extends Record<
    string,
    Record<string, unknown> | undefined
  > = DefaultPostHogEventMap,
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

export interface PostHogIdentifyInput {
  readonly distinctId: string;
  readonly properties?: Record<string, unknown>;
}

export interface PostHogGroupInput {
  readonly groupType: string;
  readonly groupKey: string;
  readonly properties?: Record<string, unknown>;
}

export type PostHogMessage =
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
      readonly type: 'group';
      readonly groupType: string;
      readonly groupKey: string;
      readonly properties?: Record<string, unknown>;
    }
  | {
      readonly type: 'reset';
    };

export interface PostHogClientLike {
  capture(eventName: string, properties?: Record<string, unknown>): void;
  identify?(distinctId: string, properties?: Record<string, unknown>): void;
  group?(
    groupType: string,
    groupKey: string,
    properties?: Record<string, unknown>,
  ): void;
  reset?(): void;
}

export interface CreatePostHogAdapterOptions<TId extends string = 'posthog'> {
  /** Adapter key in `AnalyticsEvent` (defaults to `'posthog'`). */
  readonly id?: TId;
  /** Pre-configured PostHog client instance (`posthog-js`). */
  readonly client?: PostHogClientLike;
  /** Lazy loader returning a configured `PostHogClientLike` on first event. */
  readonly loadClient?: () => Promise<PostHogClientLike>;
}

export type PostHogAdapter<
  TEvents extends Record<
    string,
    Record<string, unknown> | undefined
  > = DefaultPostHogEventMap,
  TId extends string = 'posthog',
> = AnalyticsAdapterRuntime<TId, PostHogMessage> & {
  readonly track: (
    input: PostHogTrackInput<TEvents>,
  ) => AnalyticsServiceFragment<TId, PostHogMessage>;
  readonly identify: (
    input: PostHogIdentifyInput,
  ) => AnalyticsServiceFragment<TId, PostHogMessage>;
  readonly group: (
    input: PostHogGroupInput,
  ) => AnalyticsServiceFragment<TId, PostHogMessage>;
  readonly reset: () => AnalyticsServiceFragment<TId, PostHogMessage>;
};

/**
 * Creates a strongly-typed PostHog adapter with `.track()` (maps to `posthog.capture`),
 * `.identify()`, `.group()`, and `.reset()`.
 */
export function createPostHogAdapter<
  TEvents extends Record<
    string,
    Record<string, unknown> | undefined
  > = DefaultPostHogEventMap,
  const TId extends string = 'posthog',
>(
  options: CreatePostHogAdapterOptions<TId> = {},
): PostHogAdapter<TEvents, TId> {
  const id = (options.id ?? 'posthog') as TId;

  let resolvedClient: PostHogClientLike | undefined = options.client;
  let loadingPromise: Promise<PostHogClientLike> | undefined;

  const ensureClient = async (): Promise<PostHogClientLike> => {
    if (resolvedClient) return resolvedClient;
    if (!loadingPromise) {
      loadingPromise = (async () => {
        if (options.loadClient) {
          resolvedClient = await options.loadClient();
          return resolvedClient;
        }
        const win =
          typeof window !== 'undefined'
            ? (window as unknown as { posthog?: PostHogClientLike })
            : undefined;
        if (win?.posthog) {
          resolvedClient = win.posthog;
          return resolvedClient;
        }
        throw new Error(
          `PostHog adapter "${id}" requires "client", "loadClient", or "window.posthog".`,
        );
      })();
    }
    return loadingPromise;
  };

  const deliver = (client: PostHogClientLike, message: PostHogMessage) => {
    switch (message.type) {
      case 'track':
        client.capture(message.eventName, message.params);
        break;
      case 'identify':
        client.identify?.(message.distinctId, message.properties);
        break;
      case 'group':
        client.group?.(message.groupType, message.groupKey, message.properties);
        break;
      case 'reset':
        client.reset?.();
        break;
    }
  };

  return createAdapter({
    id,
    methods: {
      track: (input: PostHogTrackInput<TEvents>): PostHogMessage => ({
        type: 'track',
        eventName: input.eventName,
        ...(input.params !== undefined
          ? { params: input.params as Record<string, unknown> }
          : {}),
      }),
      identify: (input: PostHogIdentifyInput): PostHogMessage => ({
        type: 'identify',
        distinctId: input.distinctId,
        ...(input.properties !== undefined
          ? { properties: input.properties }
          : {}),
      }),
      group: (input: PostHogGroupInput): PostHogMessage => ({
        type: 'group',
        groupType: input.groupType,
        groupKey: input.groupKey,
        ...(input.properties !== undefined
          ? { properties: input.properties }
          : {}),
      }),
      reset: (): PostHogMessage => ({ type: 'reset' }),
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

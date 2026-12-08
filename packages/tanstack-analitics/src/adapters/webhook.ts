import { createAdapter } from '../adapter';
import type {
  AnalyticsAdapterRuntime,
  AnalyticsServiceFragment,
} from '../types';

export type DefaultWebhookEventMap = Record<string, Record<string, unknown>>;

export type WebhookTrackInput<
  TEvents extends Record<
    string,
    Record<string, unknown> | undefined
  > = DefaultWebhookEventMap,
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

export interface WebhookMessage {
  readonly eventName: string;
  readonly params?: Record<string, unknown>;
}

export interface CreateWebhookAdapterOptions<TId extends string = 'webhook'> {
  /** Adapter key in `AnalyticsEvent` (defaults to `'webhook'`). */
  readonly id?: TId;
  /** Collector HTTP endpoint URL (e.g. ClickHouse / Kafka HTTP proxy / `/api/analytics`). */
  readonly endpoint: string;
  /**
   * Transport strategy:
   * - `'fetch'` (default): `fetch(endpoint, { method: 'POST', keepalive: true, headers })`
   * - `'beacon'`: `navigator.sendBeacon(endpoint, Blob)` with automatic fallback to `fetch`
   */
  readonly transport?: 'fetch' | 'beacon';
  /** Extra HTTP headers when using `'fetch'`. */
  readonly headers?: Record<string, string>;
  /** Optional envelope serializer before sending over HTTP. */
  readonly serialize?: (message: WebhookMessage) => unknown;
  /** Custom `fetch` implementation for tests. */
  readonly fetchFn?: typeof fetch;
}

export type WebhookAdapter<
  TEvents extends Record<
    string,
    Record<string, unknown> | undefined
  > = DefaultWebhookEventMap,
  TId extends string = 'webhook',
> = AnalyticsAdapterRuntime<TId, WebhookMessage> & {
  readonly track: (
    input: WebhookTrackInput<TEvents>,
  ) => AnalyticsServiceFragment<TId, WebhookMessage>;
};

/**
 * Creates a zero-SDK HTTP collector adapter (`fetch` with `keepalive: true` or `navigator.sendBeacon`)
 * for in-house analytics pipelines (Kafka, ClickHouse, Snowplow, custom backend endpoints).
 */
export function createWebhookAdapter<
  TEvents extends Record<
    string,
    Record<string, unknown> | undefined
  > = DefaultWebhookEventMap,
  const TId extends string = 'webhook',
>(options: CreateWebhookAdapterOptions<TId>): WebhookAdapter<TEvents, TId> {
  const id = (options.id ?? 'webhook') as TId;

  return createAdapter({
    id,
    methods: {
      track: (input: WebhookTrackInput<TEvents>): WebhookMessage => ({
        eventName: input.eventName,
        ...(input.params !== undefined
          ? { params: input.params as Record<string, unknown> }
          : {}),
      }),
    },
    send: async (message) => {
      const payload = options.serialize ? options.serialize(message) : message;
      const body = JSON.stringify(payload);

      if (
        options.transport === 'beacon' &&
        typeof navigator !== 'undefined' &&
        typeof navigator.sendBeacon === 'function'
      ) {
        const blob = new Blob([body], { type: 'application/json' });
        const queued = navigator.sendBeacon(options.endpoint, blob);
        if (queued) return;
      }

      const fetchImpl =
        options.fetchFn ??
        (typeof fetch === 'function' ? fetch : undefined);

      if (!fetchImpl) return;

      await fetchImpl(options.endpoint, {
        method: 'POST',
        keepalive: true,
        headers: {
          'content-type': 'application/json',
          ...options.headers,
        },
        body,
      });
    },
  });
}

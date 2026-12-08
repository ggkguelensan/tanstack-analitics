import type {
  AnalyticsAdapterRuntime,
  AnalyticsServiceFragment,
} from './types';

export type AdapterMethodsRecord<TMessage> = Record<
  string,
  (...args: any[]) => TMessage
>;

export type BuiltAdapterMethods<
  TId extends string,
  TMethods extends AdapterMethodsRecord<any>,
> = {
  readonly [K in keyof TMethods]: (
    ...args: Parameters<TMethods[K]>
  ) => AnalyticsServiceFragment<TId, ReturnType<TMethods[K]>>;
};

export type DefinedAnalyticsAdapter<
  TId extends string,
  TMessage,
  TMethods extends AdapterMethodsRecord<TMessage>,
> = AnalyticsAdapterRuntime<TId, TMessage> & BuiltAdapterMethods<TId, TMethods>;

export interface CreateAdapterOptions<
  TId extends string,
  TMessage,
  TMethods extends AdapterMethodsRecord<TMessage>,
> {
  /** Unique service identifier used as the spread property key in `AnalyticsEvent`. */
  readonly id: TId;
  /**
   * Pure declarative action builders exposed on the adapter object (`track`, `identify`, `revenue`, `ecommerce`, etc.).
   * Calling `adapter.track(...)` inside an event factory is 100% pure and returns `{ [adapter.id]: message }`.
   */
  readonly methods: TMethods;
  /** Runtime delivery handler (called only in browser after `hashKey` identity passes). */
  readonly send: (message: TMessage) => void | Promise<void>;
  /** Optional flush hook for tests or page unload. */
  readonly flush?: () => Promise<void>;
}

/**
 * Creates a declarative, method-based analytics adapter:
 *
 * ```ts
 * const custom = createAdapter({
 *   id: 'custom',
 *   methods: {
 *     track: (input: { eventName: string; params?: Record<string, unknown> }) => ({
 *       type: 'track' as const,
 *       ...input,
 *     }),
 *   },
 *   send: (msg) => navigator.sendBeacon('/analytics', JSON.stringify(msg)),
 * });
 *
 * // Pure inside event factories:
 * const createItemAdded = ({ payload, app }) => ({
 *   key: ['item_added', app.visitId, payload.id],
 *   ...custom.track({ eventName: 'item_added', params: { id: payload.id } }),
 * });
 * ```
 */
export function createAdapter<
  const TId extends string,
  TMessage,
  TMethods extends AdapterMethodsRecord<TMessage>,
>(
  options: CreateAdapterOptions<TId, TMessage, TMethods>,
): DefinedAnalyticsAdapter<TId, TMessage, TMethods> {
  const { id, methods, send, flush } = options;

  const builtMethods: Record<
    string,
    (...args: unknown[]) => AnalyticsServiceFragment<TId, TMessage>
  > = {};

  for (const methodName of Object.keys(methods)) {
    const formatter = methods[methodName]!;
    builtMethods[methodName] = (
      ...args: unknown[]
    ): AnalyticsServiceFragment<TId, TMessage> => {
      const message = formatter(...args);
      return {
        [id]: message,
      } as AnalyticsServiceFragment<TId, TMessage>;
    };
  }

  return {
    id,
    send,
    ...(flush ? { flush } : {}),
    ...(builtMethods as BuiltAdapterMethods<TId, TMethods>),
  };
}

/**
 * Type guard checking if an object is an `AnalyticsAdapterRuntime`.
 */
export function isAnalyticsAdapter(
  value: unknown,
): value is AnalyticsAdapterRuntime<string, unknown> {
  return (
    (typeof value === 'object' || typeof value === 'function') &&
    value !== null &&
    typeof (value as AnalyticsAdapterRuntime).id === 'string' &&
    typeof (value as AnalyticsAdapterRuntime).send === 'function'
  );
}

import { createAdapter } from '../adapter';
import type {
  AnalyticsAdapterRuntime,
  AnalyticsServiceFragment,
} from '../types';

export type DefaultConsoleEventMap = Record<string, Record<string, unknown>>;

export type ConsoleTrackInput<
  TEvents extends Record<
    string,
    Record<string, unknown> | undefined
  > = DefaultConsoleEventMap,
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

export interface ConsoleMessage {
  readonly eventName: string;
  readonly params?: Record<string, unknown>;
}

export interface CreateConsoleAdapterOptions<TId extends string = 'console'> {
  /** Adapter key in `AnalyticsEvent` (defaults to `'console'`). */
  readonly id?: TId;
  /** Log prefix (defaults to `'[analytics]'`). */
  readonly prefix?: string;
  /** Custom logger function (defaults to `console.info`). */
  readonly logger?: (label: string, payload: Record<string, unknown>) => void;
}

export type ConsoleAdapter<
  TEvents extends Record<
    string,
    Record<string, unknown> | undefined
  > = DefaultConsoleEventMap,
  TId extends string = 'console',
> = AnalyticsAdapterRuntime<TId, ConsoleMessage> & {
  readonly track: (
    input: ConsoleTrackInput<TEvents>,
  ) => AnalyticsServiceFragment<TId, ConsoleMessage>;
};

/**
 * Creates a lightweight development / e2e console logger adapter with `.track()`.
 */
export function createConsoleAdapter<
  TEvents extends Record<
    string,
    Record<string, unknown> | undefined
  > = DefaultConsoleEventMap,
  const TId extends string = 'console',
>(
  options: CreateConsoleAdapterOptions<TId> = {},
): ConsoleAdapter<TEvents, TId> {
  const id = (options.id ?? 'console') as TId;
  const prefix = options.prefix ?? '[analytics]';
  const log =
    options.logger ??
    ((label: string, payload: Record<string, unknown>) => {
      console.info(label, payload);
    });

  return createAdapter({
    id,
    methods: {
      track: (input: ConsoleTrackInput<TEvents>): ConsoleMessage => ({
        eventName: input.eventName,
        ...(input.params !== undefined
          ? { params: input.params as Record<string, unknown> }
          : {}),
      }),
    },
    send: (message) => {
      log(`${prefix} ${message.eventName}`, message.params ?? {});
    },
  });
}

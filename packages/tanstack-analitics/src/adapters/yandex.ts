import { createAdapter } from '../adapter';
import type {
  AnalyticsAdapterRuntime,
  AnalyticsServiceFragment,
} from '../types';

export type DefaultYandexGoalMap = Record<
  string,
  Record<string, unknown> | undefined
>;

export type YandexTrackInput<
  TGoals extends Record<
    string,
    Record<string, unknown> | undefined
  > = DefaultYandexGoalMap,
> = {
  [K in keyof TGoals & string]: undefined extends TGoals[K]
    ? {
        readonly eventName: K;
        readonly params?: TGoals[K];
      }
    : {
        readonly eventName: K;
        readonly params: TGoals[K];
      };
}[keyof TGoals & string];

export interface YandexHitInput {
  readonly url: string;
  readonly options?: {
    readonly title?: string;
    readonly referer?: string;
    readonly params?: Record<string, unknown>;
  };
}

export interface YandexUserParamsInput {
  readonly userId?: string | number;
  readonly params: Record<string, unknown>;
}

export interface YandexEcommerceInput {
  readonly ecommerce: Record<string, unknown>;
}

export type YandexMetrikaMessage =
  | {
      readonly type: 'reachGoal';
      readonly target: string;
      readonly params?: Record<string, unknown>;
    }
  | {
      readonly type: 'hit';
      readonly url: string;
      readonly options?: YandexHitInput['options'];
    }
  | {
      readonly type: 'userParams';
      readonly params: Record<string, unknown>;
    }
  | {
      readonly type: 'ecommerce';
      readonly ecommerce: Record<string, unknown>;
    };

export type YmFunction = (
  counterId: number,
  method: 'reachGoal' | 'hit' | 'userParams' | 'params',
  ...args: unknown[]
) => void;

export interface CreateYandexAdapterOptions<TId extends string = 'yandex'> {
  /** Adapter key in `AnalyticsEvent` (defaults to `'yandex'`). */
  readonly id?: TId;
  /** Yandex.Metrika counter ID. */
  readonly counterId: number;
  /** Optional custom `ym` function (defaults to `window.ym`). */
  readonly ym?: YmFunction;
  /** Optional dataLayer container name for ecommerce (defaults to `'dataLayer'`). */
  readonly dataLayerName?: string;
}

export type YandexAdapter<
  TGoals extends Record<
    string,
    Record<string, unknown> | undefined
  > = DefaultYandexGoalMap,
  TId extends string = 'yandex',
> = AnalyticsAdapterRuntime<TId, YandexMetrikaMessage> & {
  readonly track: (
    input: YandexTrackInput<TGoals>,
  ) => AnalyticsServiceFragment<TId, YandexMetrikaMessage>;
  readonly reachGoal: (
    input: YandexTrackInput<TGoals>,
  ) => AnalyticsServiceFragment<TId, YandexMetrikaMessage>;
  readonly hit: (
    input: YandexHitInput,
  ) => AnalyticsServiceFragment<TId, YandexMetrikaMessage>;
  readonly userParams: (
    input: YandexUserParamsInput,
  ) => AnalyticsServiceFragment<TId, YandexMetrikaMessage>;
  readonly ecommerce: (
    input: YandexEcommerceInput,
  ) => AnalyticsServiceFragment<TId, YandexMetrikaMessage>;
};

/**
 * Creates a strongly-typed Yandex.Metrika adapter with `.track()` (alias for `.reachGoal()`),
 * `.hit()`, `.userParams()`, and `.ecommerce()`.
 */
export function createYandexAdapter<
  TGoals extends Record<
    string,
    Record<string, unknown> | undefined
  > = DefaultYandexGoalMap,
  const TId extends string = 'yandex',
>(options: CreateYandexAdapterOptions<TId>): YandexAdapter<TGoals, TId> {
  const id = (options.id ?? 'yandex') as TId;
  const dataLayerKey = options.dataLayerName ?? 'dataLayer';

  const formatGoal = (
    input: YandexTrackInput<TGoals>,
  ): YandexMetrikaMessage => ({
    type: 'reachGoal',
    target: input.eventName,
    ...(input.params !== undefined
      ? { params: input.params as Record<string, unknown> }
      : {}),
  });

  return createAdapter({
    id,
    methods: {
      track: formatGoal,
      reachGoal: formatGoal,
      hit: (input: YandexHitInput): YandexMetrikaMessage => ({
        type: 'hit',
        url: input.url,
        ...(input.options !== undefined ? { options: input.options } : {}),
      }),
      userParams: (input: YandexUserParamsInput): YandexMetrikaMessage => ({
        type: 'userParams',
        params: {
          ...(input.userId !== undefined ? { UserID: input.userId } : {}),
          ...input.params,
        },
      }),
      ecommerce: (input: YandexEcommerceInput): YandexMetrikaMessage => ({
        type: 'ecommerce',
        ecommerce: input.ecommerce,
      }),
    },
    send: (message) => {
      const win =
        typeof window !== 'undefined'
          ? (window as unknown as Record<string, unknown> & { ym?: YmFunction })
          : undefined;

      const ym = options.ym ?? win?.ym;

      switch (message.type) {
        case 'reachGoal': {
          if (typeof ym === 'function') {
            if (message.params !== undefined) {
              ym(options.counterId, 'reachGoal', message.target, message.params);
            } else {
              ym(options.counterId, 'reachGoal', message.target);
            }
          }
          break;
        }
        case 'hit': {
          if (typeof ym === 'function') {
            if (message.options !== undefined) {
              ym(options.counterId, 'hit', message.url, message.options);
            } else {
              ym(options.counterId, 'hit', message.url);
            }
          }
          break;
        }
        case 'userParams': {
          if (typeof ym === 'function') {
            ym(options.counterId, 'userParams', message.params);
          }
          break;
        }
        case 'ecommerce': {
          if (win) {
            const layer = (win[dataLayerKey] as unknown[] | undefined) ?? [];
            win[dataLayerKey] = layer;
            layer.push({ ecommerce: message.ecommerce });
          }
          break;
        }
      }
    },
  });
}

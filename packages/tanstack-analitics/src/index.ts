export {
  createAdapter,
  isAnalyticsAdapter,
  type AdapterMethodsRecord,
  type BuiltAdapterMethods,
  type CreateAdapterOptions,
  type DefinedAnalyticsAdapter,
} from './adapter';

export {
  connectAnalytics,
  createAnalytics,
  createAnalyticsRegistry,
  createAnalyticsScope,
  createModelRuntime,
  defaultAnalyticsRegistry,
  defineAnalyticsConnection,
  type AnalyticsConnection,
  type AnalyticsModelRuntime,
  type AnalyticsRegistry,
  type CreateAnalyticsScopeOptions,
} from './connection';

export { EventIdentityRegistry, serializeIdentityKey } from './dedupe';

export {
  createFact,
  defineScopedStore,
  fromStore,
  isScopedStore,
  isTanStackStore,
  resolveDomainSnapshot,
} from './facts';

export type {
  AnalyticsAdapter,
  AnalyticsAdapterError,
  AnalyticsAdapterRuntime,
  AnalyticsEvent,
  AnalyticsEventContext,
  AnalyticsEventFactory,
  AnalyticsEventKey,
  AnalyticsReportResult,
  AnalyticsReportStatus,
  AnalyticsScope,
  AnalyticsServiceFragment,
  BaseAnalyticsAppContext,
  DomainReader,
  DomainReaderSource,
  DomainReadersMap,
  Fact,
  FactPayload,
  InferDomainFromReaders,
  InferDomainReaderValue,
  QueryClientLike,
  ScopedStore,
} from './types';

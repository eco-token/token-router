// Config
export { parseConfig, resolveEnvVars, DEFAULT_MODELS } from './config/schema.js'
export type {
  EcoTokenConfig,
  Tier,
  Provider,
  Thresholds,
  ModelMap,
  FallbackConfig,
  DashboardConfig,
  MetricsConfig,
} from './config/schema.js'

// Classifier
export { classify } from './classifier/heuristic.js'
export type {
  Message,
  ClassifierInput,
  ClassificationResult,
  SignalBreakdown,
} from './classifier/heuristic.js'

// Providers
export { AnthropicAdapter, OpenAIAdapter, OllamaAdapter, createAdapter } from './providers/adapters.js'
export type {
  ProviderAdapter,
  RouteRequest,
  RouteResponse,
  TokenUsage,
  CostEstimate,
} from './providers/adapters.js'

// Router
export { Router, computeSavings } from './router/router.js'
export type { RouterRequest, RouterResult, SavingsEstimate } from './router/router.js'

// Metrics
export { MetricsRecorder } from './metrics/recorder.js'
export type { MetricRecord, SessionSummary } from './metrics/recorder.js'

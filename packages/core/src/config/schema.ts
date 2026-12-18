import { z } from 'zod'

// ─── Model Tiers ─────────────────────────────────────────────────────────────

export const TierSchema = z.enum(['small', 'medium', 'large'])
export type Tier = z.infer<typeof TierSchema>

export const ProviderSchema = z.enum(['anthropic', 'openai', 'ollama'])
export type Provider = z.infer<typeof ProviderSchema>

// ─── Thresholds ───────────────────────────────────────────────────────────────

export const ThresholdsSchema = z.object({
  /** Queries scoring below this go to the small model. Default: 0.35 */
  small: z.number().min(0).max(1).default(0.35),
  /** Queries scoring below this go to the medium model. Default: 0.65 */
  medium: z.number().min(0).max(1).default(0.65),
})
export type Thresholds = z.infer<typeof ThresholdsSchema>

// ─── Model Maps ───────────────────────────────────────────────────────────────

export const ModelMapSchema = z.object({
  small: z.string(),
  medium: z.string(),
  large: z.string(),
})
export type ModelMap = z.infer<typeof ModelMapSchema>

export const DEFAULT_MODELS: Record<Provider, ModelMap> = {
  anthropic: {
    small: 'claude-haiku-4-5-20251001',
    medium: 'claude-sonnet-4-6',
    large: 'claude-opus-4-6',
  },
  openai: {
    small: 'gpt-4o-mini',
    medium: 'gpt-4o',
    large: 'gpt-4-turbo',
  },
  ollama: {
    small: 'llama3.2:1b',
    medium: 'llama3.2:8b',
    large: 'llama3.1:70b',
  },
}

// ─── Fallback Config ──────────────────────────────────────────────────────────

export const FallbackConfigSchema = z.object({
  /** Escalate to next tier on API error. Default: true */
  escalateOnError: z.boolean().default(true),
  /** Escalate to next tier if response exceeds this ms. Default: 10000 */
  escalateOnTimeoutMs: z.number().positive().default(10_000),
  /** Max escalation attempts before failing. Default: 2 */
  maxEscalations: z.number().int().min(0).max(2).default(2),
})
export type FallbackConfig = z.infer<typeof FallbackConfigSchema>

// ─── Dashboard Config ─────────────────────────────────────────────────────────

export const DashboardConfigSchema = z.object({
  enabled: z.boolean().default(true),
  port: z.number().int().min(1024).max(65535).default(3456),
  host: z.string().default('localhost'),
})
export type DashboardConfig = z.infer<typeof DashboardConfigSchema>

// ─── Metrics Config ───────────────────────────────────────────────────────────

export const MetricsConfigSchema = z.object({
  /** Persist metrics to SQLite. Default: true */
  persist: z.boolean().default(true),
  /** Days to retain metrics. Default: 30 */
  retentionDays: z.number().int().positive().default(30),
  /** Path to SQLite file. Default: ~/.eco-token/metrics.db */
  dbPath: z.string().optional(),
})
export type MetricsConfig = z.infer<typeof MetricsConfigSchema>

// ─── Root Config ──────────────────────────────────────────────────────────────

export const EcoTokenConfigSchema = z.object({
  provider: ProviderSchema.default('anthropic'),
  /** API key — can use ${ENV_VAR} syntax */
  apiKey: z.string().min(1),
  /** Base URL override (useful for proxies / Ollama) */
  baseUrl: z.string().url().optional(),
  thresholds: ThresholdsSchema.default({}),
  models: ModelMapSchema.optional(),
  fallback: FallbackConfigSchema.default({}),
  dashboard: DashboardConfigSchema.default({}),
  metrics: MetricsConfigSchema.default({}),
})

export type EcoTokenConfig = z.infer<typeof EcoTokenConfigSchema>

// ─── Config Loader ────────────────────────────────────────────────────────────

/**
 * Resolves ${ENV_VAR} placeholders in config string values.
 */
export function resolveEnvVars(config: Record<string, unknown>): Record<string, unknown> {
  const resolved: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(config)) {
    if (typeof value === 'string') {
      resolved[key] = value.replace(/\$\{([^}]+)\}/g, (_, varName: string) => {
        return process.env[varName] ?? ''
      })
    } else if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
      resolved[key] = resolveEnvVars(value as Record<string, unknown>)
    } else {
      resolved[key] = value
    }
  }
  return resolved
}

/**
 * Parse and validate a raw config object, resolving env vars.
 */
export function parseConfig(raw: unknown): EcoTokenConfig {
  const resolved = resolveEnvVars(raw as Record<string, unknown>)
  const result = EcoTokenConfigSchema.safeParse(resolved)
  if (!result.success) {
    const issues = result.error.issues.map(i => `  • ${i.path.join('.')}: ${i.message}`).join('\n')
    throw new Error(`eco-token config validation failed:\n${issues}`)
  }
  return result.data
}

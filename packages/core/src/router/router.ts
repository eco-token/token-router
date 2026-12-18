import { classify } from '../classifier/heuristic.js'
import type { ClassificationResult, Message } from '../classifier/heuristic.js'
import type { ProviderAdapter, RouteResponse, CostEstimate, TokenUsage } from '../providers/adapters.js'
import type { EcoTokenConfig, Tier } from '../config/schema.js'

// ─── Types ────────────────────────────────────────────────────────────────────

export interface RouterRequest {
  messages: Message[]
  systemPrompt?: string
  maxTokens?: number
  temperature?: number
  /** Force a specific tier, bypassing the classifier */
  forceTier?: Tier
}

export interface RouterResult {
  response: RouteResponse
  classification: ClassificationResult
  cost: CostEstimate
  /** How many times the router escalated due to error/timeout */
  escalations: number
  /** The model that ultimately responded */
  resolvedModel: string
}

export interface SavingsEstimate {
  /** What this call would have cost on the large model */
  fullCost: CostEstimate
  /** What this call actually cost */
  actualCost: CostEstimate
  /** Dollar amount saved */
  savedUSD: number
  /** Percentage saved (0–100) */
  savedPct: number
}

// ─── Router ───────────────────────────────────────────────────────────────────

export class Router {
  private readonly adapter: ProviderAdapter
  private readonly config: EcoTokenConfig

  constructor(adapter: ProviderAdapter, config: EcoTokenConfig) {
    this.adapter = adapter
    this.config = config
  }

  async route(request: RouterRequest): Promise<RouterResult> {
    // 1. Classify complexity
    const classification = request.forceTier
      ? this.forcedClassification(request.forceTier)
      : classify(
          { messages: request.messages, systemPrompt: request.systemPrompt },
          this.config.thresholds
        )

    // 2. Attempt call with escalation on failure
    let tier = classification.tier
    let escalations = 0
    let lastError: Error | null = null

    while (escalations <= this.config.fallback.maxEscalations) {
      const model = this.adapter.models[tier]

      try {
        const response = await this.callWithTimeout(
          { ...request, model },
          this.config.fallback.escalateOnTimeoutMs
        )

        const cost = this.adapter.estimateCost(response.usage, model)

        return {
          response,
          classification: { ...classification, tier },
          cost,
          escalations,
          resolvedModel: model,
        }
      } catch (err) {
        lastError = err instanceof Error ? err : new Error(String(err))

        if (!this.config.fallback.escalateOnError) throw lastError

        const nextTier = escalateTier(tier)
        if (!nextTier) break

        console.warn(
          `[eco-token] ${tier} model failed (${lastError.message}), escalating to ${nextTier}`
        )
        tier = nextTier
        escalations++
      }
    }

    throw lastError ?? new Error('[eco-token] All tiers exhausted')
  }

  /**
   * Estimate how much was saved vs. always using the large model.
   */
  estimateSavings(result: RouterResult): SavingsEstimate {
    const largeModel = this.adapter.models.large
    const fullCost = this.adapter.estimateCost(result.response.usage, largeModel)
    const actualCost = result.cost
    const savedUSD = Math.max(0, fullCost.totalCost - actualCost.totalCost)
    const savedPct = fullCost.totalCost > 0
      ? Math.round((savedUSD / fullCost.totalCost) * 100)
      : 0

    return { fullCost, actualCost, savedUSD, savedPct }
  }

  // ─── Private ───────────────────────────────────────────────────────────────

  private async callWithTimeout(
    request: RouterRequest & { model: string },
    timeoutMs: number
  ): Promise<RouteResponse> {
    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error(`Request timed out after ${timeoutMs}ms`)), timeoutMs)
    )

    return Promise.race([
      this.adapter.call({
        messages: request.messages,
        systemPrompt: request.systemPrompt,
        model: request.model,
        maxTokens: request.maxTokens,
        temperature: request.temperature,
      }),
      timeoutPromise,
    ])
  }

  private forcedClassification(tier: Tier): ClassificationResult {
    const scoreMap: Record<Tier, number> = { small: 0.1, medium: 0.5, large: 0.8 }
    return {
      score: scoreMap[tier],
      tier,
      signals: {
        tokenCount: 0,
        tokenCountScore: 0,
        keywordScore: 0,
        codeBlockScore: 0,
        questionComplexityScore: 0,
        conversationDepthScore: 0,
      },
    }
  }
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function escalateTier(tier: Tier): Tier | null {
  if (tier === 'small') return 'medium'
  if (tier === 'medium') return 'large'
  return null
}

/**
 * Convenience: compute cost savings between two TokenUsage + model pairs.
 * Useful for reporting.
 */
export function computeSavings(
  usage: TokenUsage,
  actualModel: string,
  baselineModel: string,
  adapter: ProviderAdapter
): SavingsEstimate {
  const fullCost = adapter.estimateCost(usage, baselineModel)
  const actualCost = adapter.estimateCost(usage, actualModel)
  const savedUSD = Math.max(0, fullCost.totalCost - actualCost.totalCost)
  const savedPct = fullCost.totalCost > 0
    ? Math.round((savedUSD / fullCost.totalCost) * 100)
    : 0
  return { fullCost, actualCost, savedUSD, savedPct }
}

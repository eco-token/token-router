import type { RouterResult, SavingsEstimate } from '../router/router.js'
import type { Tier } from '../config/schema.js'

// ─── Types ────────────────────────────────────────────────────────────────────

export interface MetricRecord {
  id: string
  timestamp: number
  messagePreview: string
  score: number
  tier: Tier
  resolvedModel: string
  escalations: number
  inputTokens: number
  outputTokens: number
  actualCostUSD: number
  fullCostUSD: number
  savedUSD: number
  savedPct: number
  latencyMs: number
}

export interface SessionSummary {
  totalCalls: number
  totalInputTokens: number
  totalOutputTokens: number
  totalActualCostUSD: number
  totalFullCostUSD: number
  totalSavedUSD: number
  avgSavedPct: number
  tierDistribution: Record<Tier, number>
  avgLatencyMs: number
}

// ─── In-Memory Metrics Store ──────────────────────────────────────────────────
// v0.1: in-memory only. v0.2 will add SQLite persistence.

export class MetricsRecorder {
  private records: MetricRecord[] = []
  private idCounter = 0

  record(result: RouterResult, savings: SavingsEstimate, messagePreview: string): MetricRecord {
    const record: MetricRecord = {
      id: `rec_${++this.idCounter}_${Date.now()}`,
      timestamp: Date.now(),
      messagePreview: messagePreview.slice(0, 120).replace(/\n/g, ' '),
      score: result.classification.score,
      tier: result.classification.tier,
      resolvedModel: result.resolvedModel,
      escalations: result.escalations,
      inputTokens: result.response.usage.inputTokens,
      outputTokens: result.response.usage.outputTokens,
      actualCostUSD: savings.actualCost.totalCost,
      fullCostUSD: savings.fullCost.totalCost,
      savedUSD: savings.savedUSD,
      savedPct: savings.savedPct,
      latencyMs: result.response.latencyMs,
    }

    this.records.push(record)
    return record
  }

  getRecent(limit = 50): MetricRecord[] {
    return this.records.slice(-limit).reverse()
  }

  getSummary(): SessionSummary {
    if (this.records.length === 0) {
      return {
        totalCalls: 0,
        totalInputTokens: 0,
        totalOutputTokens: 0,
        totalActualCostUSD: 0,
        totalFullCostUSD: 0,
        totalSavedUSD: 0,
        avgSavedPct: 0,
        tierDistribution: { small: 0, medium: 0, large: 0 },
        avgLatencyMs: 0,
      }
    }

    const tierDistribution: Record<Tier, number> = { small: 0, medium: 0, large: 0 }

    let totalInputTokens = 0
    let totalOutputTokens = 0
    let totalActualCostUSD = 0
    let totalFullCostUSD = 0
    let totalSavedUSD = 0
    let totalSavedPct = 0
    let totalLatencyMs = 0

    for (const r of this.records) {
      tierDistribution[r.tier]++
      totalInputTokens += r.inputTokens
      totalOutputTokens += r.outputTokens
      totalActualCostUSD += r.actualCostUSD
      totalFullCostUSD += r.fullCostUSD
      totalSavedUSD += r.savedUSD
      totalSavedPct += r.savedPct
      totalLatencyMs += r.latencyMs
    }

    return {
      totalCalls: this.records.length,
      totalInputTokens,
      totalOutputTokens,
      totalActualCostUSD,
      totalFullCostUSD,
      totalSavedUSD,
      avgSavedPct: Math.round(totalSavedPct / this.records.length),
      tierDistribution,
      avgLatencyMs: Math.round(totalLatencyMs / this.records.length),
    }
  }

  clear(): void {
    this.records = []
  }
}

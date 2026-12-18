import type { Tier, Thresholds } from '../config/schema.js'

// ─── Types ────────────────────────────────────────────────────────────────────

export interface Message {
  role: 'user' | 'assistant' | 'system'
  content: string
}

export interface ClassifierInput {
  messages: Message[]
  systemPrompt?: string
}

export interface ClassificationResult {
  score: number        // 0.0 – 1.0
  tier: Tier
  signals: SignalBreakdown
}

export interface SignalBreakdown {
  tokenCount: number
  tokenCountScore: number
  keywordScore: number
  codeBlockScore: number
  questionComplexityScore: number
  conversationDepthScore: number
}

// ─── Keyword Signals ──────────────────────────────────────────────────────────

/** High-complexity keywords that suggest deep reasoning is needed */
const COMPLEX_KEYWORDS = [
  // Architecture & design
  'architect', 'design', 'refactor', 'best practice',
  // Debugging & analysis
  'debug', 'diagnose', 'root cause', 'trace', 'error',
  // Multi-step reasoning
  'step by step', 'compare', 'pros and cons', 'trade-off',
  'analyze', 'evaluate', 'critique', 'plan', 'strategy', 'comprehensive', 'detail', 'in-depth',
  // Code complexity
  'algorithm', 'complexity', 'optimize', 'implement',
  // Large scope tasks
  'migrate', 'integrate', 
  // Security
  'vulnerability', 'exploit', 'secure', 'harden', 'attack vector', 'security', 'authentication', 'authorization'
]

/** Medium-complexity keywords */
const MEDIUM_KEYWORDS = [
  'review', 'suggest', 'improve', 'fix', 'update', 'change', 'modify', 'scan', 'think', 'code', 'program', 'develop'
]

// ─── Scoring Helpers ──────────────────────────────────────────────────────────

/** Estimate token count (rough: 1 token ≈ 4 chars) */
function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4)
}

/** Score based on total token count in the conversation */
function scoreTokenCount(tokenCount: number): number {
  if (tokenCount < 100) return 0.0
  if (tokenCount < 300) return 0.2
  if (tokenCount < 600) return 0.4
  if (tokenCount < 1200) return 0.65
  if (tokenCount < 2500) return 0.8
  return 1.0
}

/** Score based on presence of complexity keywords */
function scoreKeywords(text: string): number {
  const lower = text.toLowerCase()

  let complexHits = 0
  for (const kw of COMPLEX_KEYWORDS) {
    if (lower.includes(kw)) complexHits++
  }

  let mediumHits = 0
  for (const kw of MEDIUM_KEYWORDS) {
    if (lower.includes(kw)) mediumHits++
  }

  if (complexHits >= 3) return 1.0
  if (complexHits === 2) return 0.85
  if (complexHits === 1) return 0.65
  if (mediumHits >= 2) return 0.4
  if (mediumHits === 1) return 0.25
  return 0.0
}

/** Score based on presence and quantity of code blocks */
function scoreCodeBlocks(text: string): number {
  const matches = text.match(/```[\s\S]*?```/g)
  if (!matches) return 0.0
  if (matches.length === 1) return 0.4
  if (matches.length <= 3) return 0.65
  return 0.9
}

/** Score based on question structure (multi-part, nested questions) */
function scoreQuestionComplexity(text: string): number {
  const questionMarks = (text.match(/\?/g) ?? []).length
  const hasMultipleSentences = text.split(/[.!?]+/).filter(s => s.trim().length > 10).length > 3

  if (questionMarks >= 4) return 0.9
  if (questionMarks >= 2) return 0.6
  if (hasMultipleSentences) return 0.4
  return 0.0
}

/** Score based on conversation depth (turn count) */
function scoreConversationDepth(messages: Message[]): number {
  const turns = messages.filter(m => m.role !== 'system').length
  if (turns <= 2) return 0.0
  if (turns <= 5) return 0.2
  if (turns <= 10) return 0.4
  if (turns <= 20) return 0.6
  return 0.8
}

// ─── Weights ──────────────────────────────────────────────────────────────────

const WEIGHTS = {
  tokenCount: 0.25,
  keywords: 0.25,
  questionComplexity: 0.20,
  codeBlocks: 0.15,
  conversationDepth: 0.15,
} as const

// ─── Main Classifier ──────────────────────────────────────────────────────────

/**
 * Scores a conversation for complexity using heuristic signals.
 * Returns a score 0.0–1.0 and the resolved tier.
 *
 * No API call required — pure local computation.
 */
export function classify(input: ClassifierInput, thresholds: Thresholds): ClassificationResult {
  const allText = input.messages.map(m => m.content).join('\n')
  const tokenCount = estimateTokens(allText)

  const tokenCountScore = scoreTokenCount(tokenCount)
  const keywordScore = scoreKeywords(allText)
  const codeBlockScore = scoreCodeBlocks(allText)
  const questionComplexityScore = scoreQuestionComplexity(allText)
  const conversationDepthScore = scoreConversationDepth(input.messages)

  const score =
    tokenCountScore * WEIGHTS.tokenCount +
    keywordScore * WEIGHTS.keywords +
    questionComplexityScore * WEIGHTS.questionComplexity +
    codeBlockScore * WEIGHTS.codeBlocks +
    conversationDepthScore * WEIGHTS.conversationDepth

  const tier = resolveTier(score, thresholds)

  return {
    score: Math.round(score * 1000) / 1000,
    tier,
    signals: {
      tokenCount,
      tokenCountScore,
      keywordScore,
      codeBlockScore,
      questionComplexityScore,
      conversationDepthScore,
    },
  }
}

function resolveTier(score: number, thresholds: Thresholds): Tier {
  if (score < thresholds.small) return 'small'
  if (score < thresholds.medium) return 'medium'
  return 'large'
}

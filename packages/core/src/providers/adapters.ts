import type { ModelMap } from '../config/schema.js'
import type { Message } from '../classifier/heuristic.js'

// ─── Types ────────────────────────────────────────────────────────────────────

export interface RouteRequest {
  messages: Message[]
  systemPrompt?: string
  model: string
  maxTokens?: number
  temperature?: number
}

export interface TokenUsage {
  inputTokens: number
  outputTokens: number
  cacheReadTokens?: number
  cacheWriteTokens?: number
}

export interface RouteResponse {
  content: string
  model: string
  usage: TokenUsage
  latencyMs: number
}

export interface CostEstimate {
  inputCost: number
  outputCost: number
  totalCost: number
  currency: 'USD'
}

export interface ProviderAdapter {
  readonly name: string
  readonly models: ModelMap
  call(request: RouteRequest): Promise<RouteResponse>
  estimateCost(usage: TokenUsage, model: string): CostEstimate
}

// ─── Cost Tables (per 1M tokens, USD) ────────────────────────────────────────

const ANTHROPIC_COSTS: Record<string, { input: number; output: number }> = {
  'claude-haiku-4-5-20251001': { input: 0.80, output: 4.00 },
  'claude-sonnet-4-6':         { input: 3.00, output: 15.00 },
  'claude-opus-4-6':           { input: 15.00, output: 75.00 },
}

const OPENAI_COSTS: Record<string, { input: number; output: number }> = {
  'gpt-4o-mini':   { input: 0.15, output: 0.60 },
  'gpt-4o':        { input: 2.50, output: 10.00 },
  'gpt-4-turbo':   { input: 10.00, output: 30.00 },
}

function calcCost(
  usage: TokenUsage,
  model: string,
  table: Record<string, { input: number; output: number }>
): CostEstimate {
  const rates = table[model] ?? { input: 0, output: 0 }
  const inputCost = (usage.inputTokens / 1_000_000) * rates.input
  const outputCost = (usage.outputTokens / 1_000_000) * rates.output
  return {
    inputCost,
    outputCost,
    totalCost: inputCost + outputCost,
    currency: 'USD',
  }
}

// ─── Anthropic Adapter ────────────────────────────────────────────────────────

export interface AnthropicAdapterOptions {
  apiKey: string
  baseUrl?: string
  models?: ModelMap
}

export class AnthropicAdapter implements ProviderAdapter {
  readonly name = 'anthropic'
  readonly models: ModelMap

  private readonly apiKey: string
  private readonly baseUrl: string

  constructor(options: AnthropicAdapterOptions) {
    this.apiKey = options.apiKey
    this.baseUrl = options.baseUrl ?? 'https://api.anthropic.com'
    this.models = options.models ?? {
      small: 'claude-haiku-4-5-20251001',
      medium: 'claude-sonnet-4-6',
      large: 'claude-opus-4-6',
    }
  }

  async call(request: RouteRequest): Promise<RouteResponse> {
    const start = Date.now()

    const body: Record<string, unknown> = {
      model: request.model,
      max_tokens: request.maxTokens ?? 4096,
      messages: request.messages.map(m => ({
        role: m.role === 'system' ? 'user' : m.role,
        content: m.content,
      })),
    }

    if (request.systemPrompt) {
      body.system = request.systemPrompt
    }

    if (request.temperature !== undefined) {
      body.temperature = request.temperature
    }

    const response = await fetch(`${this.baseUrl}/v1/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': this.apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify(body),
    })

    if (!response.ok) {
      const error = await response.text()
      throw new Error(`Anthropic API error ${response.status}: ${error}`)
    }

    const data = await response.json() as AnthropicResponse
    const latencyMs = Date.now() - start

    const content = data.content
      .filter((b): b is AnthropicTextBlock => b.type === 'text')
      .map(b => b.text)
      .join('')

    return {
      content,
      model: data.model,
      usage: {
        inputTokens: data.usage.input_tokens,
        outputTokens: data.usage.output_tokens,
        cacheReadTokens: data.usage.cache_read_input_tokens,
        cacheWriteTokens: data.usage.cache_creation_input_tokens,
      },
      latencyMs,
    }
  }

  estimateCost(usage: TokenUsage, model: string): CostEstimate {
    return calcCost(usage, model, ANTHROPIC_COSTS)
  }
}

// ─── OpenAI Adapter ───────────────────────────────────────────────────────────

export interface OpenAIAdapterOptions {
  apiKey: string
  baseUrl?: string
  models?: ModelMap
}

export class OpenAIAdapter implements ProviderAdapter {
  readonly name = 'openai'
  readonly models: ModelMap

  private readonly apiKey: string
  private readonly baseUrl: string

  constructor(options: OpenAIAdapterOptions) {
    this.apiKey = options.apiKey
    this.baseUrl = options.baseUrl ?? 'https://api.openai.com'
    this.models = options.models ?? {
      small: 'gpt-4o-mini',
      medium: 'gpt-4o',
      large: 'gpt-4-turbo',
    }
  }

  async call(request: RouteRequest): Promise<RouteResponse> {
    const start = Date.now()

    const messages: Array<{ role: string; content: string }> = []

    if (request.systemPrompt) {
      messages.push({ role: 'system', content: request.systemPrompt })
    }

    for (const m of request.messages) {
      messages.push({ role: m.role, content: m.content })
    }

    const response = await fetch(`${this.baseUrl}/v1/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: request.model,
        max_tokens: request.maxTokens ?? 4096,
        messages,
        temperature: request.temperature,
      }),
    })

    if (!response.ok) {
      const error = await response.text()
      throw new Error(`OpenAI API error ${response.status}: ${error}`)
    }

    const data = await response.json() as OpenAIResponse
    const latencyMs = Date.now() - start

    return {
      content: data.choices[0]?.message?.content ?? '',
      model: data.model,
      usage: {
        inputTokens: data.usage.prompt_tokens,
        outputTokens: data.usage.completion_tokens,
      },
      latencyMs,
    }
  }

  estimateCost(usage: TokenUsage, model: string): CostEstimate {
    return calcCost(usage, model, OPENAI_COSTS)
  }
}

// ─── Ollama Adapter ───────────────────────────────────────────────────────────

export class OllamaAdapter implements ProviderAdapter {
  readonly name = 'ollama'
  readonly models: ModelMap

  private readonly baseUrl: string

  constructor(options: { baseUrl?: string; models?: ModelMap }) {
    this.baseUrl = options.baseUrl ?? 'http://localhost:11434'
    this.models = options.models ?? {
      small: 'llama3.2:1b',
      medium: 'llama3.2:8b',
      large: 'llama3.1:70b',
    }
  }

  async call(request: RouteRequest): Promise<RouteResponse> {
    const start = Date.now()

    const messages: Array<{ role: string; content: string }> = []
    if (request.systemPrompt) {
      messages.push({ role: 'system', content: request.systemPrompt })
    }
    for (const m of request.messages) {
      messages.push({ role: m.role, content: m.content })
    }

    const response = await fetch(`${this.baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: request.model,
        messages,
        stream: false,
      }),
    })

    if (!response.ok) {
      const error = await response.text()
      throw new Error(`Ollama API error ${response.status}: ${error}`)
    }

    const data = await response.json() as OllamaResponse
    const latencyMs = Date.now() - start

    return {
      content: data.message.content,
      model: request.model,
      usage: {
        inputTokens: data.prompt_eval_count ?? 0,
        outputTokens: data.eval_count ?? 0,
      },
      latencyMs,
    }
  }

  // Ollama is free (local) — cost is always zero
  estimateCost(_usage: TokenUsage, _model: string): CostEstimate {
    return { inputCost: 0, outputCost: 0, totalCost: 0, currency: 'USD' }
  }
}

// ─── Provider Factory ─────────────────────────────────────────────────────────

export function createAdapter(
  provider: 'anthropic' | 'openai' | 'ollama',
  options: { apiKey?: string; baseUrl?: string; models?: ModelMap }
): ProviderAdapter {
  switch (provider) {
    case 'anthropic':
      if (!options.apiKey) throw new Error('Anthropic adapter requires an apiKey')
      return new AnthropicAdapter({ apiKey: options.apiKey, baseUrl: options.baseUrl, models: options.models })
    case 'openai':
      if (!options.apiKey) throw new Error('OpenAI adapter requires an apiKey')
      return new OpenAIAdapter({ apiKey: options.apiKey, baseUrl: options.baseUrl, models: options.models })
    case 'ollama':
      return new OllamaAdapter({ baseUrl: options.baseUrl, models: options.models })
  }
}

// ─── Response Type Stubs ──────────────────────────────────────────────────────

interface AnthropicTextBlock { type: 'text'; text: string }
interface AnthropicResponse {
  model: string
  content: Array<{ type: string } & Partial<AnthropicTextBlock>>
  usage: {
    input_tokens: number
    output_tokens: number
    cache_read_input_tokens?: number
    cache_creation_input_tokens?: number
  }
}

interface OpenAIResponse {
  model: string
  choices: Array<{ message: { content: string } }>
  usage: { prompt_tokens: number; completion_tokens: number }
}

interface OllamaResponse {
  message: { content: string }
  prompt_eval_count?: number
  eval_count?: number
}

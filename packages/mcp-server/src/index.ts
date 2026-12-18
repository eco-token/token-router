#!/usr/bin/env node
import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js'
import { z } from 'zod'
import {
  parseConfig,
  createAdapter,
  Router,
  MetricsRecorder,
} from '@eco-token/core'
import type { Message } from '@eco-token/core'
import { loadConfig } from './config-loader.js'

// ─── Bootstrap ────────────────────────────────────────────────────────────────

const rawConfig = await loadConfig()
const config = parseConfig(rawConfig)
const adapter = createAdapter(config.provider, {
  apiKey: config.apiKey,
  baseUrl: config.baseUrl,
  models: config.models,
})
const router = new Router(adapter, config)
const metrics = new MetricsRecorder()

// ─── MCP Server ───────────────────────────────────────────────────────────────

const server = new Server(
  { name: 'token-router', version: '0.1.0' },
  { capabilities: { tools: {} } }
)

// ─── Tool Definitions ─────────────────────────────────────────────────────────

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    {
      name: 'route_message',
      description:
        'Route a message through the eco-token tier system. Automatically selects the cheapest AI model capable of handling the request. Use this instead of calling your AI provider directly.',
      inputSchema: {
        type: 'object',
        properties: {
          messages: {
            type: 'array',
            description: 'Conversation messages',
            items: {
              type: 'object',
              properties: {
                role: { type: 'string', enum: ['user', 'assistant', 'system'] },
                content: { type: 'string' },
              },
              required: ['role', 'content'],
            },
          },
          system_prompt: {
            type: 'string',
            description: 'Optional system prompt',
          },
          max_tokens: {
            type: 'number',
            description: 'Maximum tokens in response. Default: 4096',
          },
          force_tier: {
            type: 'string',
            enum: ['small', 'medium', 'large'],
            description: 'Override automatic tier selection (for debugging)',
          },
        },
        required: ['messages'],
      },
    },
    {
      name: 'get_routing_stats',
      description:
        'Get token savings statistics for the current session. Shows total calls, tokens saved, cost saved, and tier distribution.',
      inputSchema: {
        type: 'object',
        properties: {
          recent: {
            type: 'number',
            description: 'Include N most recent routing decisions. Default: 10',
          },
        },
      },
    },
    {
      name: 'update_thresholds',
      description:
        'Adjust the complexity score thresholds that determine which model tier is used. Lower the small threshold to route more queries to fast/cheap models.',
      inputSchema: {
        type: 'object',
        properties: {
          small: {
            type: 'number',
            description: 'Score below which queries go to the small model (0.0–1.0). Default: 0.35',
          },
          medium: {
            type: 'number',
            description: 'Score below which queries go to the medium model (0.0–1.0). Default: 0.65',
          },
        },
      },
    },
    {
      name: 'get_config',
      description: 'Return the current token-router configuration (API keys are redacted).',
      inputSchema: { type: 'object', properties: {} },
    },
  ],
}))

// ─── Tool Handlers ────────────────────────────────────────────────────────────

const RouteMessageInput = z.object({
  messages: z.array(z.object({ role: z.enum(['user', 'assistant', 'system']), content: z.string() })),
  system_prompt: z.string().optional(),
  max_tokens: z.number().optional(),
  force_tier: z.enum(['small', 'medium', 'large']).optional(),
})

server.setRequestHandler(CallToolRequestSchema, async req => {
  const { name, arguments: args } = req.params

  switch (name) {
    case 'route_message': {
      const input = RouteMessageInput.parse(args)

      const result = await router.route({
        messages: input.messages as Message[],
        systemPrompt: input.system_prompt,
        maxTokens: input.max_tokens,
        forceTier: input.force_tier,
      })

      const savings = router.estimateSavings(result)
      const preview = input.messages.at(-1)?.content ?? ''
      metrics.record(result, savings, preview)

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              content: result.response.content,
              model: result.resolvedModel,
              tier: result.classification.tier,
              complexity_score: result.classification.score,
              tokens: {
                input: result.response.usage.inputTokens,
                output: result.response.usage.outputTokens,
              },
              cost_usd: savings.actualCost.totalCost.toFixed(6),
              saved_usd: savings.savedUSD.toFixed(6),
              saved_pct: savings.savedPct,
              latency_ms: result.response.latencyMs,
            }, null, 2),
          },
        ],
      }
    }

    case 'get_routing_stats': {
      const input = z.object({ recent: z.number().optional() }).parse(args ?? {})
      const summary = metrics.getSummary()
      const recent = metrics.getRecent(input.recent ?? 10)

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({ summary, recent }, null, 2),
          },
        ],
      }
    }

    case 'update_thresholds': {
      const input = z.object({
        small: z.number().min(0).max(1).optional(),
        medium: z.number().min(0).max(1).optional(),
      }).parse(args ?? {})

      if (input.small !== undefined) config.thresholds.small = input.small
      if (input.medium !== undefined) config.thresholds.medium = input.medium

      return {
        content: [
          {
            type: 'text',
            text: `Thresholds updated: small=${config.thresholds.small}, medium=${config.thresholds.medium}`,
          },
        ],
      }
    }

    case 'get_config': {
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              provider: config.provider,
              apiKey: '***redacted***',
              thresholds: config.thresholds,
              models: adapter.models,
              fallback: config.fallback,
              dashboard: config.dashboard,
            }, null, 2),
          },
        ],
      }
    }

    default:
      throw new Error(`Unknown tool: ${name}`)
  }
})

// ─── Start ────────────────────────────────────────────────────────────────────

const transport = new StdioServerTransport()
await server.connect(transport)
console.error('[eco-token] token-router MCP server running')

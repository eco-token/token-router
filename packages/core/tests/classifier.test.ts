import { describe, it, expect } from 'vitest'
import { classify } from '../src/classifier/heuristic.js'
import type { Thresholds } from '../src/config/schema.js'

const defaultThresholds: Thresholds = { small: 0.35, medium: 0.65 }

describe('classify()', () => {
  it('routes a simple greeting to small tier', () => {
    const result = classify(
      { messages: [{ role: 'user', content: 'Hello, how are you?' }] },
      defaultThresholds
    )
    expect(result.tier).toBe('small')
    expect(result.score).toBeLessThan(0.35)
  })

  it('routes a complex debugging request to large tier', () => {
    const result = classify(
      {
        messages: [{
          role: 'user',
          content: `I have a race condition in my async TypeScript code. Can you debug this, 
          analyze the root cause, and refactor the entire authentication module to fix it?
          Here is the code:\n\`\`\`typescript\nconst data = await fetch(url)\n\`\`\``
        }]
      },
      defaultThresholds
    )
    expect(result.tier).toBe('large')
    expect(result.score).toBeGreaterThan(0.65)
  })

  it('routes a summarization request to medium tier', () => {
    const result = classify(
      {
        messages: [{
          role: 'user',
          content: 'Can you explain how JWT authentication works and suggest some improvements for my current setup?'
        }]
      },
      defaultThresholds
    )
    expect(result.tier).toBe('medium')
  })

  it('escalates tier based on conversation depth', () => {
    const messages = Array.from({ length: 12 }, (_, i) => ({
      role: (i % 2 === 0 ? 'user' : 'assistant') as 'user' | 'assistant',
      content: 'Short message',
    }))
    const result = classify({ messages }, defaultThresholds)
    // Deep conversations should score higher
    expect(result.signals.conversationDepthScore).toBeGreaterThan(0)
  })

  it('detects code blocks and raises score', () => {
    const withCode = classify(
      { messages: [{ role: 'user', content: 'Fix this:\n```js\nconst x = 1\n```' }] },
      defaultThresholds
    )
    const withoutCode = classify(
      { messages: [{ role: 'user', content: 'Fix this: const x = 1' }] },
      defaultThresholds
    )
    expect(withCode.signals.codeBlockScore).toBeGreaterThan(withoutCode.signals.codeBlockScore)
  })

  it('respects custom thresholds', () => {
    const strictThresholds: Thresholds = { small: 0.1, medium: 0.2 }
    const result = classify(
      { messages: [{ role: 'user', content: 'Hello' }] },
      strictThresholds
    )
    // With very tight thresholds, even simple messages go to large
    expect(result.tier).toBe('large')
  })

  it('returns score between 0 and 1', () => {
    const result = classify(
      { messages: [{ role: 'user', content: 'test' }] },
      defaultThresholds
    )
    expect(result.score).toBeGreaterThanOrEqual(0)
    expect(result.score).toBeLessThanOrEqual(1)
  })
})

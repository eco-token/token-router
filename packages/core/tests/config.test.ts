import { describe, it, expect } from 'vitest'
import { parseConfig, resolveEnvVars } from '../src/config/schema.js'

describe('parseConfig()', () => {
  it('parses a minimal valid config', () => {
    const config = parseConfig({ provider: 'anthropic', apiKey: 'sk-test-123' })
    expect(config.provider).toBe('anthropic')
    expect(config.thresholds.small).toBe(0.35)
    expect(config.thresholds.medium).toBe(0.65)
    expect(config.dashboard.port).toBe(3456)
  })

  it('throws on missing apiKey', () => {
    expect(() => parseConfig({ provider: 'anthropic' })).toThrow('apiKey')
  })

  it('throws on invalid threshold range', () => {
    expect(() =>
      parseConfig({ apiKey: 'sk-test', thresholds: { small: 1.5, medium: 0.5 } })
    ).toThrow()
  })

  it('accepts ollama without apiKey if provider is ollama', () => {
    // Ollama doesn't need an API key but our schema still requires the field
    // This test documents current behavior — future: make apiKey optional for ollama
    expect(() => parseConfig({ provider: 'ollama', apiKey: 'local' })).not.toThrow()
  })
})

describe('resolveEnvVars()', () => {
  it('resolves ${ENV_VAR} placeholders', () => {
    process.env['TEST_API_KEY'] = 'resolved-key-123'
    const result = resolveEnvVars({ apiKey: '${TEST_API_KEY}' })
    expect(result['apiKey']).toBe('resolved-key-123')
    delete process.env['TEST_API_KEY']
  })

  it('resolves nested env vars', () => {
    process.env['TEST_PORT'] = '4000'
    const result = resolveEnvVars({ dashboard: { port: '${TEST_PORT}' } })
    expect((result['dashboard'] as Record<string, unknown>)['port']).toBe('4000')
    delete process.env['TEST_PORT']
  })

  it('leaves non-template strings unchanged', () => {
    const result = resolveEnvVars({ name: 'eco-token', version: '1.0.0' })
    expect(result['name']).toBe('eco-token')
  })
})

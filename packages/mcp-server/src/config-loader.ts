import { readFile } from 'fs/promises'
import { existsSync } from 'fs'
import { join } from 'path'
import { homedir } from 'os'

const CONFIG_SEARCH_PATHS = [
  process.env['ECO_TOKEN_CONFIG'],
  './eco-token.config.json',
  './config.json',
  join(homedir(), '.eco-token', 'config.json'),
].filter(Boolean) as string[]

/**
 * Load config from the first found config file, falling back to
 * environment variables for a zero-file quick-start.
 */
export async function loadConfig(): Promise<Record<string, unknown>> {
  // Try config files first
  for (const configPath of CONFIG_SEARCH_PATHS) {
    if (existsSync(configPath)) {
      const raw = await readFile(configPath, 'utf-8')
      try {
        console.error(`[eco-token] Loaded config from ${configPath}`)
        return JSON.parse(raw) as Record<string, unknown>
      } catch {
        throw new Error(`[eco-token] Failed to parse config at ${configPath}`)
      }
    }
  }

  // Fall back to environment variables
  const provider = process.env['ECO_TOKEN_PROVIDER'] ?? 'anthropic'
  const apiKey =
    process.env['ECO_TOKEN_API_KEY'] ??
    process.env['ANTHROPIC_API_KEY'] ??
    process.env['OPENAI_API_KEY'] ??
    ''

  if (!apiKey) {
    throw new Error(
      '[eco-token] No config file found and no API key in environment.\n' +
      'Run: npx token-router init\n' +
      'Or set ECO_TOKEN_API_KEY (or ANTHROPIC_API_KEY / OPENAI_API_KEY)'
    )
  }

  console.error(`[eco-token] No config file found — using environment variables (provider: ${provider})`)

  return { provider, apiKey }
}

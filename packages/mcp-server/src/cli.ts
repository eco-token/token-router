#!/usr/bin/env node
/**
 * eco-token init wizard
 * Guides the user through setup and outputs their MCP config snippet.
 * Run: npx token-router init
 */
import { createInterface } from 'readline'
import { writeFile, mkdir } from 'fs/promises'
import { existsSync } from 'fs'
import { join } from 'path'
import { homedir } from 'os'

const rl = createInterface({ input: process.stdin, output: process.stdout })
const ask = (q: string): Promise<string> =>
  new Promise(resolve => rl.question(q, resolve))

const RESET = '\x1b[0m'
const GREEN = '\x1b[32m'
const CYAN = '\x1b[36m'
const BOLD = '\x1b[1m'
const DIM = '\x1b[2m'

function log(msg: string): void { process.stdout.write(msg + '\n') }
function green(s: string): string { return `${GREEN}${s}${RESET}` }
function cyan(s: string): string { return `${CYAN}${s}${RESET}` }
function bold(s: string): string { return `${BOLD}${s}${RESET}` }
function dim(s: string): string { return `${DIM}${s}${RESET}` }

async function main(): Promise<void> {
  log('')
  log(bold('🌿 eco-token — token-router setup wizard'))
  log(dim('   AI agents that don\'t cost the earth'))
  log('')

  // 1. Provider
  log('Which AI provider do you use?')
  log('  1) Anthropic (Claude) ' + dim('[recommended]'))
  log('  2) OpenAI (GPT)')
  log('  3) Ollama (local models, free)')
  log('')
  const providerChoice = (await ask('Enter 1, 2, or 3 [1]: ')).trim() || '1'
  const providerMap: Record<string, string> = { '1': 'anthropic', '2': 'openai', '3': 'ollama' }
  const provider = providerMap[providerChoice] ?? 'anthropic'

  // 2. API Key
  let apiKey = ''
  if (provider !== 'ollama') {
    log('')
    const envVar = provider === 'anthropic' ? 'ANTHROPIC_API_KEY' : 'OPENAI_API_KEY'
    const existing = process.env[envVar]
    if (existing) {
      log(green(`✓ Found ${envVar} in your environment — using it automatically`))
      apiKey = `\${${envVar}}`
    } else {
      log(`Paste your ${provider === 'anthropic' ? 'Anthropic' : 'OpenAI'} API key:`)
      log(dim('  (It will be stored in ~/.eco-token/config.json)'))
      apiKey = (await ask('API key: ')).trim()
      if (!apiKey) {
        log('\n⚠️  No API key provided. You can add it later to ~/.eco-token/config.json')
        apiKey = 'YOUR_API_KEY_HERE'
      }
    }
  }

  // 3. Thresholds (show sensible defaults, let them skip)
  log('')
  log('Routing thresholds (complexity score 0.0–1.0):')
  log(dim('  Scores below the small threshold → fast cheap model'))
  log(dim('  Scores between thresholds → medium model'))
  log(dim('  Scores above medium threshold → powerful model'))
  log('')
  const smallRaw = (await ask('Small model threshold [0.35]: ')).trim() || '0.35'
  const mediumRaw = (await ask('Medium model threshold [0.65]: ')).trim() || '0.65'

  const config = {
    provider,
    ...(provider !== 'ollama' && { apiKey }),
    thresholds: {
      small: parseFloat(smallRaw),
      medium: parseFloat(mediumRaw),
    },
    dashboard: { enabled: true, port: 3456 },
    metrics: { persist: true, retentionDays: 30 },
  }

  // 4. Write config
  const configDir = join(homedir(), '.eco-token')
  if (!existsSync(configDir)) await mkdir(configDir, { recursive: true })
  const configPath = join(configDir, 'config.json')
  await writeFile(configPath, JSON.stringify(config, null, 2))
  log('')
  log(green(`✓ Config saved to ${configPath}`))

  // 5. Output MCP snippet
  log('')
  log(bold('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━'))
  log(bold('  Add this to your MCP config:'))
  log(bold('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━'))
  log('')
  log(cyan('  Claude Code / Cursor / Windsurf (.mcp.json):'))
  log('')
  log('  {')
  log('    "mcpServers": {')
  log('      "token-router": {')
  log('        "command": "npx",')
  log('        "args": ["-y", "@eco-token/mcp-server"]')
  log('      }')
  log('    }')
  log('  }')
  log('')
  log(bold('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━'))
  log('')
  log(green('✓ Setup complete! 🌿'))
  log('')
  log('  Your agents will now automatically route messages')
  log('  to the cheapest capable model.')
  log('')
  log(dim('  Dashboard: http://localhost:3456 (when server is running)'))
  log(dim('  Docs:      https://github.com/eco-token/token-router'))
  log('')

  rl.close()
}

main().catch(err => {
  console.error('Setup failed:', err)
  process.exit(1)
})

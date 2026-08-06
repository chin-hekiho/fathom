import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { PRESET_PROVIDERS, getProviderPreset } from './providers.js'

export interface McpServerConfig {
  name: string
  command: string
  args?: string[]
  env?: Record<string, string>
}

export type ThinkingMode = 'enabled' | 'disabled'

export interface ProviderConfig {
  apiKey?: string
  baseUrl?: string
}

export interface FathomConfig {
  provider?: string
  apiKey?: string
  baseUrl?: string
  model?: string
  thinking?: ThinkingMode
  reasoningEffort?: string
  mcpServers?: McpServerConfig[]
  providers?: Record<string, ProviderConfig>
}

const CONFIG_DIR = join(homedir(), '.fathom')
const CONFIG_PATH = join(CONFIG_DIR, 'config.json')

export function readConfig(): FathomConfig {
  if (!existsSync(CONFIG_PATH)) return {}
  try {
    return JSON.parse(readFileSync(CONFIG_PATH, 'utf-8'))
  } catch {
    return {}
  }
}

export function writeConfig(config: FathomConfig): void {
  if (!existsSync(CONFIG_DIR)) mkdirSync(CONFIG_DIR, { recursive: true })
  writeFileSync(CONFIG_PATH, JSON.stringify(config, null, 2), 'utf-8')
}

export function resolveConfig(): FathomConfig & { provider: string; baseUrl: string; model: string } {
  const stored = readConfig()
  const providerId = process.env.FATHOM_PROVIDER || stored.provider || 'deepseek'
  const preset = getProviderPreset(providerId)

  const providerStore = stored.providers?.[providerId] ?? {}

  let apiKey =
    process.env.FATHOM_API_KEY ||
    (preset?.envApiKeyName ? process.env[preset.envApiKeyName] : undefined) ||
    providerStore.apiKey

  if (!apiKey && providerId === 'deepseek') {
    apiKey = process.env.DEEPSEEK_API_KEY
  }

  if (!apiKey) {
    apiKey = process.env.OPENAI_API_KEY || stored.apiKey
  }

  if (providerId === 'ollama' && !apiKey) {
    apiKey = 'ollama'
  }

  const baseUrl =
    process.env.FATHOM_BASE_URL ||
    process.env.DEEPSEEK_BASE_URL ||
    providerStore.baseUrl ||
    stored.baseUrl ||
    preset?.baseUrl ||
    PRESET_PROVIDERS.deepseek.baseUrl

  const model =
    process.env.FATHOM_MODEL ||
    process.env.DEEPSEEK_MODEL ||
    stored.model ||
    preset?.defaultModel ||
    PRESET_PROVIDERS.deepseek.defaultModel

  return {
    ...stored,
    provider: providerId,
    apiKey,
    baseUrl,
    model,
    thinking: (process.env.DEEPSEEK_THINKING as ThinkingMode) || stored.thinking,
    reasoningEffort: process.env.DEEPSEEK_REASONING_EFFORT || stored.reasoningEffort,
    mcpServers: stored.mcpServers || [],
  }
}

export { CONFIG_DIR, CONFIG_PATH }


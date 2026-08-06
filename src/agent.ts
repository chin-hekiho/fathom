import OpenAI from 'openai'
import type {
  ChatCompletionCreateParamsNonStreaming,
  ChatCompletionMessageParam,
  ChatCompletionTool,
} from 'openai/resources/index.js'
import chalk from 'chalk'
import { createInterface } from 'node:readline/promises'
import { stdin, stdout } from 'node:process'
import type { FathomConfig, ThinkingMode } from './config.js'
import { PRESET_PROVIDERS, getProviderPreset } from './providers.js'
import { McpManager } from './mcpClient.js'

const SYSTEM_PROMPT = `You are Fathom, a terminal coding assistant. You can call the provided tools \
(exposed via MCP servers) to read/write files, run commands, and inspect the project. Be concise. \
Prefer taking action via tools over describing what you would do.`

interface Session {
  provider: string
  model: string
  thinking?: ThinkingMode
  reasoningEffort?: string
  supportsThinking?: boolean
}

export async function runAgentRepl(
  config: FathomConfig & { provider: string; baseUrl: string; model: string },
): Promise<void> {
  const preset = getProviderPreset(config.provider)

  if (!config.apiKey) {
    console.log(chalk.red(`No API key configured for provider "${config.provider}".`))
    if (preset?.envApiKeyName) {
      console.log(`Set it in config: ` + chalk.cyan(`fathom config --api-key sk-xxx`))
      console.log(`or export ` + chalk.cyan(preset.envApiKeyName) + ` in your shell.`)
    }
    process.exitCode = 1
    return
  }

  const client = new OpenAI({ apiKey: config.apiKey, baseURL: config.baseUrl })

  const mcp = new McpManager()
  if (config.mcpServers?.length) {
    console.log(chalk.dim(`Connecting to ${config.mcpServers.length} MCP server(s)...`))
    for (const server of config.mcpServers) {
      try {
        await mcp.connectOne(server)
        console.log(chalk.dim(`  ✓ ${server.name}`))
      } catch (err) {
        console.log(chalk.yellow(`  ✗ ${server.name}: ${(err as Error).message}`))
      }
    }
  }

  const tools: ChatCompletionTool[] = mcp.toOpenAiTools()
  const messages: ChatCompletionMessageParam[] = [{ role: 'system', content: SYSTEM_PROMPT }]
  const session: Session = {
    provider: config.provider,
    model: config.model,
    thinking: config.thinking,
    reasoningEffort: config.reasoningEffort,
    supportsThinking: preset?.supportsThinking ?? (config.provider === 'deepseek'),
  }

  console.log(chalk.blue.bold(`\nFathom — AI agent (${session.provider}: ${session.model})`))
  console.log(
    chalk.dim(
      `${tools.length} tool(s) available. Type "exit" to quit, "/model [name|list]" to switch/list models, ` +
        `"/thinking [enabled|disabled]" to toggle reasoning.\n`,
    ),
  )

  const rl = createInterface({ input: stdin, output: stdout })

  try {
    while (true) {
      const userInput = await rl.question(chalk.green('› '))
      const trimmed = userInput.trim()
      if (['exit', 'quit', ':q'].includes(trimmed.toLowerCase())) break
      if (!trimmed) continue

      if (handleSlashCommand(trimmed, session)) continue

      messages.push({ role: 'user', content: userInput })
      await runTurn(client, session, messages, tools, mcp)
    }
  } finally {
    rl.close()
    await mcp.closeAll()
  }
}

function handleSlashCommand(trimmed: string, session: Session): boolean {
  const [cmd, ...rest] = trimmed.split(' ')
  const arg = rest.join(' ').trim()

  if (cmd === '/model') {
    if (!arg) {
      console.log(chalk.dim(`Current provider: ${session.provider}`))
      console.log(chalk.dim(`Current model:    ${session.model}`))
    } else if (arg === 'list') {
      console.log(chalk.bold('\nAvailable Preset Free Models by Provider:'))
      for (const p of Object.values(PRESET_PROVIDERS)) {
        console.log(chalk.cyan(`\nProvider: ${p.name} (${p.id})`))
        for (const m of p.freeModels) {
          console.log(`  - ${m}`)
        }
      }
      console.log(chalk.dim('\nUsage: /model <provider>:<model> or /model <model>\n'))
    } else {
      if (arg.includes(':')) {
        const [prov, mod] = arg.split(':')
        session.provider = prov
        session.model = mod
        const p = getProviderPreset(prov)
        session.supportsThinking = p?.supportsThinking ?? (prov === 'deepseek')
        console.log(chalk.dim(`Switched to provider "${prov}" and model "${mod}"`))
      } else {
        session.model = arg
        console.log(chalk.dim(`Switched model to: ${session.model}`))
      }
    }
    return true
  }

  if (cmd === '/thinking') {
    if (!arg) {
      console.log(chalk.dim(`Thinking mode: ${session.thinking ?? 'enabled (default)'}`))
    } else if (arg === 'enabled' || arg === 'disabled') {
      session.thinking = arg
      console.log(chalk.dim(`Thinking mode set to: ${arg}`))
    } else {
      console.log(chalk.yellow('Usage: /thinking [enabled|disabled]'))
    }
    return true
  }

  if (cmd === '/effort') {
    if (!arg) console.log(chalk.dim(`Reasoning effort: ${session.reasoningEffort ?? 'high (default)'}`))
    else {
      session.reasoningEffort = arg
      console.log(chalk.dim(`Reasoning effort set to: ${arg}`))
    }
    return true
  }

  return false
}

async function runTurn(
  client: OpenAI,
  session: Session,
  messages: ChatCompletionMessageParam[],
  tools: ChatCompletionTool[],
  mcp: McpManager,
): Promise<void> {
  for (let step = 0; step < 20; step++) {
    const extra: { reasoning_effort?: string; thinking?: { type: ThinkingMode } } = {}
    if (session.supportsThinking) {
      if (session.reasoningEffort) extra.reasoning_effort = session.reasoningEffort
      if (session.thinking) extra.thinking = { type: session.thinking }
    }

    const params = {
      model: session.model,
      messages,
      tools: tools.length ? tools : undefined,
      ...extra,
    } as unknown as ChatCompletionCreateParamsNonStreaming

    const response = await client.chat.completions.create(params)

    const choice = response.choices[0]
    const message = choice.message as typeof choice.message & { reasoning_content?: string }
    messages.push(message)

    if (message.reasoning_content) {
      console.log(chalk.gray(message.reasoning_content))
    }
    if (message.content) {
      console.log(chalk.white(message.content))
    }

    if (!message.tool_calls?.length) return

    for (const call of message.tool_calls) {
      const args = safeParseJson(call.function.arguments)
      console.log(chalk.dim(`  → ${call.function.name}(${call.function.arguments})`))
      const result = await mcp.callTool(call.function.name, args)
      messages.push({
        role: 'tool',
        tool_call_id: call.id,
        content: result,
      })
    }
  }

  console.log(chalk.yellow('  (stopped after 20 tool-call steps)'))
}

function safeParseJson(raw: string): Record<string, unknown> {
  try {
    return JSON.parse(raw)
  } catch {
    return {}
  }
}


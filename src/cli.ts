#!/usr/bin/env node
import { Command } from 'commander'
import chalk from 'chalk'
import { readConfig, writeConfig, resolveConfig, CONFIG_PATH } from './config.js'
import { PRESET_PROVIDERS, getProviderPreset } from './providers.js'
import { runAgentRepl } from './agent.js'

const program = new Command()

program.name('fathom').description('Terminal AI coding agent powered by DeepSeek & multiple free providers, speaking MCP.').version('0.1.0')

program
  .command('chat', { isDefault: true })
  .description('Start an interactive chat session')
  .option('-p, --provider <provider>', 'override the provider for this session (e.g. openrouter, groq, siliconflow, ollama, deepseek, gemini)')
  .option('-m, --model <model>', 'override the model for this session')
  .option('-t, --thinking <mode>', 'override thinking mode for this session (enabled|disabled)')
  .option('-e, --effort <level>', 'override reasoning effort for this session (e.g. high, max)')
  .action(async (opts) => {
    if (opts.provider) process.env.FATHOM_PROVIDER = opts.provider
    if (opts.model) process.env.FATHOM_MODEL = opts.model

    const cfg = resolveConfig()
    if (opts.thinking) cfg.thinking = opts.thinking
    if (opts.effort) cfg.reasoningEffort = opts.effort
    await runAgentRepl(cfg)
  })

program
  .command('models')
  .description('List preset free models and available providers')
  .action(() => {
    console.log(chalk.bold.blue('\nAvailable Provider Presets & Free Models:\n'))
    for (const p of Object.values(PRESET_PROVIDERS)) {
      console.log(chalk.cyan.bold(`${p.name} (id: ${p.id})`))
      console.log(`  Base URL: ${p.baseUrl}`)
      if (p.envApiKeyName) console.log(`  Env Key:  ${p.envApiKeyName}`)
      console.log(`  Free Models:`)
      for (const m of p.freeModels) {
        console.log(`    - ${m}`)
      }
      console.log()
    }
  })

const config = program.command('config').description('View or update configuration')

config
  .command('show')
  .description('Print current configuration')
  .action(() => {
    const c = resolveConfig()
    const preset = getProviderPreset(c.provider)
    console.log(`Config file:      ${CONFIG_PATH}`)
    console.log(`Provider:         ${c.provider} (${preset?.name ?? 'custom'})`)
    console.log(`API key:          ${c.apiKey ? c.apiKey.slice(0, 8) + '...' : chalk.red('not set')}`)
    console.log(`Base URL:         ${c.baseUrl}`)
    console.log(`Model:            ${c.model}`)
    console.log(`Thinking:         ${c.thinking ?? 'enabled (default)'}`)
    console.log(`Reasoning effort: ${c.reasoningEffort ?? 'high (default)'}`)
    console.log(`MCP servers:      ${c.mcpServers?.length ?? 0}`)
  })

config
  .option('-p, --provider <provider>', 'set default provider (e.g. openrouter, groq, siliconflow, ollama, deepseek, gemini)')
  .option('--api-key <key>', 'set API key for current provider')
  .option('--model <model>', 'set default model')
  .option('--thinking <mode>', 'set default thinking mode (enabled|disabled)')
  .option('--reasoning-effort <level>', 'set default reasoning effort (e.g. high, max)')
  .option('--base-url <url>', 'set custom API base URL')
  .action((opts) => {
    if (!opts.provider && !opts.apiKey && !opts.model && !opts.thinking && !opts.reasoningEffort && !opts.baseUrl) {
      config.outputHelp()
      return
    }
    const current = readConfig()
    if (opts.provider) current.provider = opts.provider
    if (opts.model) current.model = opts.model
    if (opts.thinking) current.thinking = opts.thinking
    if (opts.reasoningEffort) current.reasoningEffort = opts.reasoningEffort

    const activeProvider = opts.provider || current.provider || 'deepseek'
    if (opts.apiKey || opts.baseUrl) {
      current.providers = current.providers ?? {}
      current.providers[activeProvider] = current.providers[activeProvider] ?? {}
      if (opts.apiKey) {
        current.apiKey = opts.apiKey
        current.providers[activeProvider].apiKey = opts.apiKey
      }
      if (opts.baseUrl) {
        current.baseUrl = opts.baseUrl
        current.providers[activeProvider].baseUrl = opts.baseUrl
      }
    }

    writeConfig(current)
    console.log(chalk.green('Configuration saved.'))
  })

program
  .command('mcp-add <name> <command> [args...]')
  .description('Register an MCP server to connect to on startup (stdio transport). Put flags for the server command after --, e.g. fathom mcp-add fs -- npx -y @modelcontextprotocol/server-filesystem /tmp')
  .allowUnknownOption()
  .allowExcessArguments()
  .action((name, command, args) => {
    const current = readConfig()
    current.mcpServers = current.mcpServers ?? []
    current.mcpServers = current.mcpServers.filter((s) => s.name !== name)
    current.mcpServers.push({ name, command, args })
    writeConfig(current)
    console.log(chalk.green(`MCP server "${name}" registered.`))
  })

program
  .command('mcp-list')
  .description('List registered MCP servers')
  .action(() => {
    const current = readConfig()
    if (!current.mcpServers?.length) {
      console.log('No MCP servers registered. Add one with: fathom mcp-add <name> <command> [args...]')
      return
    }
    for (const s of current.mcpServers) {
      console.log(`  ${chalk.cyan(s.name)}  ${s.command} ${(s.args ?? []).join(' ')}`)
    }
  })

program
  .command('mcp-remove <name>')
  .description('Remove a registered MCP server')
  .action((name) => {
    const current = readConfig()
    current.mcpServers = (current.mcpServers ?? []).filter((s) => s.name !== name)
    writeConfig(current)
    console.log(chalk.green(`MCP server "${name}" removed.`))
  })

program.parseAsync(process.argv)


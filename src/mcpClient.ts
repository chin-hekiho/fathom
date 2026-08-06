import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import type { McpServerConfig } from './config.js'

interface ConnectedServer {
  name: string
  client: Client
}

export interface FathomTool {
  serverName: string
  toolName: string
  description?: string
  inputSchema: Record<string, unknown>
}

export class McpManager {
  private servers: ConnectedServer[] = []
  private tools: FathomTool[] = []

  async connectAll(configs: McpServerConfig[]): Promise<void> {
    for (const cfg of configs) {
      await this.connectOne(cfg)
    }
  }

  async connectOne(cfg: McpServerConfig): Promise<void> {
    const transport = new StdioClientTransport({
      command: cfg.command,
      args: cfg.args ?? [],
      env: { ...processEnv(), ...(cfg.env ?? {}) },
    })
    const client = new Client({ name: 'fathom', version: '0.1.0' }, { capabilities: {} })
    await client.connect(transport)
    this.servers.push({ name: cfg.name, client })

    const { tools } = await client.listTools()
    for (const tool of tools) {
      this.tools.push({
        serverName: cfg.name,
        toolName: tool.name,
        description: tool.description,
        inputSchema: (tool.inputSchema as Record<string, unknown>) ?? { type: 'object', properties: {} },
      })
    }
  }

  listTools(): FathomTool[] {
    return this.tools
  }

  toOpenAiTools(): Array<{ type: 'function'; function: { name: string; description: string; parameters: Record<string, unknown> } }> {
    return this.tools.map((t) => ({
      type: 'function',
      function: {
        name: qualifiedName(t.serverName, t.toolName),
        description: t.description ?? '',
        parameters: t.inputSchema,
      },
    }))
  }

  async callTool(qualified: string, args: Record<string, unknown>): Promise<string> {
    const { serverName, toolName } = splitQualifiedName(qualified)
    const server = this.servers.find((s) => s.name === serverName)
    if (!server) return `Error: no connected MCP server named "${serverName}"`

    const result = await server.client.callTool({ name: toolName, arguments: args })
    const content = result.content as Array<{ type: string; text?: string }> | undefined
    if (!content) return JSON.stringify(result)
    return content
      .map((block) => (block.type === 'text' ? block.text ?? '' : `[${block.type} content omitted]`))
      .join('\n')
  }

  async closeAll(): Promise<void> {
    await Promise.all(this.servers.map((s) => s.client.close()))
  }
}

function qualifiedName(serverName: string, toolName: string): string {
  return `${serverName}__${toolName}`.replace(/[^a-zA-Z0-9_-]/g, '_')
}

function splitQualifiedName(qualified: string): { serverName: string; toolName: string } {
  const idx = qualified.indexOf('__')
  if (idx === -1) return { serverName: '', toolName: qualified }
  return { serverName: qualified.slice(0, idx), toolName: qualified.slice(idx + 2) }
}

function processEnv(): Record<string, string> {
  const env: Record<string, string> = {}
  for (const [k, v] of Object.entries(process.env)) {
    if (v !== undefined) env[k] = v
  }
  return env
}

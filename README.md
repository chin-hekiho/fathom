# Fathom

A small terminal AI coding agent powered by DeepSeek & multiple free AI providers. LLMs do the reasoning, [MCP](https://modelcontextprotocol.io) servers give it tools (filesystem, git, shell, whatever you connect).

This is original code — a thin agent loop over OpenAI-compatible chat-completions APIs and the official `@modelcontextprotocol/sdk` client.

## Install

```bash
cd fathom
npm install
npm link   # optional: makes `fathom` available globally
```

## Configure

```bash
# DeepSeek (Default)
fathom config --provider deepseek --api-key sk-xxx
fathom config --model deepseek-v4-flash

# Or switch to a Free Model Provider (e.g. OpenRouter, Groq, SiliconFlow, Ollama, Gemini)
fathom config --provider openrouter --api-key sk-or-v1-xxx --model google/gemini-2.5-flash:free
fathom config --provider groq --api-key gsk_xxx --model qwen-2.5-coder-32b
fathom config --provider ollama --model qwen2.5-coder:14b  # No API Key needed!

fathom config show
fathom models      # list built-in free model presets across providers
```

Or use environment variables: `FATHOM_PROVIDER`, `FATHOM_MODEL`, `OPENROUTER_API_KEY`, `GROQ_API_KEY`, `SILICONFLOW_API_KEY`, `DEEPSEEK_API_KEY`, `DEEPSEEK_BASE_URL`.

Config is stored in `~/.fathom/config.json`.

### Models & Providers

Supported providers include:
- `deepseek` (DeepSeek Official): `deepseek-v4-flash`, `deepseek-v4-pro`
- `openrouter` (OpenRouter Free Tier): `google/gemini-2.5-flash:free`, `qwen/qwen-2.5-coder-32b-instruct:free`, `meta-llama/llama-3.3-70b-instruct:free`
- `groq` (Groq Cloud): `qwen-2.5-coder-32b`, `llama-3.3-70b-versatile`
- `siliconflow` (SiliconFlow / 硅基流动): `Qwen/Qwen2.5-Coder-32B-Instruct`, `deepseek-ai/DeepSeek-V3`
- `ollama` (Local / Offline): `qwen2.5-coder:14b`, `llama3.3:70b`
- `gemini` (Google Gemini AI Studio): `gemini-2.5-flash`

You can switch models or providers mid-session without editing config:

```
› /model list                              # list preset free models
› /model groq:qwen-2.5-coder-32b           # switch provider and model
› /model openrouter:google/gemini-2.5-flash:free
› /thinking disabled                       # toggle thinking mode (for DeepSeek)
```

Or override for a single run: `fathom chat -p groq -m qwen-2.5-coder-32b`.

## Connect MCP servers (tools)

Register any MCP server that speaks stdio transport. Put the server's own flags after `--`:

```bash
fathom mcp-add fs -- npx -y @modelcontextprotocol/server-filesystem /path/to/project
fathom mcp-add git -- npx -y @modelcontextprotocol/server-git --repository /path/to/project

fathom mcp-list
fathom mcp-remove fs
```

Every registered server is connected on startup and its tools are exposed to the model via function calling.

## Run

```bash
fathom            # same as `fathom chat`
```

Type a message, the model replies and can call tools; type `exit` to quit.

## How it works

- `src/providers.ts` — defines preset providers (OpenRouter, Groq, SiliconFlow, Ollama, Gemini, DeepSeek) and their free models.
- `src/config.ts` — reads/writes `~/.fathom/config.json`, resolves active provider and environment variables.
- `src/mcpClient.ts` — connects to configured MCP servers over stdio, lists their tools, and converts MCP tool schemas into OpenAI-style function definitions.
- `src/agent.ts` — the REPL: sends conversation + tool definitions to the LLM endpoint via OpenAI SDK, handles MCP tool calls recursively.
- `src/cli.ts` — command-line interface (`chat`, `models`, `config`, `mcp-add`, `mcp-list`, `mcp-remove`).

## Notes

- Only stdio-transport MCP servers are supported for now (the vast majority of published MCP servers use stdio).
- The agent loop caps tool-call chains at 20 steps per turn to avoid runaway loops.


export interface ProviderPreset {
  id: string
  name: string
  baseUrl: string
  defaultModel: string
  freeModels: string[]
  envApiKeyName?: string
  supportsThinking?: boolean
}

export const PRESET_PROVIDERS: Record<string, ProviderPreset> = {
  deepseek: {
    id: 'deepseek',
    name: 'DeepSeek Official',
    baseUrl: 'https://api.deepseek.com/v1',
    defaultModel: 'deepseek-v4-flash',
    freeModels: ['deepseek-v4-flash', 'deepseek-v4-pro'],
    envApiKeyName: 'DEEPSEEK_API_KEY',
    supportsThinking: true,
  },
  openrouter: {
    id: 'openrouter',
    name: 'OpenRouter (Free Tier Models)',
    baseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'google/gemini-2.5-flash:free',
    freeModels: [
      'google/gemini-2.5-flash:free',
      'qwen/qwen-2.5-coder-32b-instruct:free',
      'meta-llama/llama-3.3-70b-instruct:free',
      'deepseek/deepseek-r1:free',
    ],
    envApiKeyName: 'OPENROUTER_API_KEY',
    supportsThinking: false,
  },
  groq: {
    id: 'groq',
    name: 'Groq Cloud',
    baseUrl: 'https://api.groq.com/openai/v1',
    defaultModel: 'qwen-2.5-coder-32b',
    freeModels: [
      'qwen-2.5-coder-32b',
      'llama-3.3-70b-versatile',
      'deepseek-r1-distill-llama-70b',
    ],
    envApiKeyName: 'GROQ_API_KEY',
    supportsThinking: false,
  },
  siliconflow: {
    id: 'siliconflow',
    name: 'SiliconFlow (硅基流动)',
    baseUrl: 'https://api.siliconflow.cn/v1',
    defaultModel: 'Qwen/Qwen2.5-Coder-32B-Instruct',
    freeModels: [
      'Qwen/Qwen2.5-Coder-32B-Instruct',
      'Qwen/Qwen2.5-7B-Instruct',
      'deepseek-ai/DeepSeek-V3',
      'deepseek-ai/DeepSeek-R1',
    ],
    envApiKeyName: 'SILICONFLOW_API_KEY',
    supportsThinking: false,
  },
  ollama: {
    id: 'ollama',
    name: 'Ollama (Local)',
    baseUrl: 'http://localhost:11434/v1',
    defaultModel: 'qwen2.5-coder:14b',
    freeModels: [
      'qwen2.5-coder:14b',
      'qwen2.5-coder:32b',
      'deepseek-r1:14b',
      'llama3.3:70b',
    ],
    envApiKeyName: 'OLLAMA_API_KEY',
    supportsThinking: false,
  },
  gemini: {
    id: 'gemini',
    name: 'Google Gemini (AI Studio)',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai/',
    defaultModel: 'gemini-2.5-flash',
    freeModels: [
      'gemini-2.5-flash',
      'gemini-1.5-pro',
      'gemini-2.5-pro',
    ],
    envApiKeyName: 'GEMINI_API_KEY',
    supportsThinking: false,
  },
}

export function getProviderPreset(providerId: string): ProviderPreset | undefined {
  return PRESET_PROVIDERS[providerId.toLowerCase()]
}

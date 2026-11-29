import { GeminiProvider } from './gemini.ts';
import type { LlmProvider } from './provider.ts';

function requireEnv(name: string): string {
  const value = Deno.env.get(name)?.trim();
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

export function createLlmProvider(): LlmProvider {
  const providerName = (Deno.env.get('LLM_PROVIDER') ?? 'gemini').trim().toLowerCase();

  if (providerName === 'gemini') {
    const apiKey = requireEnv('GEMINI_API_KEY');
    const modelDefault = requireEnv('LLM_MODEL_DEFAULT');
    const modelHard = requireEnv('LLM_MODEL_HARD');
    const embedModel = requireEnv('EMBED_MODEL');
    const embedDimRaw = Deno.env.get('EMBED_DIM')?.trim() ?? '768';
    const embedDim = Number(embedDimRaw);

    if (!Number.isInteger(embedDim) || embedDim <= 0) {
      throw new Error(`Invalid EMBED_DIM value: ${embedDimRaw}`);
    }

    return new GeminiProvider({
      apiKey,
      modelDefault,
      modelHard,
      embedModel,
      embedDim,
    });
  }

  throw new Error(`Unsupported LLM_PROVIDER: ${providerName}`);
}

export type {
  ActivePotContext,
  DecomposeDishInput,
  LlmDecomposeResult,
  LlmEmbedResult,
  LlmParseResult,
  LlmProvider,
  PromptContext,
} from './provider.ts';
export { l2Normalize } from './provider.ts';

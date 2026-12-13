// Normalizes raw OpenRouter catalog entries. Kept free of runtime imports so
// scripts/update-featured.mjs can load it with Node's TypeScript type stripping.
import type { ModelInfo } from './types';

export interface ModelRaw {
  id: string;
  name?: string;
  description?: string;
  created?: number;
  hugging_face_id?: string | null;
  context_length?: number;
  pricing?: { prompt?: string; completion?: string };
  supported_parameters?: string[];
  architecture?: { input_modalities?: string[]; output_modalities?: string[] };
  top_provider?: { max_completion_tokens?: number | null; context_length?: number };
}

export function normalizeModel(raw: ModelRaw): ModelInfo {
  const inputModalities = raw.architecture?.input_modalities ?? ['text'];
  const outputModalities = raw.architecture?.output_modalities ?? ['text'];
  const model: ModelInfo = {
    id: raw.id,
    name: raw.name ?? raw.id,
    contextLength: raw.top_provider?.context_length ?? raw.context_length ?? 8192,
    maxCompletionTokens: raw.top_provider?.max_completion_tokens ?? null,
    pricing: {
      promptPerToken: Number(raw.pricing?.prompt ?? 0),
      completionPerToken: Number(raw.pricing?.completion ?? 0)
    },
    supportedParameters: raw.supported_parameters ?? [],
    inputModalities,
    outputModalities,
    author: raw.id.replace(/^~/, '').split('/')[0] ?? 'unknown'
  };
  // OpenRouter reports `created` in seconds since epoch.
  if (typeof raw.created === 'number' && raw.created > 0) model.createdAt = raw.created * 1000;
  // An old dated snapshot re-listed later (pixtral-large-2502 listed in Nov 2026) keeps its real age.
  const stamped = stampDate(raw.id);
  if (stamped !== undefined && model.createdAt !== undefined && stamped < model.createdAt - STAMP_SLACK_MS) model.createdAt = stamped;
  if (raw.hugging_face_id) model.openWeights = true;
  if (raw.description && FLAGSHIP_WORDING.test(raw.description)) model.flagshipHint = true;
  return model;
}

/** "Google's flagship reasoning model", "the flagship model in the GPT-6.3 series", "Anthropic's most capable model". */
const FLAGSHIP_WORDING = /\b(?:the|its|\w+'s)\s+(?:new\s+)?(?:flagship|most capable)\b/i;
const STAMP_SLACK_MS = 90 * 24 * 60 * 60 * 1000;

/** Release month from a trailing YYMM stamp (mistral-small-2603 = March 2026). MMDD stamps (-0813) never match. */
export function stampDate(id: string): number | undefined {
  const match = /-(\d{2})(\d{2})$/.exec(id.replace(/:.*$/, ''));
  if (!match) return undefined;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (year < 23 || month < 1 || month > 12) return undefined;
  return Date.UTC(2000 + year, month - 1, 1);
}

export function isTextModel(model: ModelInfo): boolean {
  return model.inputModalities.includes('text') && model.outputModalities.includes('text');
}

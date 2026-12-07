import {
  LlmDecomposeDraftSchema,
  LlmRawDraftSchema,
  type LlmDecomposeDraft,
  type LlmRawDraft,
  type ParseRequest,
} from '../contracts/schemas/parse.ts';
import {
  buildDecomposeSystemPrompt,
  buildDecomposeUserText,
  buildParseSystemPrompt,
  buildParseUserText,
} from './prompts.ts';
import {
  l2Normalize,
  type DecomposeDishInput,
  type LlmDecomposeResult,
  type LlmEmbedResult,
  type LlmParseResult,
  type LlmProvider,
  type PromptContext,
} from './provider.ts';

const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta';
const ESCALATION_CONFIDENCE_THRESHOLD = 0.65;
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Gemini REST API responseSchema (OpenAPI 3.0 subset) khớp với LlmRawDraftSchema.
 */
const GEMINI_PARSE_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  required: ['intent', 'items'],
  properties: {
    transcript: { type: 'STRING' },
    intent: {
      type: 'STRING',
      enum: ['meal', 'purchase', 'cook', 'eat_from_pot', 'label'],
    },
    cooking_method: {
      type: 'STRING',
      enum: ['kho', 'xao', 'chien', 'luoc', 'canh', 'nuong', 'other'],
    },
    pot_name: { type: 'STRING' },
    planned_servings: { type: 'NUMBER' },
    store_detected: {
      type: 'STRING',
      enum: ['bhx', 'maxidi', 'other'],
    },
    items: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        required: ['raw_name', 'grams', 'state', 'confidence', 'estimated_per_100g'],
        properties: {
          raw_name: { type: 'STRING' },
          qty: { type: 'NUMBER' },
          unit: { type: 'STRING' },
          grams: { type: 'NUMBER' },
          state: {
            type: 'STRING',
            enum: ['raw', 'cooked', 'na'],
          },
          confidence: { type: 'NUMBER' },
          is_composite_dish: { type: 'BOOLEAN' },
          pot_id: { type: 'STRING' },
          portion_fraction: { type: 'NUMBER' },
          estimated_per_100g: {
            type: 'OBJECT',
            required: ['kcal', 'protein_g', 'carb_g', 'fat_g'],
            properties: {
              kcal: { type: 'NUMBER' },
              protein_g: { type: 'NUMBER' },
              carb_g: { type: 'NUMBER' },
              fat_g: { type: 'NUMBER' },
            },
          },
        },
      },
    },
    label: {
      type: 'OBJECT',
      required: [
        'product_name',
        'basis',
        'kcal',
        'protein_g',
        'carb_g',
        'fat_g',
        'confidence',
      ],
      properties: {
        product_name: { type: 'STRING' },
        brand: { type: 'STRING' },
        basis: {
          type: 'STRING',
          enum: ['per_100g', 'per_serving'],
        },
        serving_size_g: { type: 'NUMBER' },
        serving_label: { type: 'STRING' },
        kcal: { type: 'NUMBER' },
        protein_g: { type: 'NUMBER' },
        carb_g: { type: 'NUMBER' },
        fat_g: { type: 'NUMBER' },
        confidence: { type: 'NUMBER' },
      },
    },
    pot_ref: {
      type: 'OBJECT',
      required: ['pot_id', 'pot_name'],
      properties: {
        pot_id: { type: 'STRING' },
        pot_name: { type: 'STRING' },
        fraction: { type: 'NUMBER' },
        cooked_grams: { type: 'NUMBER' },
      },
    },
    question: { type: 'STRING' },
  },
};

/**
 * Gemini REST API responseSchema cho dự phòng tầng 2 (phân rã món Việt ghép).
 */
const GEMINI_DECOMPOSE_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  required: ['dishes'],
  properties: {
    dishes: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        required: ['dish_name', 'ingredients'],
        properties: {
          dish_name: { type: 'STRING' },
          ingredients: {
            type: 'ARRAY',
            items: {
              type: 'OBJECT',
              required: ['raw_name', 'grams', 'state', 'confidence', 'estimated_per_100g'],
              properties: {
                raw_name: { type: 'STRING' },
                grams: { type: 'NUMBER' },
                state: {
                  type: 'STRING',
                  enum: ['raw', 'cooked', 'na'],
                },
                confidence: { type: 'NUMBER' },
                estimated_per_100g: {
                  type: 'OBJECT',
                  required: ['kcal', 'protein_g', 'carb_g', 'fat_g'],
                  properties: {
                    kcal: { type: 'NUMBER' },
                    protein_g: { type: 'NUMBER' },
                    carb_g: { type: 'NUMBER' },
                    fat_g: { type: 'NUMBER' },
                  },
                },
              },
            },
          },
        },
      },
    },
  },
};

export interface GeminiConfig {
  apiKey: string;
  modelDefault: string;
  modelHard: string;
  embedModel: string;
  embedDim: number;
}

interface SingleGenerateAttempt {
  draft?: LlmRawDraft;
  parseError?: string;
  promptTokens?: number;
  outputTokens?: number;
  latencyMs: number;
}

interface GeminiGenerateResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string }>;
    };
  }>;
  usageMetadata?: {
    promptTokenCount?: number;
    candidatesTokenCount?: number;
  };
}

interface GeminiBatchEmbedResponse {
  embeddings?: Array<{
    values?: number[];
  }>;
}

function calcAvgConfidence(draft: LlmRawDraft): number {
  if (draft.intent === 'label') {
    return draft.label ? draft.label.confidence : 0;
  }
  if (draft.items.length === 0) {
    return draft.label ? draft.label.confidence : 0.5;
  }
  const sum = draft.items.reduce((acc, item) => acc + item.confidence, 0);
  return sum / draft.items.length;
}

function shouldEscalateDraft(draft: LlmRawDraft, ctx: PromptContext): boolean {
  if (ctx.hint === 'label' || draft.intent === 'label') {
    if (!draft.label) return true;
    if (draft.label.confidence < ESCALATION_CONFIDENCE_THRESHOLD) return true;
    if (draft.label.basis === 'per_serving' && !draft.label.serving_size_g) return true;
    return false;
  }
  return calcAvgConfidence(draft) < ESCALATION_CONFIDENCE_THRESHOLD;
}

function isUuidString(value: unknown): value is string {
  return typeof value === 'string' && UUID_RE.test(value.trim());
}

function sanitizeDraftRaw(raw: unknown): unknown {
  if (!raw || typeof raw !== 'object') return raw;
  const obj = { ...(raw as Record<string, unknown>) };

  // Loại bỏ string rỗng cho các field optional để qua zod .min(1) / .uuid()
  for (const key of ['transcript', 'pot_name', 'question']) {
    if (typeof obj[key] === 'string' && !(obj[key] as string).trim()) {
      delete obj[key];
    }
  }

  if (typeof obj.store_detected === 'string') {
    const normalizedStore = obj.store_detected.trim().toLowerCase();
    if (normalizedStore === 'bhx' || normalizedStore === 'maxidi' || normalizedStore === 'other') {
      obj.store_detected = normalizedStore;
    } else {
      delete obj.store_detected;
    }
  } else if (obj.store_detected !== undefined) {
    delete obj.store_detected;
  }

  if (typeof obj.planned_servings === 'number' && obj.planned_servings <= 0) {
    delete obj.planned_servings;
  }

  if (obj.pot_ref && typeof obj.pot_ref === 'object') {
    const potRef = { ...(obj.pot_ref as Record<string, unknown>) };
    if (!isUuidString(potRef.pot_id) || typeof potRef.pot_name !== 'string' || !potRef.pot_name.trim()) {
      delete obj.pot_ref;
    } else {
      potRef.pot_id = potRef.pot_id.trim();
      potRef.pot_name = potRef.pot_name.trim();
      if (typeof potRef.fraction === 'number' && potRef.fraction <= 0) {
        delete potRef.fraction;
      }
      if (typeof potRef.cooked_grams === 'number' && potRef.cooked_grams <= 0) {
        delete potRef.cooked_grams;
      }
      obj.pot_ref = potRef;
    }
  }

  if (obj.label && typeof obj.label === 'object') {
    const label = { ...(obj.label as Record<string, unknown>) };
    if (typeof label.product_name === 'string') {
      label.product_name = label.product_name.trim();
    }
    if (typeof label.brand === 'string') {
      const trimmed = label.brand.trim();
      if (!trimmed) delete label.brand;
      else label.brand = trimmed;
    } else if (label.brand !== undefined) {
      delete label.brand;
    }
    if (typeof label.serving_label === 'string') {
      const trimmed = label.serving_label.trim();
      if (!trimmed) delete label.serving_label;
      else label.serving_label = trimmed;
    } else if (label.serving_label !== undefined) {
      delete label.serving_label;
    }
    if (
      typeof label.serving_size_g !== 'number' ||
      !Number.isFinite(label.serving_size_g) ||
      label.serving_size_g <= 0
    ) {
      delete label.serving_size_g;
    }
    for (const numKey of ['kcal', 'protein_g', 'carb_g', 'fat_g'] as const) {
      if (typeof label[numKey] === 'number' && label[numKey] < 0) {
        label[numKey] = 0;
      }
    }
    if (typeof label.confidence === 'number') {
      label.confidence = Math.max(0, Math.min(1, label.confidence));
    }
    if (
      obj.intent !== 'label' &&
      (typeof label.product_name !== 'string' || !label.product_name)
    ) {
      delete obj.label;
    } else {
      obj.label = label;
    }
  }

  if (Array.isArray(obj.items)) {
    obj.items = obj.items.map((entry) => {
      if (!entry || typeof entry !== 'object') return entry;
      const item = { ...(entry as Record<string, unknown>) };
      if (typeof item.unit === 'string' && !item.unit.trim()) {
        delete item.unit;
      }
      if (typeof item.pot_id === 'string') {
        const trimmed = item.pot_id.trim();
        if (!trimmed || !UUID_RE.test(trimmed)) {
          delete item.pot_id;
        } else {
          item.pot_id = trimmed;
        }
      }
      if (typeof item.qty === 'number' && item.qty <= 0) {
        delete item.qty;
      }
      if (typeof item.portion_fraction === 'number' && item.portion_fraction <= 0) {
        delete item.portion_fraction;
      }
      if (typeof item.grams === 'number' && item.grams < 0) {
        item.grams = 0;
      }
      return item;
    });
  }

  return obj;
}

export class GeminiProvider implements LlmProvider {
  readonly name = 'gemini';
  private readonly cfg: GeminiConfig;

  constructor(cfg: GeminiConfig) {
    this.cfg = cfg;
  }

  private async callGenerate(
    model: string,
    input: ParseRequest['input'],
    ctx: PromptContext,
  ): Promise<SingleGenerateAttempt> {
    const t0 = performance.now();

    const parts: Array<Record<string, unknown>> = [
      { text: buildParseUserText(input, ctx.hint) },
    ];
    if ((input.kind === 'audio' || input.kind === 'image') && input.media_b64 && input.mime) {
      // Gemini REST API chấp nhận audio/mp4 cho container .m4a (audio/m4a đôi khi bị từ chối)
      const normalizedMime = input.mime === 'audio/m4a' ? 'audio/mp4' : input.mime;
      parts.push({
        inline_data: {
          mime_type: normalizedMime,
          data: input.media_b64,
        },
      });
    }

    const url = `${GEMINI_API_BASE}/models/${encodeURIComponent(model)}:generateContent`;
    const resp = await fetch(url, {
      method: 'POST',
      headers: {
        'x-goog-api-key': this.cfg.apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: buildParseSystemPrompt(ctx) }],
        },
        contents: [
          {
            role: 'user',
            parts,
          },
        ],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: 'application/json',
          responseSchema: GEMINI_PARSE_RESPONSE_SCHEMA,
        },
      }),
    });

    const latencyMs = Math.round(performance.now() - t0);

    if (!resp.ok) {
      const errText = await resp.text();
      throw new Error(
        `Gemini generateContent (${model}) failed with HTTP ${resp.status}: ${errText.slice(0, 400)}`,
      );
    }

    const data = (await resp.json()) as GeminiGenerateResponse;
    const promptTokens = data.usageMetadata?.promptTokenCount;
    const outputTokens = data.usageMetadata?.candidatesTokenCount;
    const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;

    if (!rawText) {
      return {
        parseError: `Gemini (${model}) returned empty candidate text`,
        promptTokens,
        outputTokens,
        latencyMs,
      };
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(rawText);
    } catch (e) {
      return {
        parseError: `Invalid JSON from Gemini (${model}): ${
          e instanceof Error ? e.message : String(e)
        }`,
        promptTokens,
        outputTokens,
        latencyMs,
      };
    }

    const validated = LlmRawDraftSchema.safeParse(sanitizeDraftRaw(parsedJson));
    if (!validated.success) {
      return {
        parseError: `Zod schema validation failed (${model}): ${validated.error.issues
          .map((i) => `${i.path.join('.')}: ${i.message}`)
          .join('; ')}`,
        promptTokens,
        outputTokens,
        latencyMs,
      };
    }

    return {
      draft: validated.data,
      promptTokens,
      outputTokens,
      latencyMs,
    };
  }

  async parse(
    input: ParseRequest['input'],
    ctx: PromptContext,
  ): Promise<LlmParseResult> {
    let totalLatencyMs = 0;
    let totalPromptTokens = 0;
    let totalOutputTokens = 0;
    let hasPromptTokens = false;
    let hasOutputTokens = false;

    const addUsage = (a: SingleGenerateAttempt) => {
      totalLatencyMs += a.latencyMs;
      if (typeof a.promptTokens === 'number') {
        totalPromptTokens += a.promptTokens;
        hasPromptTokens = true;
      }
      if (typeof a.outputTokens === 'number') {
        totalOutputTokens += a.outputTokens;
        hasOutputTokens = true;
      }
    };

    // Hóa đơn / tem cân (hint = 'receipt') ưu tiên gọi thẳng LLM_MODEL_HARD (escalated = true) theo ARCHITECTURE.md §5.
    // Nếu LLM_MODEL_HARD gặp lỗi tạm thời HTTP 503/429/5xx từ phía Google: thử lại 1 lần sau 800ms,
    // và nếu vẫn unavailable mới dự phòng sang LLM_MODEL_DEFAULT để không làm gián đoạn trải nghiệm tại siêu thị.
    if (ctx.hint === 'receipt') {
      const hardModel = this.cfg.modelHard || this.cfg.modelDefault;
      const isTransientErr = (err: unknown): boolean => {
        const msg = err instanceof Error ? err.message : String(err);
        return /HTTP (429|500|502|503|504)\b/.test(msg);
      };

      let hardErr: Error | null = null;
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const hardAttempt = await this.callGenerate(hardModel, input, ctx);
          addUsage(hardAttempt);
          if (hardAttempt.draft) {
            return {
              draft: hardAttempt.draft,
              model: hardModel,
              escalated: true,
              promptTokens: hasPromptTokens ? totalPromptTokens : undefined,
              outputTokens: hasOutputTokens ? totalOutputTokens : undefined,
              latencyMs: totalLatencyMs,
            };
          }
          hardErr = new Error(hardAttempt.parseError ?? 'Gemini hard model failed to parse receipt');
          break;
        } catch (err) {
          hardErr = err instanceof Error ? err : new Error(String(err));
          if (attempt === 0 && isTransientErr(err)) {
            await new Promise((resolve) => setTimeout(resolve, 800));
            continue;
          }
          break;
        }
      }

      if (
        hardErr &&
        isTransientErr(hardErr) &&
        this.cfg.modelDefault &&
        this.cfg.modelDefault !== hardModel
      ) {
        console.warn(
          `[gemini] Receipt hard model (${hardModel}) unavailable, falling back to ${this.cfg.modelDefault}: ${hardErr.message}`,
        );
        const fallbackAttempt = await this.callGenerate(this.cfg.modelDefault, input, ctx);
        addUsage(fallbackAttempt);
        if (fallbackAttempt.draft) {
          return {
            draft: fallbackAttempt.draft,
            model: this.cfg.modelDefault,
            escalated: true,
            promptTokens: hasPromptTokens ? totalPromptTokens : undefined,
            outputTokens: hasOutputTokens ? totalOutputTokens : undefined,
            latencyMs: totalLatencyMs,
          };
        }
        throw new Error(
          fallbackAttempt.parseError ?? hardErr.message,
        );
      }

      throw hardErr ?? new Error('Gemini hard model failed to parse receipt');
    }

    let firstAttempt: SingleGenerateAttempt | null = null;
    let firstNetworkError: Error | null = null;

    try {
      firstAttempt = await this.callGenerate(this.cfg.modelDefault, input, ctx);
      addUsage(firstAttempt);
    } catch (err) {
      firstNetworkError = err instanceof Error ? err : new Error(String(err));
    }

    const needsEscalation =
      firstNetworkError !== null ||
      !firstAttempt?.draft ||
      shouldEscalateDraft(firstAttempt.draft, ctx);

    if (!needsEscalation && firstAttempt?.draft) {
      return {
        draft: firstAttempt.draft,
        model: this.cfg.modelDefault,
        escalated: false,
        promptTokens: hasPromptTokens ? totalPromptTokens : undefined,
        outputTokens: hasOutputTokens ? totalOutputTokens : undefined,
        latencyMs: totalLatencyMs,
      };
    }

    // Nếu modelHard khác modelDefault -> nâng cấp tối đa 1 lần
    if (this.cfg.modelHard && this.cfg.modelHard !== this.cfg.modelDefault) {
      try {
        const secondAttempt = await this.callGenerate(this.cfg.modelHard, input, ctx);
        addUsage(secondAttempt);
        if (secondAttempt.draft) {
          return {
            draft: secondAttempt.draft,
            model: this.cfg.modelHard,
            escalated: true,
            promptTokens: hasPromptTokens ? totalPromptTokens : undefined,
            outputTokens: hasOutputTokens ? totalOutputTokens : undefined,
            latencyMs: totalLatencyMs,
          };
        }
        // Nếu lần nâng cấp lỗi schema nhưng lần đầu có draft hợp lệ (chỉ confidence thấp) -> giữ lần đầu
        if (firstAttempt?.draft) {
          return {
            draft: firstAttempt.draft,
            model: this.cfg.modelDefault,
            escalated: true,
            promptTokens: hasPromptTokens ? totalPromptTokens : undefined,
            outputTokens: hasOutputTokens ? totalOutputTokens : undefined,
            latencyMs: totalLatencyMs,
          };
        }
        throw new Error(
          secondAttempt.parseError ??
            firstAttempt?.parseError ??
            firstNetworkError?.message ??
            'Gemini parse failed after escalation',
        );
      } catch (hardErr) {
        if (firstAttempt?.draft) {
          return {
            draft: firstAttempt.draft,
            model: this.cfg.modelDefault,
            escalated: true,
            promptTokens: hasPromptTokens ? totalPromptTokens : undefined,
            outputTokens: hasOutputTokens ? totalOutputTokens : undefined,
            latencyMs: totalLatencyMs,
          };
        }
        throw hardErr;
      }
    }

    if (firstAttempt?.draft) {
      return {
        draft: firstAttempt.draft,
        model: this.cfg.modelDefault,
        escalated: false,
        promptTokens: hasPromptTokens ? totalPromptTokens : undefined,
        outputTokens: hasOutputTokens ? totalOutputTokens : undefined,
        latencyMs: totalLatencyMs,
      };
    }

    throw new Error(
      firstAttempt?.parseError ??
        firstNetworkError?.message ??
        'Gemini parse failed',
    );
  }

  async decompose(
    dishes: DecomposeDishInput[],
    _ctx: PromptContext,
  ): Promise<LlmDecomposeResult> {
    if (dishes.length === 0) {
      return {
        draft: { dishes: [] },
        model: this.cfg.modelDefault,
        latencyMs: 0,
      };
    }

    const t0 = performance.now();
    const model = this.cfg.modelDefault;
    const url = `${GEMINI_API_BASE}/models/${encodeURIComponent(model)}:generateContent`;

    const resp = await fetch(url, {
      method: 'POST',
      headers: {
        'x-goog-api-key': this.cfg.apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: buildDecomposeSystemPrompt() }],
        },
        contents: [
          {
            role: 'user',
            parts: [{ text: buildDecomposeUserText(dishes) }],
          },
        ],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: 'application/json',
          responseSchema: GEMINI_DECOMPOSE_RESPONSE_SCHEMA,
        },
      }),
    });

    const latencyMs = Math.round(performance.now() - t0);

    if (!resp.ok) {
      const errText = await resp.text();
      throw new Error(
        `Gemini decompose (${model}) failed with HTTP ${resp.status}: ${errText.slice(0, 400)}`,
      );
    }

    const data = (await resp.json()) as GeminiGenerateResponse;
    const promptTokens = data.usageMetadata?.promptTokenCount;
    const outputTokens = data.usageMetadata?.candidatesTokenCount;
    const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;

    if (!rawText) {
      throw new Error(`Gemini decompose (${model}) returned empty candidate text`);
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(rawText);
    } catch (e) {
      throw new Error(
        `Invalid JSON from Gemini decompose (${model}): ${
          e instanceof Error ? e.message : String(e)
        }`,
      );
    }

    const validated = LlmDecomposeDraftSchema.safeParse(parsedJson);
    if (!validated.success) {
      throw new Error(
        `Decompose Zod validation failed (${model}): ${validated.error.issues
          .map((i) => `${i.path.join('.')}: ${i.message}`)
          .join('; ')}`,
      );
    }

    return {
      draft: validated.data as LlmDecomposeDraft,
      model,
      promptTokens,
      outputTokens,
      latencyMs,
    };
  }

  async embed(texts: string[]): Promise<LlmEmbedResult> {
    if (texts.length === 0) {
      return { vectors: [], latencyMs: 0 };
    }

    const t0 = performance.now();
    const url = `${GEMINI_API_BASE}/models/${encodeURIComponent(
      this.cfg.embedModel,
    )}:batchEmbedContents`;

    const payload = {
      requests: texts.map((text) => ({
        model: `models/${this.cfg.embedModel}`,
        content: {
          parts: [{ text }],
        },
        taskType: 'RETRIEVAL_QUERY',
        outputDimensionality: this.cfg.embedDim,
      })),
    };

    const resp = await fetch(url, {
      method: 'POST',
      headers: {
        'x-goog-api-key': this.cfg.apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const latencyMs = Math.round(performance.now() - t0);

    if (!resp.ok) {
      const errText = await resp.text();
      throw new Error(
        `Gemini batchEmbedContents (${this.cfg.embedModel}) failed with HTTP ${resp.status}: ${errText.slice(0, 400)}`,
      );
    }

    const data = (await resp.json()) as GeminiBatchEmbedResponse;
    const embeddings = data.embeddings ?? [];
    if (embeddings.length !== texts.length) {
      throw new Error(
        `Gemini batchEmbedContents returned ${embeddings.length} vectors for ${texts.length} texts`,
      );
    }

    const vectors: number[][] = embeddings.map((emb) => {
      const values = emb.values ?? [];
      if (values.length < this.cfg.embedDim) {
        throw new Error(
          `Embedding dimension (${values.length}) is smaller than EMBED_DIM (${this.cfg.embedDim})`,
        );
      }
      // Cắt theo EMBED_DIM và chuẩn hóa L2 khớp với tools/ingest/embed_foods.py
      return l2Normalize(values.slice(0, this.cfg.embedDim));
    });

    return { vectors, latencyMs };
  }
}

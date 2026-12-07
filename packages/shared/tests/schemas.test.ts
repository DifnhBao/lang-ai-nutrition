import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  CommitMealPayloadSchema,
  CommitPantryPayloadSchema,
  CommitPantryResultSchema,
  CommitPotPayloadSchema,
  FoodCandidateSchema,
  LlmDecomposeDraftSchema,
  MatchResponseSchema,
  ParseRequestSchema,
  ParseResponseSchema,
} from '../src/index.ts';

describe('shared zod schemas', () => {
  it('validates ParseRequest for text and rejects missing text', () => {
    const ok = ParseRequestSchema.safeParse({
      input: { kind: 'text', text: '2 bát cơm, 2 lạng ức gà' },
      client_time: '2026-11-27T12:00:00+07:00',
    });
    assert.equal(ok.success, true);

    const bad = ParseRequestSchema.safeParse({
      input: { kind: 'text' },
      client_time: '2026-11-27T12:00:00+07:00',
    });
    assert.equal(bad.success, false);
  });

  it('enforces at most 1 follow-up question in ParseResponse', () => {
    const base = {
      request_id: '11111111-1111-4111-8111-111111111111',
      intent: 'meal' as const,
      items: [],
      meta: {
        model: 'gemini-flash-lite',
        escalated: false,
        latency_ms: { llm: 400, embed: 100, match: 50, total: 550 },
      },
    };

    assert.equal(
      ParseResponseSchema.safeParse({ ...base, questions: ['Bát to hay nhỏ?'] }).success,
      true,
    );
    assert.equal(
      ParseResponseSchema.safeParse({
        ...base,
        questions: ['Câu 1?', 'Câu 2?'],
      }).success,
      false,
    );
  });

  it('requires unique per-item client_id in CommitPantryPayload', () => {
    const parsed = CommitPantryPayloadSchema.safeParse({
      p_store: 'bhx',
      p_items: [
        {
          client_id: '11111111-1111-4111-8111-111111111111',
          food_id: '22222222-2222-4222-8222-222222222222',
          raw_label: 'UC GA PHI LE',
          purchased_grams: 500,
        },
        {
          client_id: '33333333-3333-4333-8333-333333333333',
          food_id: '44444444-4444-4444-8444-444444444444',
          raw_label: 'TRUNG GA TA',
          purchased_grams: 600,
        },
      ],
    });
    assert.equal(parsed.success, true);

    const missingClientId = CommitPantryPayloadSchema.safeParse({
      p_store: 'bhx',
      p_items: [
        {
          food_id: '22222222-2222-4222-8222-222222222222',
          purchased_grams: 500,
        },
      ],
    });
    assert.equal(missingClientId.success, false);
  });

  it('supports cooked_yield_factor on FoodCandidate and validates MatchResponse', () => {
    const candidate = FoodCandidateSchema.safeParse({
      food_id: '11111111-1111-4111-8111-111111111111',
      name_vi: 'Ức gà phi lê',
      state: 'raw',
      source: 'usda',
      score: 0.032,
      in_pantry: false,
      is_custom: false,
      cooked_yield_factor: 0.75,
      per_100g: {
        kcal: 120,
        protein_g: 22.5,
        carb_g: 0,
        fat_g: 2.6,
        edible_ratio: 1,
        cooked_yield_factor: 0.75,
      },
    });
    assert.equal(candidate.success, true);

    const matchResp = MatchResponseSchema.safeParse({
      mode: 'hybrid',
      results: [
        {
          query: 'ba rọi',
          state: 'raw',
          candidates: [
            {
              food_id: '11111111-1111-4111-8111-111111111111',
              name_vi: 'Thịt ba chỉ',
              state: 'raw',
              source: 'vn_fct',
              confidence: 1,
              in_pantry: false,
              is_custom: false,
              score: 0.035,
              trgm_sim: 1,
              vec_dist: 0.12,
            },
          ],
          latency_ms: 42,
        },
      ],
      meta: { embed_ms: 120, match_ms: 42, total_ms: 165 },
    });
    assert.equal(matchResp.success, true);
  });

  it('validates M4 pot ParseResponse, decomposed items, CommitPotPayload, and CommitMealPayload with pot_id', () => {
    const potParseResp = ParseResponseSchema.safeParse({
      request_id: '11111111-1111-4111-8111-111111111111',
      transcript: 'trưa nay ăn 1/3 nồi thịt kho với 2 bát cơm',
      intent: 'eat_from_pot',
      pot_ref: {
        pot_id: '22222222-2222-4222-8222-222222222222',
        pot_name: 'Thịt ba chỉ kho trứng',
        fraction: 0.3333,
      },
      items: [
        {
          raw_name: 'Thịt ba chỉ kho trứng',
          grams: 0,
          portion_fraction: 0.3333,
          state: 'cooked',
          confidence: 0.95,
          match: {
            pot_id: '22222222-2222-4222-8222-222222222222',
            candidates: [],
          },
          nutrition: { kcal: 1139.6, protein_g: 70.8, carb_g: 1.7, fat_g: 93.7 },
          flags: [],
        },
        {
          raw_name: 'bún bò',
          grams: 200,
          state: 'cooked',
          confidence: 0.85,
          decomposed_from: '1 tô bún bò',
          match: {
            food_id: '33333333-3333-4333-8333-333333333333',
            candidates: [],
          },
          nutrition: { kcal: 220, protein_g: 3.4, carb_g: 51.4, fat_g: 0.2 },
          flags: ['decomposed'],
        },
      ],
      meta: {
        model: 'gemini-flash-lite',
        escalated: false,
        latency_ms: { llm: 450, embed: 90, match: 40, total: 580 },
      },
    });
    assert.equal(potParseResp.success, true);

    const commitPot = CommitPotPayloadSchema.safeParse({
      p_client_id: '44444444-4444-4444-8444-444444444444',
      p_name: 'Thịt ba chỉ kho trứng',
      p_cooking_method: 'kho',
      p_total_cooked_grams: null,
      p_planned_servings: 3,
      p_ingredients: [
        {
          food_id: '55555555-5555-4555-8555-555555555555',
          display_name: 'Thịt ba chỉ',
          raw_grams: 1000,
          edible_grams: 1000,
          kcal: 2600,
          protein_g: 165,
          carb_g: 0,
          fat_g: 215,
          is_oil_suggestion: false,
          source: 'vn_fct',
          confidence: 1,
        },
        {
          food_id: '66666666-6666-4666-8666-666666666666',
          display_name: 'Dầu ăn thực vật',
          raw_grams: 15,
          edible_grams: 15,
          kcal: 135,
          protein_g: 0,
          carb_g: 0,
          fat_g: 15,
          is_oil_suggestion: true,
          oil_edited: true,
          source: 'vn_fct',
          confidence: 1,
        },
      ],
    });
    assert.equal(commitPot.success, true);

    const commitMealPot = CommitMealPayloadSchema.safeParse({
      p_client_id: '77777777-7777-4777-8777-777777777777',
      p_eaten_at: '2026-11-29T12:00:00+07:00',
      p_input_kind: 'pot',
      p_items: [
        {
          pot_id: '22222222-2222-4222-8222-222222222222',
          display_name: 'Thịt ba chỉ kho trứng',
          state: 'cooked',
          grams: null,
          portion_fraction: 0.3333,
          kcal: 1139.6,
          protein_g: 70.8,
          carb_g: 1.7,
          fat_g: 93.7,
          source: 'user',
          confidence: 0.95,
          flags: [],
        },
      ],
    });
    assert.equal(commitMealPot.success, true);

    const decomposeDraft = LlmDecomposeDraftSchema.safeParse({
      dishes: [
        {
          dish_name: 'bún bò',
          ingredients: [
            { raw_name: 'bún tươi', grams: 200, state: 'cooked', confidence: 0.9 },
            { raw_name: 'thịt bò chín', grams: 80, state: 'cooked', confidence: 0.85 },
          ],
        },
      ],
    });
    assert.equal(decomposeDraft.success, true);
  });

  it('validates M6 receipt ParseResponse, CommitPantryPayload with learn_receipt_alias, and CommitPantryResult', () => {
    const receiptResp = ParseResponseSchema.safeParse({
      request_id: '88888888-8888-4888-8888-888888888888',
      intent: 'purchase',
      store_detected: 'bhx',
      items: [
        {
          raw_name: 'UC GA PHI LE',
          qty: 0.456,
          unit: 'kg',
          grams: 456,
          state: 'raw',
          confidence: 0.94,
          match: {
            food_id: '11111111-1111-4111-8111-111111111111',
            candidates: [
              {
                food_id: '11111111-1111-4111-8111-111111111111',
                name_vi: 'Ức gà phi lê',
                state: 'raw',
                source: 'usda',
                score: 0.036,
                in_pantry: false,
                is_custom: false,
                per_100g: {
                  kcal: 120,
                  protein_g: 22.5,
                  carb_g: 0,
                  fat_g: 2.6,
                  edible_ratio: 1,
                },
              },
            ],
          },
          nutrition: { kcal: 547.2, protein_g: 102.6, carb_g: 0, fat_g: 11.9 },
          flags: [],
        },
      ],
      meta: {
        model: 'gemini-flash',
        escalated: true,
        latency_ms: { llm: 1400, embed: 180, match: 70, total: 1700 },
      },
    });
    assert.equal(receiptResp.success, true);

    const pantryPayload = CommitPantryPayloadSchema.safeParse({
      p_store: 'bhx',
      p_items: [
        {
          client_id: '11111111-1111-4111-8111-111111111111',
          food_id: '22222222-2222-4222-8222-222222222222',
          raw_label: 'UC GA PHI LE',
          purchased_grams: 456,
          purchased_at: null,
          learn_receipt_alias: true,
        },
      ],
    });
    assert.equal(pantryPayload.success, true);
    if (pantryPayload.success) {
      assert.equal(pantryPayload.data.p_items[0].learn_receipt_alias, true);
    }

    const pantryResult = CommitPantryResultSchema.safeParse({
      inserted_count: 1,
      deduplicated_count: 0,
      aliases_learned: 1,
      pantry_item_ids: ['33333333-3333-4333-8333-333333333333'],
    });
    assert.equal(pantryResult.success, true);

    const badResult = CommitPantryResultSchema.safeParse({
      inserted_count: -1,
      deduplicated_count: 0,
      aliases_learned: 0,
    });
    assert.equal(badResult.success, false);
  });
});

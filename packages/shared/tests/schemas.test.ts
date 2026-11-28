import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  CommitPantryPayloadSchema,
  FoodCandidateSchema,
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
});

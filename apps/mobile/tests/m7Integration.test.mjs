import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { setImmediate as nextTurn } from 'node:timers/promises';
import { compileFunction } from 'node:vm';
import test from 'node:test';
import ts from 'typescript';
import * as transitions from '../src/shared/outbox.ts';
import { z } from 'zod';
import * as domain from '../src/shared/schemas/domain.ts';
import * as nutrition from '../src/shared/nutrition.ts';

const source = (path) => readFileSync(new URL('../src/' + path, import.meta.url), 'utf8');

// Execute the same mobile functions with local substitutes at native / network boundaries.
function mobileModule(name, dependencies) {
  const code = ts.transpileModule(source(name + '.ts'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true },
  }).outputText;
  const exports = {};
  compileFunction(code, ['require', 'exports'])((id) => {
    assert.ok(Object.hasOwn(dependencies, id), 'Unexpected dependency ' + id);
    return dependencies[id];
  }, exports);
  return exports;
}

const schemaImports = { zod: { z }, './domain': domain };
const parseContract = mobileModule('shared/schemas/parse', schemaImports);
const rpcContract = mobileModule('shared/schemas/rpc', schemaImports);

function outboxFixture(t, api) {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  const sqlite = {
    execAsync: (sql) => db.exec(sql),
    runAsync: (sql, args) => db.prepare(sql).run(...args),
    getFirstAsync: (sql, args) => db.prepare(sql).get(...args),
    getAllAsync: (sql, args) => db.prepare(sql).all(...args),
  };
  return mobileModule('lib/outbox', {
    'react-native': { AppState: { addEventListener: () => ({ remove() {} }) } },
    '@react-native-community/netinfo': {
      fetch: () => ({ isConnected: true }),
      addEventListener: () => () => {},
    },
    'expo-sqlite': { openDatabaseAsync: () => sqlite },
    'expo-crypto': { randomUUID },
    'expo-file-system': {},
    '../shared/outbox': transitions,
    '../shared/schemas/parse': parseContract,
    '../shared/schemas/rpc': rpcContract,
    './api': { ApiRequestError: Error, isNetworkFailureError: () => false, ...api },
  });
}

function parsedMeal() {
  return {
    request_id: randomUUID(), intent: 'meal', items: [],
    meta: { model: 'fixture', escalated: false, latency_ms: { llm: 0, embed: 0, match: 0, total: 0 } },
  };
}

test('SQLite replay parses once, retains needs_review, and commits only the explicit quick repeat', { timeout: 5000 }, async (t) => {
  const userId = randomUUID();
  const id = randomUUID();
  const result = parsedMeal();
  const parsed = [];
  const committed = [];
  const box = outboxFixture(t, {
    parseTextMeal: (_text, _tz, options) => {
      parsed.push([options.idempotencyKey, options.expectedUserId]);
      return result;
    },
    submitCommitMealPayload: (payload, options) => {
      committed.push([payload.p_client_id, options.expectedUserId]);
      return { total_kcal: 10, deduplicated: false };
    },
  });
  const quick = {
    p_client_id: randomUUID(), p_eaten_at: new Date().toISOString(),
    p_input_kind: 'quick_repeat', p_was_edited: false,
    p_items: [{ display_name: 'Mẫu', kcal: 10, protein_g: 0, carb_g: 0, fat_g: 1, source: 'label' }],
  };
  for (let i = 0; i < 2; i++) {
    await box.enqueueParseTextJob({ userId, text: 'Mẫu', idempotencyKey: id });
    await box.enqueueCommitMealJob({ userId, payload: quick });
  }
  const synced = Promise.withResolvers();
  const unsub = box.subscribeOutboxEvents((e) => { if (e.type === 'meal_synced') synced.resolve(); });
  const stop = box.startOutboxWorker(userId);
  try {
    await Promise.all([box.syncOutbox(userId), box.syncOutbox(userId), synced.promise]);
    await nextTurn();
    assert.deepEqual(parsed, [[id, userId]]);
    assert.deepEqual(committed, [[quick.p_client_id, userId]]);
    const { needsReview } = await box.getOutboxSummary(userId);
    assert.equal(needsReview.length, 1);
    assert.equal(needsReview[0].job.id, id);
    assert.equal(needsReview[0].parseResult.request_id, result.request_id);
    await box.removeOutboxJobAndMedia(id);
    assert.equal((await box.getOutboxSummary(userId)).needsReview.length, 0);
  } finally { unsub(); stop(); }
});

test('switching accounts during replay pauses the old job and runs the queued new worker', { timeout: 5000 }, async (t) => {
  const first = randomUUID(), second = randomUUID();
  const inFlight = Promise.withResolvers(), finished = Promise.withResolvers();
  const calls = [];
  const box = outboxFixture(t, {
    parseTextMeal: async (_text, _tz, { expectedUserId, signal }) => {
      calls.push(expectedUserId);
      if (expectedUserId === first) {
        inFlight.resolve();
        await new Promise((_, reject) => signal.addEventListener('abort', () => reject(new Error('aborted')), { once: true }));
      }
      return parsedMeal();
    },
  });
  await box.enqueueParseTextJob({ userId: first, text: 'A' });
  const job = await box.enqueueParseTextJob({ userId: second, text: 'B' });
  const unsub = box.subscribeOutboxEvents((e) => { if (e.type === 'draft_ready' && e.jobId === job.id) finished.resolve(); });
  const stopFirst = box.startOutboxWorker(first);
  await inFlight.promise;
  stopFirst();
  const stopSecond = box.startOutboxWorker(second);
  try {
    await box.syncOutbox(first);
    await finished.promise;
    await nextTurn();
    assert.deepEqual(calls, [first, second]);
    assert.equal((await box.getOutboxSummary(first)).queuedCount, 1);
    assert.equal((await box.getOutboxSummary(second)).needsReview.length, 1);
  } finally { unsub(); stopSecond(); }
});

test('receipt corrections and partial retries retain the original per-line UUID and alias decision', () => {
  const pantry = mobileModule('lib/pantryDraft', {
    '../shared/nutrition': nutrition, '../shared/units': {}, './api': { createClientUuid: randomUUID },
  });
  const candidate = { food_id: randomUUID(), name_vi: 'Cà rốt', in_pantry: true };
  const item = { raw_name: 'CA ROT', grams: 100, state: 'raw', match: { food_id: null, candidates: [] } };
  const requestId = randomUUID();
  const build = () => pantry.buildEditableReceiptItems([item, item], requestId)
    .map((row) => pantry.selectReceiptItemCandidate(row, candidate));
  const initial = pantry.toCommitPantryItems(build());
  const [retry] = pantry.toCommitPantryItems([pantry.updateReceiptItemGrams(build()[1], '250')]);
  assert.notEqual(initial[0].clientId, initial[1].clientId);
  assert.equal(retry.clientId, initial[1].clientId);
  assert.equal(retry.purchasedGrams, 250);
  assert.equal(retry.learnReceiptAlias, true);
  assert.equal(retry.foodId, candidate.food_id);
});

test('cold-start notification ignores disposed subscribers and deduplicates the active response', async () => {
  const cold = Promise.withResolvers();
  let listener;
  const notifications = mobileModule('lib/notifications', {
    'react-native': {}, '@react-native-async-storage/async-storage': {}, '../shared/outbox': transitions,
    'expo-notifications': {
      setNotificationHandler() {}, clearLastNotificationResponse() {},
      getLastNotificationResponseAsync: () => cold.promise,
      addNotificationResponseReceivedListener: (fn) => { listener = fn; return { remove() {} }; },
    },
  });
  const calls = [];
  notifications.subscribeToCaptureNotificationTaps(() => calls.push('old'))();
  const stop = notifications.subscribeToCaptureNotificationTaps(() => calls.push('current'));
  const response = { notification: { date: 1, request: { identifier: 'meal', content: { data: { action: 'open_capture' } } } } };
  cold.resolve(response);
  await nextTurn();
  listener(response);
  stop();
  assert.deepEqual(calls, ['current']);
});

test('UI wiring exposes eval only through an explicit action on real drafts', () => {
  const home = source('screens/HomeScreen.tsx');
  assert.match(home, /onSubmitEval=\{pendingIsSyntheticDraft \? undefined : handleSubmitConfirmEval\}/);
  assert.doesNotMatch(source('screens/DesignSystemPreviewScreen.tsx'), /onSubmitEval=/);
  assert.doesNotMatch(source('screens/PantryScreen.tsx'), /onSubmitEval=/);
  for (const card of ['ConfirmationCard', 'LabelConfirmCard', 'ReceiptConfirmCard']) {
    const view = source('components/' + card + '.tsx');
    assert.match(view, /onPress=\{\(\) => void handleSubmitEvalPress\(\)\}/);
    assert.equal(view.match(/handleSubmitEvalPress\(\)/g)?.length, 1);
    assert.equal(view.match(/await onSubmitEval\(/g)?.length, 1);
    assert.match(view, /if \(!onSubmitEval \|\| !parseResult/);
  }
});

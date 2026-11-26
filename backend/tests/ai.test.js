import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.AI_TIMEOUT_MS = '200'; // read at import time, so set before importing
const { runSummarize } = await import('../src/services/ai.service.js');

const input = { text: 'One. Two. Three.', tone: 'neutral', length: 'short' };

test('success returns output and latency', async () => {
  process.env.AI_MOCK_DELAY_MS = '10';
  delete process.env.AI_MOCK_FAIL;
  const r = await runSummarize(input);
  assert.equal(r.status, 'SUCCESS');
  assert.ok(r.output.length > 0);
  assert.ok(r.latencyMs >= 0);
});

test('slow provider times out with a fallback', async () => {
  process.env.AI_MOCK_DELAY_MS = '1000';
  const r = await runSummarize(input);
  assert.equal(r.status, 'TIMEOUT');
  assert.ok(r.output.length > 0);
});

test('provider failure returns FAILED with a fallback', async () => {
  process.env.AI_MOCK_DELAY_MS = '10';
  process.env.AI_MOCK_FAIL = 'true';
  const r = await runSummarize(input);
  assert.equal(r.status, 'FAILED');
  assert.ok(r.output.length > 0);
});

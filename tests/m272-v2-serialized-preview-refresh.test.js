import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const preview = await readFile(new URL('../src/ui/editor-live-preview-runtime.js', import.meta.url), 'utf8');
const builder = await readFile(new URL('../builder.html', import.meta.url), 'utf8');

test('preview composition is serialized through one refresh worker', () => {
  assert.ok(preview.includes('let refreshInFlight = null'));
  assert.ok(preview.includes('let refreshRequested = false'));
  assert.ok(preview.includes('async function performRefresh()'));
  assert.ok(preview.includes('while (refreshRequested && !destroyed)'));
  assert.ok(preview.includes('result = await performRefresh()'));
});

test('concurrent editor and export requests join the same refresh promise', () => {
  assert.ok(preview.includes('if (!refreshInFlight) {'));
  assert.ok(preview.includes('return refreshInFlight'));
  assert.ok(preview.includes('refreshRequested = true'));
  assert.ok(preview.includes('if (refreshRequested && !destroyed) refresh().catch'));
});

test('export waits for the serialized refresh worker and consumes its returned result', () => {
  const start = builder.indexOf("document.querySelector('#print-btn').addEventListener");
  const end = builder.indexOf('const initialActive =', start);
  const handler = builder.slice(start, end);
  assert.ok(start >= 0 && end > start);
  assert.ok(handler.includes('await previewRuntime.refresh()'));
  assert.ok(handler.includes('refreshResult?.semanticOutputContract'));
  assert.ok(handler.includes('refreshResult?.outputState'));
});

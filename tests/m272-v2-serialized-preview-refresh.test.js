import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const preview = await readFile(new URL('../src/ui/editor-live-preview-runtime.js', import.meta.url), 'utf8');
const builder = await readFile(new URL('../builder.html', import.meta.url), 'utf8');

test('preview composition is serialized through one refresh worker', () => {
  assert.match(preview, /let refreshInFlight = null/);
  assert.match(preview, /let refreshRequested = false/);
  assert.match(preview, /async function performRefresh\\(\\)/);
  assert.match(preview, /while \\(refreshRequested && !destroyed\\)/);
  assert.match(preview, /result = await performRefresh\\(\\)/);
});

test('concurrent editor and export requests join the same refresh promise', () => {
  assert.match(preview, /if \\(!refreshInFlight\\) \\{/);
  assert.match(preview, /return refreshInFlight/);
  assert.match(preview, /refreshRequested = true/);
  assert.match(preview, /if \\(refreshRequested && !destroyed\\) refresh\\(\\)\\.catch/);
});

test('export waits for the serialized refresh worker and consumes its returned result', () => {
  const start = builder.indexOf("document.querySelector('#print-btn').addEventListener");
  const end = builder.indexOf('const initialActive =', start);
  const handler = builder.slice(start, end);
  assert.ok(start >= 0 && end > start);
  assert.match(handler, /await previewRuntime\\.refresh\\(\\)/);
  assert.match(handler, /refreshResult\\?\\.semanticOutputContract/);
  assert.match(handler, /refreshResult\\?\\.outputState/);
});

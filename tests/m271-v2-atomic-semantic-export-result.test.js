import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const runtime = await readFile(new URL('../src/ui/editor-live-preview-runtime.js', import.meta.url), 'utf8');
const builder = await readFile(new URL('../builder.html', import.meta.url), 'utf8');

test('completed preview refresh returns its exact revision-bound contract and output state', () => {
  assert.match(runtime, /revision: token,[\s\S]*?semanticOutputContract: latestSemanticOutputContract,[\s\S]*?outputState: latestPreviewOutput,[\s\S]*?diagnostics: latestSemanticFailure/);
});

test('export consumes one refresh result rather than separately reading mutable latest getters', () => {
  assert.match(builder, /const semanticContract = refreshResult\?\.semanticOutputContract/);
  assert.match(builder, /const outputState = refreshResult\?\.outputState/);
  assert.doesNotMatch(builder, /const semanticContract = previewRuntime\.getSemanticOutputContract/);
  assert.doesNotMatch(builder, /const outputState = previewRuntime\.getOutputState/);
});

test('export retries superseded preview revisions and only accepts a stable completed result', () => {
  assert.match(builder, /diagnostics\\?\\.currentRevision !== candidate\\.revision/);
  assert.match(builder, /candidate\\.outputState\\?\\.revision !== candidate\\.revision/);
  assert.match(builder, /attempt < 8/);
  assert.match(builder, /preview is still updating/);
  assert.match(builder, /outputState\?\.revision !== refreshResult\.revision/);
});

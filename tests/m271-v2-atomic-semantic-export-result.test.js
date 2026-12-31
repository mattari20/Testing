import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const runtime = await readFile(new URL('../src/ui/editor-live-preview-runtime.js', import.meta.url), 'utf8');
const builder = await readFile(new URL('../builder.html', import.meta.url), 'utf8');

test('completed preview refresh returns its exact invocation-local revision-bound contract and output state', () => {
  assert.match(runtime, /const completedOutputState = Object\.freeze\(/);
  assert.match(runtime, /const completedDiagnostics = Object\.freeze\(/);
  assert.match(runtime, /const completedSemanticContract = previewConsumerView \? semanticPreviewSequence\.contract : null/);
  assert.match(runtime, /revision: token,[\s\S]*?semanticOutputContract: completedSemanticContract,[\s\S]*?outputState: completedOutputState,[\s\S]*?diagnostics: completedDiagnostics/);
});

test('export consumes one refresh result rather than separately reading mutable latest getters', () => {
  assert.match(builder, /const semanticContract = refreshResult\?\.semanticOutputContract/);
  assert.match(builder, /const outputState = refreshResult\?\.outputState/);
  assert.doesNotMatch(builder, /const semanticContract = previewRuntime\.getSemanticOutputContract/);
  assert.doesNotMatch(builder, /const outputState = previewRuntime\.getOutputState/);
});

test('export validates the atomic result without racing a later mutable preview getter', () => {
  assert.match(builder, /outputState\.revision !== refreshResult\.revision/);
  assert.doesNotMatch(builder, /currentDiagnostics\?\.currentRevision !== refreshResult\.revision/);
});

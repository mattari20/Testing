import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(
  new URL('../src/ui/editor-live-preview-runtime.js', import.meta.url),
  'utf8'
);

test('semantic diagnostics are published on the runtime and editor preview roots', () => {
  assert.match(source, /function publishSemanticDiagnostics\(payload\)/);
  assert.match(source, /data-v2-editor-preview-root/);
  assert.match(source, /data-v2-editor-root/);
  assert.match(source, /target\.setAttribute\('data-v2-semantic-output-diagnostics', serialized\)/);
});

test('semantic diagnostics expose pending and template-load failure states', () => {
  assert.match(source, /status: 'pending'/);
  assert.match(source, /stage: 'refresh-start'/);
  assert.match(source, /stage: 'template-source-load'/);
  assert.match(source, /status: 'failed'/);
});

test('diagnostic API reports revisions and output readiness without CV profile data', () => {
  assert.match(source, /getDiagnostics\(\)/);
  assert.match(source, /currentRevision:\s*revision/);
  assert.match(source, /completedRevision:\s*latestPreviewOutput\?\.revision/);
  assert.match(source, /semanticSequenceDiagnostics/);
  assert.doesNotMatch(source, /JSON\.stringify\([^)]*session|JSON\.stringify\([^)]*snapshot/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(
  new URL('../src/ui/editor-live-preview-runtime.js', import.meta.url),
  'utf8'
);

test('preview runtime exposes read-only semantic output diagnostics without CV content', () => {
  assert.match(source, /getDiagnostics\(\)/);
  assert.match(source, /currentRevision:\s*revision/);
  assert.match(source, /completedRevision:\s*latestPreviewOutput\?\.revision/);
  assert.match(source, /semanticMeasurementDiagnostic/);
  assert.match(source, /semanticSequenceDiagnostics/);
  assert.match(source, /data-v2-semantic-output-diagnostics/);
  assert.doesNotMatch(source, /JSON\.stringify\([^)]*session|JSON\.stringify\([^)]*snapshot/);
});

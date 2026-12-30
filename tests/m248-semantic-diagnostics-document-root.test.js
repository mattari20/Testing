import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(
  new URL('../src/ui/editor-live-preview-runtime.js', import.meta.url),
  'utf8'
);

test('diagnostic publication reaches preview roots even outside the runtime root subtree', () => {
  assert.match(source, /root\.ownerDocument\?\.querySelectorAll\?\.\('\[data-v2-editor-preview-root\]'\)/);
  assert.match(source, /target\.setAttribute\('data-v2-semantic-output-diagnostics', serialized\)/);
});

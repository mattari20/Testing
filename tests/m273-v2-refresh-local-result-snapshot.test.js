import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const preview = await readFile(new URL('../src/ui/editor-live-preview-runtime.js', import.meta.url), 'utf8');

test('completed refresh returns one invocation-local immutable snapshot', () => {
  assert.match(preview, /const completedOutputState = Object\.freeze\(/);
  assert.match(preview, /const completedDiagnostics = Object\.freeze\(/);
  assert.match(preview, /const completedSemanticContract = previewConsumerView \? semanticPreviewSequence\.contract : null/);
  assert.match(preview, /semanticOutputContract: completedSemanticContract/);
  assert.match(preview, /outputState: completedOutputState/);
  assert.match(preview, /diagnostics: completedDiagnostics/);
  assert.doesNotMatch(preview, /semanticOutputContract: latestSemanticOutputContract,[\s\S]{0,120}outputState: latestPreviewOutput/);
});

test('mutable latest getters remain observational and are not used to assemble refresh results', () => {
  const returnStart = preview.indexOf('return Object.freeze({', preview.indexOf('const completedSemanticContract'));
  const returnEnd = preview.indexOf('\n    });', returnStart);
  const completedReturn = preview.slice(returnStart, returnEnd);
  assert.ok(returnStart >= 0 && returnEnd > returnStart);
  assert.ok(completedReturn.includes('semanticOutputContract: completedSemanticContract'));
  assert.ok(completedReturn.includes('outputState: completedOutputState'));
  assert.ok(completedReturn.includes('diagnostics: completedDiagnostics'));
});

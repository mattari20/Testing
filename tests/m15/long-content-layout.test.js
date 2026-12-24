import test from 'node:test';
import assert from 'node:assert/strict';
import { createEditorPreviewLongContentEvidence } from '../../src/validation/editor-preview-long-content-evidence.js';
test('J04.07 accepts long-content evidence only when pagination, overflow and continuity pass', () => {
  const result = createEditorPreviewLongContentEvidence({ pages: 4, blocks: 9, fragments: 14, continuity: 'passed' });
  assert.equal(result.status, 'passed');
  assert.deepEqual(result.checks, { multiPage: true, fragments: true, continuity: true });
});
test('J04.07 rejects single-page and zero-overflow evidence', () => {
  const onePage = createEditorPreviewLongContentEvidence({ pages: 1, blocks: 9, fragments: 14, continuity: 'passed' });
  const noFragments = createEditorPreviewLongContentEvidence({ pages: 3, blocks: 9, fragments: 0, continuity: 'passed' });
  assert.equal(onePage.status, 'incomplete');
  assert.equal(onePage.checks.multiPage, false);
  assert.equal(noFragments.status, 'incomplete');
  assert.equal(noFragments.checks.fragments, false);
});
test('J04.07 rejects absent, failed and unknown continuity evidence', () => {
  for (const continuity of ['failed','unknown',undefined]) {
    const result = createEditorPreviewLongContentEvidence({ pages: 3, blocks: 4, fragments: 7, continuity });
    assert.equal(result.status, 'incomplete');
    assert.equal(result.checks.continuity, false);
  }
});
test('J04.07 rejects malformed and non-finite numeric evidence', () => {
  for (const input of [
    { pages: 'many', blocks: 'x', fragments: 'y', continuity: 'passed' },
    { pages: Infinity, blocks: 1, fragments: 3, continuity: 'passed' },
    { pages: -1, blocks: 2, fragments: 4, continuity: 'passed' }
  ]) assert.equal(createEditorPreviewLongContentEvidence(input).status, 'incomplete');
});
test('J04.07 does not accept fragment counts that do not exceed source blocks', () => {
  const equal = createEditorPreviewLongContentEvidence({ pages: 2, blocks: 4, fragments: 4, continuity: 'passed' });
  assert.equal(equal.status, 'incomplete');
  assert.equal(equal.checks.fragments, false);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { createEditorPreviewLongContentEvidence } from '../../src/validation/editor-preview-long-content-evidence.js';

test('J04.07 accepts long content only when multi-page fragmentation and continuity all pass', () => {
  const result = createEditorPreviewLongContentEvidence({ pages: 4, blocks: 9, fragments: 14, continuity: 'passed' });
  assert.equal(result.status, 'passed');
  assert.deepEqual(result.checks, { multiPage: true, fragments: true, continuity: true });
  assert.equal(Object.isFrozen(result), true);
  assert.equal(Object.isFrozen(result.checks), true);
});

test('J04.07 rejects a single-page result for long content', () => {
  const result = createEditorPreviewLongContentEvidence({ pages: 1, blocks: 9, fragments: 14, continuity: 'passed' });
  assert.equal(result.status, 'incomplete');
  assert.equal(result.checks.multiPage, false);
});

test('J04.07 rejects missing or insufficient fragments', () => {
  const noFragments = createEditorPreviewLongContentEvidence({ pages: 3, blocks: 9, fragments: 0, continuity: 'passed' });
  const noOverflow = createEditorPreviewLongContentEvidence({ pages: 3, blocks: 9, fragments: 9, continuity: 'passed' });
  assert.equal(noFragments.status, 'incomplete');
  assert.equal(noOverflow.checks.fragments, false);
});

test('J04.07 rejects failed or absent pagination continuity evidence', () => {
  for (const continuity of ['failed', 'unknown', undefined]) {
    const result = createEditorPreviewLongContentEvidence({ pages: 3, blocks: 4, fragments: 7, continuity });
    assert.equal(result.status, 'incomplete');
    assert.equal(result.checks.continuity, false);
  }
});

test('J04.07 evidence cannot be promoted by malformed numeric inputs', () => {
  const result = createEditorPreviewLongContentEvidence({ pages: 'many', blocks: 'x', fragments: 'y', continuity: 'passed' });
  assert.equal(result.status, 'incomplete');
});

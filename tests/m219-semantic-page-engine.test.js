import test from 'node:test';
import assert from 'node:assert/strict';
import { createSemanticPageLayout } from '../../src/layout/semantic-page-engine.js';

const page = { width: 800, height: 1000, margins: { top: 50, right: 40, bottom: 50, left: 40 } };

test('creates deterministic page geometry and preserves source block order', () => {
  const input = { page, blocks: [
    { id: 'heading', type: 'section-heading', height: 40 },
    { id: 'entry-1', type: 'experience-entry', height: 300 },
    { id: 'entry-2', type: 'experience-entry', height: 300 }
  ] };
  const first = createSemanticPageLayout(input);
  const second = createSemanticPageLayout(input);
  assert.deepEqual(first, second);
  assert.equal(first.pageCount, 1);
  assert.deepEqual(first.pages[0].fragments.map(item => item.blockId), ['heading', 'entry-1', 'entry-2']);
});

test('keeps a heading with the next semantic block when the pair fits a fresh page', () => {
  const result = createSemanticPageLayout({ page, blocks: [
    { id: 'intro', height: 820 },
    { id: 'experience-heading', type: 'section-heading', height: 40, keepWithNext: true },
    { id: 'experience-1', type: 'experience-entry', height: 400 }
  ] });
  assert.equal(result.pageCount, 2);
  assert.equal(result.pages[1].fragments[0].blockId, 'experience-heading');
  assert.equal(result.pages[1].fragments[1].blockId, 'experience-1');
});

test('moves keep-together entries instead of splitting them at page boundaries', () => {
  const result = createSemanticPageLayout({ page, blocks: [
    { id: 'first', height: 700 },
    { id: 'second', height: 250, keepTogether: true }
  ] });
  assert.equal(result.pageCount, 2);
  assert.equal(result.pages[0].fragments.length, 1);
  assert.equal(result.pages[1].fragments[0].blockId, 'second');
});

test('splits long content only at approved semantic boundaries and records continuations', () => {
  const result = createSemanticPageLayout({ page, blocks: [
    { id: 'summary', type: 'summary', height: 1500, splittable: true, splitPoints: [400, 850, 1200] }
  ] });
  assert.equal(result.pageCount, 2);
  assert.equal(result.pages[0].fragments[0].sourceEnd, 850);
  assert.equal(result.pages[0].fragments[0].continuesOnNext, true);
  assert.equal(result.pages[1].fragments[0].continuedFromPrevious, true);
  assert.equal(result.pages[1].fragments[0].sourceEnd, 1500);
});

test('preserves oversized unsplittable content and reports a diagnostic instead of clipping', () => {
  const result = createSemanticPageLayout({ page, blocks: [
    { id: 'custom', type: 'custom-section', height: 1200, keepTogether: true }
  ] });
  assert.equal(result.pages[0].fragments[0].sourceEnd, 1200);
  assert.equal(result.pages[0].hasOverflow, true);
  assert.equal(result.diagnostics[0].code, 'UNSPLITTABLE_BLOCK_EXCEEDS_PAGE');
});

test('validates page geometry, block heights and unique stable ids', () => {
  assert.throws(() => createSemanticPageLayout({ page: { width: 0, height: 1000 }, blocks: [] }), /positive finite/);
  assert.throws(() => createSemanticPageLayout({ page, blocks: [{ id: 'bad', height: 0 }] }), /positive measured height/);
  assert.throws(() => createSemanticPageLayout({ page, blocks: [{ id: 'x', height: 10 }, { id: 'x', height: 20 }] }), /Duplicate semantic block id/);
});

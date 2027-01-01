import test from 'node:test';
import assert from 'node:assert/strict';
import { createNativeSemanticPageModel, assertSharedSemanticPageModel } from '../src/layout/native-semantic-page-model.js';

function element(attrs, rect, ownerDocument, children = []) {
  return {
    ownerDocument, children,
    getBoundingClientRect: () => ({ ...rect, right: rect.left + rect.width, bottom: rect.top + rect.height }),
    getAttribute: name => Object.hasOwn(attrs, name) ? attrs[name] : null,
    hasAttribute: name => Object.hasOwn(attrs, name),
    querySelectorAll: selector => selector === 'img' ? [] : []
  };
}
function rootWithBlocks() {
  const ownerDocument = { fonts: { status: 'loaded', ready: Promise.resolve() }, defaultView: { getComputedStyle: () => ({ display: 'block', visibility: 'visible' }) } };
  const block = element({ 'data-v2-layout-block': '', 'data-v2-layout-block-id': 'summary', 'data-v2-layout-kind': 'summary' }, { left: 20, top: 20, width: 400, height: 180 }, ownerDocument);
  const root = element({ 'data-v2-template-id': 'fixture' }, { left: 0, top: 0, width: 793, height: 1122 }, ownerDocument, [block]);
  root.querySelectorAll = selector => selector.includes('data-v2-layout-block') ? [block] : [];
  return root;
}

test('builds one canonical page model after fonts and images are ready', async () => {
  const model = await createNativeSemanticPageModel({
    root: rootWithBlocks(),
    template: { id: 'fixture' },
    page: { width: 793, height: 1122, margins: 40 },
    capabilities: {}
  });
  assert.equal(model.status, 'ready');
  assert.equal(model.templateId, 'fixture');
  assert.equal(model.pageCount, 1);
  assert.equal(model.pages[0].columns[0].fragments[0].blockId, 'summary');
  assert.equal(model.pages[0].columns[0].fragments[0].source.id, 'summary');
  assert.equal(assertSharedSemanticPageModel(model), model);
});

test('returns explicit fallback when native template has no semantic markers', async () => {
  const root = rootWithBlocks();
  root.querySelectorAll = () => [];
  const model = await createNativeSemanticPageModel({
    root, template: { id: 'fixture' },
    page: { width: 793, height: 1122, margins: 40 }
  });
  assert.equal(model.status, 'fallback-required');
  assert.equal(model.pageCount, 0);
  assert.equal(model.diagnostics[0].code, 'NO_SEMANTIC_BLOCK_MARKERS');
  assert.throws(() => assertSharedSemanticPageModel(model), /canonical semantic page model/);
});

test('blocks export readiness when unresolved overflow diagnostics remain warnings', async () => {
  const root = rootWithBlocks();
  const block = root.querySelectorAll('[data-v2-layout-block]')[0];
  block.getBoundingClientRect = () => ({ left: 20, top: 20, width: 400, height: 1300, right: 420, bottom: 1320 });
  const model = await createNativeSemanticPageModel({
    root, template: { id: 'fixture' },
    page: { width: 793, height: 1122, margins: 40 }
  });
  assert.notEqual(model.status, 'ready');
  assert.ok(model.diagnostics.some(item =>
    item.code === 'UNSPLITTABLE_BLOCK_EXCEEDS_PAGE' || item.code === 'NO_VALID_SPLIT_BOUNDARY'));
  assert.throws(() => assertSharedSemanticPageModel(model), /canonical semantic page model/);
});

test('rejects missing physical page geometry rather than guessing template dimensions', async () => {
  await assert.rejects(() => createNativeSemanticPageModel({ root: rootWithBlocks() }), /Explicit physical page geometry/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractNativeTemplateSemanticBlocks,
  waitForNativeTemplateAssets
} from '../src/layout/native-template-semantic-adapter.js';

function makeElement({ attrs = {}, rect, children = [], tag = 'div', style = {} } = {}, ownerDocument) {
  const element = {
    ownerDocument,
    children,
    style,
    complete: true,
    getBoundingClientRect: () => ({ ...rect, right: rect.left + rect.width, bottom: rect.top + rect.height }),
    getAttribute: name => Object.hasOwn(attrs, name) ? attrs[name] : null,
    hasAttribute: name => Object.hasOwn(attrs, name),
    querySelectorAll: selector => selector === 'img' ? [] : [],
    addEventListener() {},
    tagName: tag.toUpperCase()
  };
  return element;
}

function makeRoot(children, width = 800, height = 1100) {
  const ownerDocument = {
    defaultView: { getComputedStyle: () => ({ display: 'block', visibility: 'visible' }) },
    fonts: { status: 'loaded', ready: Promise.resolve() }
  };
  const all = [];
  const walk = node => { for (const child of node.children || []) { all.push(child); walk(child); } };
  const root = makeElement({
    attrs: { 'data-v2-template-id': 'fixture-template' },
    rect: { left: 0, top: 0, width, height },
    children
  }, ownerDocument);
  root.querySelectorAll = selector => {
    if (selector.includes('data-v2-layout-block')) return all.filter(item =>
      item.hasAttribute('data-v2-layout-block') || item.hasAttribute('data-v2-repeat'));
    if (selector === 'img') return [];
    return [];
  };
  walk(root);
  return root;
}

test('extracts stable semantic blocks with measured geometry and template identity', () => {
  const heading = makeElement({
    attrs: { 'data-v2-layout-block': '', 'data-v2-layout-block-id': 'experience-heading', 'data-v2-layout-kind': 'section-heading', 'data-v2-section': 'experience' },
    rect: { left: 40, top: 100, width: 350, height: 32 }
  });
  const entry = makeElement({
    attrs: { 'data-v2-repeat': 'experience:entries', 'data-v2-item': 'experience-entry', 'data-v2-entry-id': 'exp-1' },
    rect: { left: 40, top: 140, width: 350, height: 180 }
  });
  const root = makeRoot([heading, entry]);
  const result = extractNativeTemplateSemanticBlocks(root);
  assert.equal(result.templateId, 'fixture-template');
  assert.equal(result.blockCount, 2);
  assert.equal(result.columns.length, 1);
  assert.deepEqual(result.columns[0].blocks.map(block => block.id), ['experience-heading', 'experience:entries:exp-1']);
  assert.equal(result.columns[0].blocks[0].keepWithNext, true);
  assert.equal(result.columns[0].blocks[1].type, 'experience-entry');
  assert.equal(result.columns[0].blocks[1].height, 180);
});

test('keeps two spatial columns as independent top-to-bottom flows', () => {
  const nodes = [
    makeElement({ attrs: { 'data-v2-layout-block': '', 'data-v2-layout-block-id': 'left-a' }, rect: { left: 20, top: 40, width: 250, height: 90 } }),
    makeElement({ attrs: { 'data-v2-layout-block': '', 'data-v2-layout-block-id': 'right-a' }, rect: { left: 520, top: 30, width: 250, height: 100 } }),
    makeElement({ attrs: { 'data-v2-layout-block': '', 'data-v2-layout-block-id': 'left-b' }, rect: { left: 20, top: 150, width: 250, height: 120 } }),
    makeElement({ attrs: { 'data-v2-layout-block': '', 'data-v2-layout-block-id': 'right-b' }, rect: { left: 520, top: 145, width: 250, height: 80 } })
  ];
  const result = extractNativeTemplateSemanticBlocks(makeRoot(nodes));
  assert.equal(result.columns.length, 2);
  assert.deepEqual(result.columns[0].blocks.map(block => block.id), ['left-a', 'left-b']);
  assert.deepEqual(result.columns[1].blocks.map(block => block.id), ['right-a', 'right-b']);
});

test('does not invent blocks when a template has no semantic markers', () => {
  const result = extractNativeTemplateSemanticBlocks(makeRoot([]));
  assert.equal(result.blockCount, 0);
  assert.equal(result.diagnostics[0].code, 'NO_SEMANTIC_BLOCK_MARKERS');
});

test('waits for fonts before measuring and reports image count', async () => {
  const ownerDocument = { fonts: { status: 'loaded', ready: Promise.resolve() } };
  const root = {
    ownerDocument,
    querySelectorAll: selector => selector === 'img' ? [{ complete: true }, { complete: true }] : []
  };
  const result = await waitForNativeTemplateAssets(root);
  assert.deepEqual(result, { fontsReady: true, imageCount: 2 });
});

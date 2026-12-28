import test from 'node:test';
import assert from 'node:assert/strict';
import { measureNativePreviewSemanticModel } from '../src/layout/native-preview-semantic-integration.js';

function makeElement(attrs, rect, ownerDocument, children = []) {
  return { ownerDocument, children, style: { cssText: '' },
    getBoundingClientRect: () => ({ ...rect, right: rect.left + rect.width, bottom: rect.top + rect.height }),
    getAttribute: key => Object.hasOwn(attrs, key) ? attrs[key] : null,
    hasAttribute: key => Object.hasOwn(attrs, key),
    querySelectorAll: selector => selector === 'img' ? [] : selector.includes('data-v2-layout-block') ? children.filter(x => x.hasAttribute('data-v2-layout-block')) : []
  };
}
function fixture() {
  const ownerDocument = { fonts: { status: 'loaded', ready: Promise.resolve() } };
  const block = makeElement({ 'data-v2-layout-block': '', 'data-v2-layout-block-id': 'summary', 'data-v2-layout-kind': 'summary' }, { left: 10, top: 10, width: 500, height: 140 }, ownerDocument);
  const root = makeElement({ 'data-v2-template-id': 't01-native' }, { left: 0, top: 0, width: 793, height: 1122 }, ownerDocument, [block]);
  root.querySelectorAll = selector => selector === 'img' ? [] : selector.includes('data-v2-layout-block') ? [block] : [];
  return root;
}
function mockDocument() {
  const hosts = [];
  return { hosts, body: { appendChild(host) { hosts.push(host); } }, createElement() {
    return { style: {}, setAttribute() {}, appendChild(child) { this.child = child; }, remove() { this.removed = true; } };
  } };
}
test('measures actual native preview root and always cleans up its host', async () => {
  const root = fixture(), document = mockDocument();
  const model = await measureNativePreviewSemanticModel({ root, document, template: { id: 't01-native' }, page: { width: 793.7, height: 1122.5, margins: 48 } });
  assert.equal(model.status, 'ready');
  assert.equal(model.templateId, 't01-native');
  assert.equal(model.pages[0].columns[0].fragments[0].blockId, 'summary');
  assert.equal(document.hosts.length, 1);
  assert.equal(document.hosts[0].removed, true);
});
test('does not invent decoration capabilities when a template has no declaration', async () => {
  const model = await measureNativePreviewSemanticModel({ root: fixture(), document: mockDocument(), template: { id: 't05-native' }, page: { width: 793.7, height: 1122.5, margins: 48 } });
  assert.equal(model.status, 'ready');
  assert.equal(model.decorations.pageNumbers.supported, false);
  assert.equal(model.decorations.border.supported, false);
  assert.equal(model.pages[0].pageNumber.visible, false);
  assert.equal(model.pages[0].border.supported, false);
});

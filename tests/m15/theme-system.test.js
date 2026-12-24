import test from 'node:test';
import assert from 'node:assert/strict';
import { CV_EDITOR_DESIGN_TOKENS } from '../../src/application/cv-editor-design-tokens.js';
import { createCVEditorStyleSheet } from '../../src/application/cv-editor-style-sheet.js';
function documentStub() {
  return { head: { appendChild(node) { this.lastNode = node; } }, createElement(tag) {
    return { tagName: tag.toUpperCase(), attributes: {}, textContent: '', setAttribute(k, v) { this.attributes[k] = String(v); } };
  } };
}
test('J04.05 central design tokens expose complete stable theme groups', () => {
  for (const group of ['colors','brand','spacing','radius','shadow','font','motion','layout']) {
    assert.ok(CV_EDITOR_DESIGN_TOKENS[group]);
    assert.ok(Object.keys(CV_EDITOR_DESIGN_TOKENS[group]).length > 0);
  }
  assert.equal(CV_EDITOR_DESIGN_TOKENS.layout.pageWidth, '210mm');
  assert.equal(CV_EDITOR_DESIGN_TOKENS.layout.pageMinHeight, '297mm');
});
test('J04.05 editor stylesheet maps central tokens to CSS custom properties', () => {
  const style = createCVEditorStyleSheet({ document: documentStub() });
  assert.equal(style.node.tagName, 'STYLE');
  assert.equal(style.node.attributes['data-cv-editor-style'], 'v2');
  for (const [key, value] of [
    ['--cv-page', CV_EDITOR_DESIGN_TOKENS.colors.page], ['--cv-surface', CV_EDITOR_DESIGN_TOKENS.colors.surface],
    ['--cv-text', CV_EDITOR_DESIGN_TOKENS.colors.text], ['--cv-accent', CV_EDITOR_DESIGN_TOKENS.colors.accent],
    ['--cv-radius-lg', CV_EDITOR_DESIGN_TOKENS.radius.lg]
  ]) assert.ok(style.node.textContent.includes(key + ':' + value), key);
  assert.doesNotMatch(style.node.textContent, /undefined|nullpx/);
});
test('J04.05 stylesheet retains responsive, print and reduced-motion rules', () => {
  const css = createCVEditorStyleSheet({ document: documentStub() }).node.textContent;
  for (const bp of ['1100px','900px','600px']) assert.ok(css.includes('@media(max-width:' + bp + ')'));
  assert.match(css, /prefers-reduced-motion:reduce/);
  assert.match(css, /@media print/);
});
test('J04.05 stylesheet requires a document host', () => {
  assert.throws(() => createCVEditorStyleSheet(), /Style sheet requires document/);
});

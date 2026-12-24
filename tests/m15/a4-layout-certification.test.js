import test from 'node:test';
import assert from 'node:assert/strict';
import { CV_EDITOR_DESIGN_TOKENS } from '../../src/application/cv-editor-design-tokens.js';
import { createCVEditorStyleSheet } from '../../src/application/cv-editor-style-sheet.js';
function documentStub() {
  return { head: { appendChild() {} }, createElement(tag) {
    return { tagName: tag.toUpperCase(), attributes: {}, textContent: '', setAttribute(k, v) { this.attributes[k] = String(v); } };
  } };
}
test('J04.08 central page geometry uses exact A4 dimensions', () => {
  assert.equal(CV_EDITOR_DESIGN_TOKENS.layout.pageWidth, '210mm');
  assert.equal(CV_EDITOR_DESIGN_TOKENS.layout.pageMinHeight, '297mm');
});
test('J04.08 preview page keeps A4 width and minimum height', () => {
  const css = createCVEditorStyleSheet({ document: documentStub() }).node.textContent;
  assert.match(css, /\[data-cv-editor-preview\] article\{width:210mm;min-height:297mm;/);
});
test('J04.08 print stylesheet fixes A4 dimensions and explicit page breaks', () => {
  const css = createCVEditorStyleSheet({ document: documentStub() }).node.textContent;
  assert.match(css, /@media print/);
  assert.match(css, /width:210mm;min-height:297mm/);
  assert.match(css, /page-break-after:always/);
  assert.match(css, /page-break-after:auto/);
});
test('J04.08 print output removes editor chrome and preview decoration', () => {
  const css = createCVEditorStyleSheet({ document: documentStub() }).node.textContent;
  assert.match(css, /\[data-cv-editor-toolbar\],\[data-cv-editor-form\],\[data-cv-editor-status\]\{display:none!important\}/);
  assert.match(css, /box-shadow:none/);
  assert.match(css, /overflow:visible/);
});

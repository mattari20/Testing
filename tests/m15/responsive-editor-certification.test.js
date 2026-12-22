import test from 'node:test';
import assert from 'node:assert/strict';
import { createCVEditorStyleSheet } from '../../src/application/cv-editor-style-sheet.js';

function documentStub() {
  return {
    head: { appendChild() {} },
    createElement(tag) {
      return { tagName: tag.toUpperCase(), attributes: {}, textContent: '', setAttribute(k, v) { this.attributes[k] = String(v); } };
    }
  };
}

function css() {
  return createCVEditorStyleSheet({ document: documentStub() }).node.textContent;
}

test('J04.09 responsive stylesheet includes tablet and mobile breakpoints', () => {
  const source = css();
  assert.match(source, /@media\(max-width:1100px\)/);
  assert.match(source, /@media\(max-width:900px\)/);
  assert.match(source, /@media\(max-width:600px\)/);
});

test('J04.09 editor switches to a single-column workspace on tablet widths', () => {
  const source = css();
  assert.match(source, /@media\(max-width:900px\)\{\[data-cv-editor-main\]\{grid-template-columns:1fr/);
  assert.match(source, /\[data-cv-editor-form\],\[data-cv-editor-preview\]\{width:100%\}/);
});

test('J04.09 mobile toolbar wraps and form controls remain touch friendly', () => {
  const source = css();
  assert.match(source, /@media\(max-width:600px\)\{\[data-cv-editor-toolbar\]\{position:relative;flex-wrap:wrap/);
  assert.match(source, /min-height:44px;font-size:16px/);
  assert.match(source, /\[data-cv-editor-main\]\{padding:[^}]+;gap:[^}]+\}/);
});

test('J04.09 reduced-motion preference remains respected on responsive layouts', () => {
  assert.match(css(), /@media\(prefers-reduced-motion:reduce\)/);
});

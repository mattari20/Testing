import test from 'node:test';
import assert from 'node:assert/strict';
import { CV_EDITOR_DESIGN_TOKENS } from '../../src/application/cv-editor-design-tokens.js';
import { createCVEditorStyleSheet } from '../../src/application/cv-editor-style-sheet.js';

function createDocumentStub() {
  return {
    head: { appendChild(node) { this.lastNode = node; } },
    createElement(tag) {
      return {
        tagName: tag.toUpperCase(),
        attributes: {},
        setAttribute(name, value) { this.attributes[name] = String(value); },
        textContent: ''
      };
    }
  };
}

test('J04.05 central design tokens expose complete stable theme groups', () => {
  for (const group of ['colors', 'brand', 'spacing', 'radius', 'shadow', 'font', 'motion', 'layout']) {
    assert.ok(CV_EDITOR_DESIGN_TOKENS[group], group + ' token group must exist');
    assert.ok(Object.keys(CV_EDITOR_DESIGN_TOKENS[group]).length > 0, group + ' token group must not be empty');
  }
  assert.equal(CV_EDITOR_DESIGN_TOKENS.layout.pageWidth, '210mm');
  assert.equal(CV_EDITOR_DESIGN_TOKENS.layout.pageMinHeight, '297mm');
});

test('J04.05 editor stylesheet maps central tokens to CSS custom properties', () => {
  const style = createCVEditorStyleSheet({ document: createDocumentStub() });
  assert.ok(style.node);
  assert.equal(style.node.tagName, 'STYLE');
  assert.equal(style.node.attributes['data-cv-editor-style'], 'v2');
  for (const [property, value] of [
    ['--cv-page', CV_EDITOR_DESIGN_TOKENS.colors.page],
    ['--cv-surface', CV_EDITOR_DESIGN_TOKENS.colors.surface],
    ['--cv-text', CV_EDITOR_DESIGN_TOKENS.colors.text],
    ['--cv-accent', CV_EDITOR_DESIGN_TOKENS.colors.accent],
    ['--cv-radius-lg', CV_EDITOR_DESIGN_TOKENS.radius.lg]
  ]) {
    assert.ok(style.node.textContent.includes(property + ':' + value), property + ' must resolve from central tokens');
  }
  assert.doesNotMatch(style.node.textContent, /undefined|nullpx/);
});

test('J04.05 stylesheet retains responsive, print, and reduced-motion rules', () => {
  const style = createCVEditorStyleSheet({ document: createDocumentStub() });
  assert.match(style.node.textContent, /@media\(max-width:1100px\)/);
  assert.match(style.node.textContent, /@media\(max-width:900px\)/);
  assert.match(style.node.textContent, /@media\(max-width:600px\)/);
  assert.match(style.node.textContent, /prefers-reduced-motion:reduce/);
  assert.match(style.node.textContent, /@media print/);
});

test('J04.05 stylesheet requires a document host', () => {
  assert.throws(() => createCVEditorStyleSheet(), /Style sheet requires document/);
});

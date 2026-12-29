import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const builder = await readFile(new URL('../builder.html', import.meta.url), 'utf8');
const workspace = await readFile(new URL('../src/application/v2-preview-workspace-engine.js', import.meta.url), 'utf8');
const zoomFacade = await readFile(new URL('../src/application/cv-editor-zoom-controller.js', import.meta.url), 'utf8');
const livePreview = await readFile(new URL('../src/ui/editor-live-preview-runtime.js', import.meta.url), 'utf8');

test('preview zoom CSS does not compete with the shared workspace engine', () => {
  assert.doesNotMatch(
    builder,
    /\[data-v2-editor-preview-root\]\[data-preview-zoom=[^\]]+\][^{]*\{[^}]*transform\s*:/s,
    'builder CSS must not apply a second zoom transform to preview pages'
  );
  assert.doesNotMatch(
    builder,
    /\.v2-preview-stage>\[data-v2-template-root\]\s*\{[^}]*transform-origin\s*:/s,
    'preview transform origin must be owned by the workspace engine'
  );
});

test('the workspace engine is the sole runtime preview transform writer', () => {
  assert.match(workspace, /page\.style\.transformOrigin\s*=\s*['"]top center['"]/);
  assert.match(workspace, /page\.style\.transform\s*=\s*`scale\(\$\{scale\}\)`/);
  assert.match(workspace, /stage\.style\.height\s*=\s*`${Math\.ceil\(naturalHeight \* scale\)\}px`/);
});

test('zoom compatibility facade delegates without writing page geometry', () => {
  assert.match(zoomFacade, /getV2PreviewWorkspaceEngine/);
  assert.match(zoomFacade, /engine\.setZoom/);
  assert.doesNotMatch(zoomFacade, /\.style\.(?:transform|transformOrigin|height)\s*=/);
});

test('live preview delegates fitting to the workspace engine', () => {
  assert.match(livePreview, /getV2PreviewWorkspaceEngine/);
  assert.match(livePreview, /workspaceEngine\.setPages/);
  assert.doesNotMatch(livePreview, /\.style\.(?:transform|transformOrigin|height)\s*=/);
});

test('print-specific transform reset remains isolated to print styling', () => {
  assert.match(builder, /@media print[\s\S]*?transform:none!important/);
});

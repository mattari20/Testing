import test from 'node:test';
import assert from 'node:assert/strict';
import { fitPreviewPage } from '../src/ui/editor-live-preview-runtime.js';

function fixture({ availableWidth = 400, connected = true, rects = 1 } = {}) {
  const stage = {
    clientWidth: availableWidth,
    isConnected: connected,
    dataset: {},
    style: {},
    getClientRects: () => Array.from({ length: rects }, () => ({}))
  };
  const page = {
    offsetWidth: 794,
    scrollWidth: 794,
    offsetHeight: 1123,
    scrollHeight: 1123,
    style: {}
  };
  const root = { getAttribute: () => '1' };
  return { stage, page, root };
}

test('does not apply a destructive scale while the preview stage is hidden', () => {
  const { stage, page, root } = fixture({ availableWidth: 0, rects: 0 });
  assert.equal(fitPreviewPage(stage, page, root), false);
  assert.equal(page.style.transform, undefined);
  assert.equal(stage.style.height, undefined);
});

test('fits the complete A4 page after the preview stage becomes visible', () => {
  const { stage, page, root } = fixture({ availableWidth: 397 });
  assert.equal(fitPreviewPage(stage, page, root), true);
  assert.equal(page.style.transformOrigin, 'top center');
  assert.equal(page.style.transform, 'scale(0.5)');
  assert.equal(stage.dataset.previewAvailableWidth, '397');
  assert.equal(stage.dataset.previewNaturalWidth, '794');
  assert.equal(stage.style.height, '562px');
});

test('uses untransformed layout dimensions rather than transformed visual bounds', () => {
  const { stage, page, root } = fixture({ availableWidth: 600 });
  page.getBoundingClientRect = () => ({ width: 1200, height: 1600 });
  assert.equal(fitPreviewPage(stage, page, root), true);
  const scale = Number(page.style.transform.match(/scale\\(([^)]+)\\)/)?.[1]);
  assert.ok(scale > 0.75 && scale < 0.76);
});

test('does not fit a disconnected or zero-geometry page', () => {
  const disconnected = fixture({ connected: false });
  assert.equal(fitPreviewPage(disconnected.stage, disconnected.page, disconnected.root), false);
  const zeroPage = fixture();
  zeroPage.page.offsetWidth = 0;
  zeroPage.page.scrollWidth = 0;
  zeroPage.page.offsetHeight = 0;
  zeroPage.page.scrollHeight = 0;
  assert.equal(fitPreviewPage(zeroPage.stage, zeroPage.page, zeroPage.root), false);
});

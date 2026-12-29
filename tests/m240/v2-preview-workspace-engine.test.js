import test from 'node:test';
import assert from 'node:assert/strict';
import { createV2PreviewWorkspaceEngine, getV2PreviewWorkspaceEngine } from '../../src/application/v2-preview-workspace-engine.js';

function fixture() {
  const callbacks = [];
  const listeners = new Map();
  const view = {
    requestAnimationFrame(callback) { callbacks.push(callback); return callbacks.length; },
    cancelAnimationFrame() {},
    addEventListener() {},
    removeEventListener() {},
    ResizeObserver: class { observe() {} disconnect() {} },
    MutationObserver: class { observe() {} disconnect() {} },
    IntersectionObserver: class { observe() {} disconnect() {} }
  };
  const doc = {
    defaultView: view,
    addEventListener(name, fn) { listeners.set(name, fn); },
    removeEventListener(name) { listeners.delete(name); }
  };
  const owner = {
    ownerDocument: doc, parentElement: null,
    closest() { return this; },
    setAttribute(name, value) { this[name] = value; }
  };
  const root = { ownerDocument: doc, parentElement: owner, isConnected: true, closest(selector) { return selector === '[data-v2-editor-root]' ? owner : null; } };
  const stage = { isConnected: true, clientWidth: 312, dataset: {}, style: {}, getClientRects: () => [{}], parentElement: root };
  const page = { isConnected: true, offsetWidth: 794, scrollWidth: 794, offsetHeight: 1123, scrollHeight: 1123, style: {} };
  return { owner, root, stage, page, callbacks, listeners };
}
function flushFrames(callbacks) { while (callbacks.length) callbacks.shift()(); }

test('one workspace engine owns fit geometry and zoom for the shared editor', () => {
  const f = fixture();
  const first = getV2PreviewWorkspaceEngine(f.root);
  const second = getV2PreviewWorkspaceEngine(f.owner);
  assert.equal(first, second);
  first.setPages([f.stage], [f.page], f.root);
  flushFrames(f.callbacks);
  assert.equal(f.stage.dataset.previewAvailableWidth, '312');
  assert.equal(f.stage.dataset.previewNaturalWidth, '794');
  assert.equal(f.stage.dataset.previewFitScale, (312 / 794).toFixed(5));
  assert.match(f.page.style.transform, /^scale\(/);
  first.setZoom(1.5);
  flushFrames(f.callbacks);
  assert.equal(f.stage.dataset.previewZoom, '1.5');
  assert.equal(f.stage.dataset.previewScale, ((312 / 794) * 1.5).toFixed(5));
  assert.equal(f.stage.style.height, String(Math.ceil(1123 * (312 / 794) * 1.5)) + 'px');
  first.destroy();
});
test('workspace zoom is clamped and applied by the one page-shell transform owner', () => {
  const f = fixture();
  const engine = createV2PreviewWorkspaceEngine({ owner: f.owner });
  engine.setPages([f.stage], [f.page], f.root);
  engine.setZoom(9);
  flushFrames(f.callbacks);
  assert.equal(engine.getZoom(), 2);
  assert.equal(f.stage.dataset.previewZoom, '2');
  assert.equal(f.page.style.transformOrigin, 'top center');
  engine.destroy();
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { mountV2EditorRuntime } from '../../src/ui/editor-runtime.js';

function createRoot() {
  const listeners = new Map();
  const form = {
    style: {},
    replaceChildren() {},
    querySelectorAll() { return []; }
  };
  const view = {
    addEventListener() {},
    removeEventListener() {},
    performance: { now: () => 0 }
  };
  return {
    style: {},
    dataset: {},
    addEventListener(type, listener) { listeners.set(type, listener); },
    removeEventListener(type) { listeners.delete(type); },
    querySelector(selector) {
      return selector === '[data-v2-editor-form]' ? form : null;
    },
    querySelectorAll() { return []; },
    getAttribute() { return null; },
    ownerDocument: {
      documentElement: { style: {} },
      defaultView: view,
      createElement() {
        return { childNodes: [], querySelectorAll() { return []; }, set innerHTML(value) { this.childNodes = []; } };
      }
    }
  };
}

test('one active V2 runtime owns an editor root', () => {
  const root = createRoot();
  const first = mountV2EditorRuntime(root);
  assert.throws(
    () => mountV2EditorRuntime(root),
    /already mounted on this editor root/
  );
  first.destroy();
});

test('runtime teardown is idempotent and releases root ownership', () => {
  const root = createRoot();
  const first = mountV2EditorRuntime(root);
  first.destroy();
  assert.equal(first.isDestroyed(), true);
  assert.doesNotThrow(() => first.destroy());

  const second = mountV2EditorRuntime(root);
  assert.equal(second.isDestroyed(), false);
  second.destroy();
});

test('destroyed runtime exposes a stable lifecycle state', () => {
  const runtime = mountV2EditorRuntime(createRoot());
  assert.equal(runtime.isDestroyed(), false);
  runtime.destroy();
  assert.equal(runtime.isDestroyed(), true);
});

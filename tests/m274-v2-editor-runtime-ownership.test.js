import test from 'node:test';
import assert from 'node:assert/strict';
import { mountV2EditorRuntime } from '../src/ui/editor-runtime.js';
import { createEditorLivePreviewRuntime } from '../src/ui/editor-live-preview-runtime.js';
import { createEditorCommand } from '../src/application/editor-command-contract.js';

function createRuntimeInput() {
  return {
    profileData: {
      careerData: {
        identity: { fullName: 'Test Candidate', jobTitle: '', email: '', phone: '', location: '' },
        sections: [{
          id: 'summary', type: 'summary', title: 'Professional Summary', visibility: true,
          fields: [{ id: 'summaryText', type: 'textarea', label: 'Summary', value: '', visibility: true }]
        }]
      }
    }
  };
}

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
  const first = mountV2EditorRuntime(root, createRuntimeInput());
  assert.throws(
    () => mountV2EditorRuntime(root),
    /already mounted or still tearing down on this editor root/
  );
  first.destroy();
});

test('runtime teardown is idempotent and releases root ownership', () => {
  const root = createRoot();
  const first = mountV2EditorRuntime(root, createRuntimeInput());
  assert.equal(first.signal?.aborted, false);
  first.destroy();
  assert.equal(first.signal?.aborted, true);
  assert.equal(first.isDestroyed(), true);
  assert.doesNotThrow(() => first.destroy());

  const second = mountV2EditorRuntime(root, createRuntimeInput());
  assert.equal(second.isDestroyed(), false);
  second.destroy();
});

test('destroyed runtime exposes a stable lifecycle state', () => {
  const runtime = mountV2EditorRuntime(createRoot(), createRuntimeInput());
  assert.equal(runtime.isDestroyed(), false);
  runtime.destroy();
  assert.equal(runtime.isDestroyed(), true);
});

test('destroying a preview runtime during template loading resolves the pending refresh as stale', async () => {
  let resolveFetch;
  let fetchStarted = false;
  const fetcher = () => {
    fetchStarted = true;
    return new Promise(resolve => { resolveFetch = resolve; });
  };
  const previewRoot = {
    ownerDocument: {
      querySelectorAll() { return []; },
      addEventListener() {},
      removeEventListener() {}
    },
    closest() { return null; },
    matches() { return false; },
    setAttribute() {}
  };
  const surface = {
    getState() {
      return {
        session: {
          application: {
            targetedCV: { configuration: { template: { id: 't01-modern-minimalist-cv-design_ats' } } },
            masterProfile: { careerData: { identity: {}, sections: [] } }
          }
        }
      };
    },
    subscribe() { return () => {}; }
  };
  const preview = createEditorLivePreviewRuntime(surface, previewRoot, { fetcher });
  const pending = preview.refresh();
  await Promise.resolve();
  assert.equal(fetchStarted, true);
  preview.destroy();
  resolveFetch({ ok: true, text: async () => '<html><body>template</body></html>' });
  const result = await pending;
  assert.equal(result.stale, true);
  assert.equal(preview.isDestroyed(), true);
  assert.equal(preview.getOutputState(), null);
});


test('runtime teardown completes and releases root ownership when persistence flush fails', () => {
  const root = createRoot();
  const adapter = {
    load() { return null; },
    save() { throw new Error('simulated persistence flush failure'); }
  };
  const runtime = mountV2EditorRuntime(root, {
    ...createRuntimeInput(),
    persistence: { adapter, controller: { maxRetries: 0 } }
  });
  runtime.surface.dispatch(createEditorCommand({
    type: 'set-identity',
    target: { key: 'email' },
    payload: { value: 'phase1@example.com' }
  }));
  assert.equal(runtime.getState().session.dirty, true);

  assert.throws(() => runtime.destroy(), /simulated persistence flush failure/);
  assert.equal(runtime.isDestroyed(), true);
  assert.doesNotThrow(() => runtime.destroy());

  const remounted = mountV2EditorRuntime(root, createRuntimeInput());
  assert.equal(remounted.isDestroyed(), false);
  remounted.destroy();
});

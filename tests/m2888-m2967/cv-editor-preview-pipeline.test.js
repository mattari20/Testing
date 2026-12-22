import test from 'node:test';
import assert from 'node:assert/strict';
import { createCVEditorRuntime } from '../../src/application/cv-editor-runtime.js';
import { createCVEditorPreviewPipeline } from '../../src/application/cv-editor-preview-pipeline.js';

const template = { id: 'test-template', version: '1.0.0' };

function createRuntime() {
  return createCVEditorRuntime({
    profileData: {
      careerData: {
        sections: [
          {
            id: 'summary',
            type: 'summary',
            title: 'Summary',
            fields: [{ id: 'summary-text', type: 'textarea', label: 'Summary', value: 'Original summary' }]
          }
        ]
      }
    }
  });
}

test('M2888-M2903 preview pipeline builds request from runtime', () => {
  const runtime = createRuntime();
  runtime.refresh();
  const pipeline = createCVEditorPreviewPipeline({ runtime, templateProvider: () => template });
  const result = pipeline.render();
  assert.equal(result.source.targetedCVId, runtime.getState().activeDocumentId);
});

test('M2904-M2919 preview pipeline carries pagination pages', () => {
  const runtime = createRuntime();
  runtime.refresh();
  const pipeline = createCVEditorPreviewPipeline({ runtime, templateProvider: () => template });
  const result = pipeline.render();
  assert.ok(Array.isArray(result.pages));
});

test('M2920-M2935 preview pipeline remains template-provider neutral', () => {
  const runtime = createRuntime();
  runtime.refresh();
  let calls = 0;
  const pipeline = createCVEditorPreviewPipeline({
    runtime,
    templateProvider: () => { calls += 1; return template; }
  });
  pipeline.render();
  assert.equal(calls, 1);
});

test('M2936-M2951 preview pipeline reads fresh runtime state', () => {
  const runtime = createRuntime();
  runtime.refresh();
  const pipeline = createCVEditorPreviewPipeline({ runtime, templateProvider: () => template });
  const before = pipeline.render();
  runtime.edit('section:summary', { title: 'Updated Summary' });
  const after = pipeline.render();
  assert.notEqual(before.source.masterProfileRevision, after.source.masterProfileRevision);
});

test('M2952-M2967 destroyed preview pipeline is fenced', () => {
  const runtime = createRuntime();
  const pipeline = createCVEditorPreviewPipeline({ runtime, templateProvider: () => template });
  pipeline.destroy();
  assert.equal(pipeline.render(), null);
});

test('M2968-M2983 template provider receives an isolated runtime snapshot', () => {
  const runtime = createRuntime();
  runtime.refresh();
  const originalTitle = runtime.getState().projection.sections[0].title;
  const pipeline = createCVEditorPreviewPipeline({
    runtime,
    templateProvider: state => {
      state.projection.sections[0].title = 'Provider Mutation';
      return template;
    }
  });
  pipeline.render();
  assert.equal(runtime.getState().projection.sections[0].title, originalTitle);
});

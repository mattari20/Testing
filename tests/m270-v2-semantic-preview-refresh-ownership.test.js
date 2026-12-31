import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const runtime = await readFile(new URL('../src/ui/editor-runtime.js', import.meta.url), 'utf8');
const preview = await readFile(new URL('../src/ui/editor-live-preview-runtime.js', import.meta.url), 'utf8');

test('the live preview runtime is the sole owner of command-triggered refreshes', () => {
  assert.match(preview, /surface\.subscribe\(\(state, command\) =>[\s\S]*?PREVIEW_COMMANDS\.has\(command\.type\)[\s\S]*?refresh\(\)/);
  assert.doesNotMatch(runtime, /refreshPreview\(\)/);
  assert.doesNotMatch(runtime, /render\(command\);\s*previewRuntime\?\.refresh/);
  assert.match(runtime, /previewRuntime\?\.refresh\(\)\.catch/);
});

test('editor rerenders do not start a second semantic preview revision for the same command', () => {
  const subscriptionStart = runtime.indexOf('const unsubscribe = mounted.surface.subscribe');
  const subscriptionEndCandidates = [
    runtime.indexOf('return Object.freeze({', subscriptionStart),
    runtime.indexOf('const runtime = Object.freeze({', subscriptionStart)
  ].filter(index => index >= 0);
  const subscriptionEnd = subscriptionEndCandidates.length
    ? Math.min(...subscriptionEndCandidates)
    : -1;
  assert.ok(subscriptionStart >= 0 && subscriptionEnd > subscriptionStart);
  const subscription = runtime.slice(subscriptionStart, subscriptionEnd);
  assert.match(subscription, /render\(command\)/);
  assert.doesNotMatch(subscription, /previewRuntime|refresh/);
});

test('preview runtime publishes a completed revision only after semantic sequence composition', () => {
  const completed = preview.indexOf('const completedOutputState = Object.freeze({');
  const sequence = preview.indexOf('createNativePreviewPageSequence({');
  const published = preview.indexOf('publishSemanticDiagnostics(latestSemanticFailure)');
  assert.ok(sequence >= 0 && completed > sequence && published > completed);
  assert.match(preview, /completedRevision: latestPreviewOutput\?\.revision/);
  assert.match(preview, /currentRevision: revision/);
});

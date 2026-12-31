import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const builder = await readFile(new URL('../builder.html', import.meta.url), 'utf8');

test('V2 export awaits a fresh preview revision before reading the canonical page contract', () => {
  const handlerStart = builder.indexOf("document.querySelector('#print-btn').addEventListener");
  const handlerEnd = builder.indexOf("const initialActive =", handlerStart);
  assert.ok(handlerStart >= 0 && handlerEnd > handlerStart, 'production export handler must exist');
  const handler = builder.slice(handlerStart, handlerEnd);
  const refresh = handler.indexOf('await previewRuntime.refresh()');
  const contract = handler.indexOf('refreshResult?.semanticOutputContract');
  assert.ok(refresh >= 0, 'export must await preview recomposition');
  assert.ok(contract > refresh, 'export must consume the contract returned by the completed refresh');
  assert.match(handler, /refreshResult\?\.outputState/);
  assert.doesNotMatch(handler, /currentDiagnostics\?\.currentRevision !== refreshResult\.revision/);
  assert.match(handler, /outputState\.revision !== refreshResult\.revision/);
  assert.match(handler, /refreshResult\?\.stale/);
});

test('V2 export reports semantic model and composition diagnostics instead of a generic refresh message', () => {
  const handlerStart = builder.indexOf("document.querySelector('#print-btn').addEventListener");
  const handlerEnd = builder.indexOf("const initialActive =", handlerStart);
  const handler = builder.slice(handlerStart, handlerEnd);
  assert.match(handler, /refreshResult\?\.diagnostics/);
  assert.match(handler, /semanticModelDiagnostics/);
  assert.match(handler, /semanticSequenceDiagnostics/);
  assert.match(handler, /Canonical semantic preview is not ready/);
});

test('V2 export retains the canonical source and consumer page-count integrity guards', () => {
  const handlerStart = builder.indexOf("document.querySelector('#print-btn').addEventListener");
  const handlerEnd = builder.indexOf("const initialActive =", handlerStart);
  const handler = builder.slice(handlerStart, handlerEnd);
  assert.match(handler, /pageSequenceSource !== 'canonical-semantic-page-model'/);
  assert.match(handler, /view\.pages\?\.length !== view\.pageCount/);
  assert.match(handler, /generateV2MobilePdf\(view,\s*\{\s*signal:\s*runtime\.signal\s*\}\)/);
  assert.match(handler, /printV2Desktop\(view,\s*\{\s*signal:\s*runtime\.signal\s*\}\)/);
});

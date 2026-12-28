import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const semanticModelSource = (await readFile(new URL('../src/layout/native-semantic-page-model.js', import.meta.url), 'utf8'))
  .replace(/^import .*;\n/gm, '').replace(/^export /gm, '');
const fragmentRendererSource = (await readFile(new URL('../src/layout/native-semantic-fragment-renderer.js', import.meta.url), 'utf8'))
  .replace(/^export /gm, '');
const outputContractSource = (await readFile(new URL('../src/layout/native-semantic-output-contract.js', import.meta.url), 'utf8'))
  .replace(/^import .*;\n/gm, '').replace(/^export /gm, '');

async function openFixture() {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.setContent('<div id="root"><header>Native header</header><main><section data-v2-layout-block data-v2-layout-block-id="a">Alpha</section><section data-v2-layout-block data-v2-layout-block-id="b">Bravo</section></main></div>');
  await page.addScriptTag({ content: semanticModelSource + '\nwindow.__assertModel = assertSharedSemanticPageModel;' });
  await page.addScriptTag({ content: fragmentRendererSource + '\nwindow.__compose = composeNativeSemanticPageFragments;' });
  await page.addScriptTag({ content: outputContractSource + '\nwindow.__createOutput = createNativeSemanticOutputContract;' });
  return { browser, page };
}

test('preview, print and PDF views share one canonical page sequence and model identity', async () => {
  const { browser, page } = await openFixture();
  try {
    const result = await page.evaluate(() => {
      const root = document.querySelector('#root');
      const blocks = [...root.querySelectorAll('[data-v2-layout-block]')];
      const sources = blocks.map(node => {
        const path = [];
        let current = node;
        while (current !== root) {
          path.unshift([...current.parentNode.childNodes].indexOf(current));
          current = current.parentNode;
        }
        return { id: node.dataset.v2LayoutBlockId, height: 100, geometry: { x: 0, y: node.getBoundingClientRect().top - root.getBoundingClientRect().top, width: 400, height: 100 }, sourcePath: path };
      });
      const model = Object.freeze({
        version: '1.0.0', status: 'ready', templateId: 'fixture', pageCount: 2,
        pages: [
          { index: 1, geometry: { width: 793.7, height: 1122.5, margins: { top: 48, right: 48, bottom: 48, left: 48 } }, columns: [{ fragments: [{ blockId: 'a', sourceStart: 0, sourceEnd: 100, height: 100, source: sources[0] }] }] },
          { index: 2, geometry: { width: 793.7, height: 1122.5, margins: { top: 48, right: 48, bottom: 48, left: 48 } }, columns: [{ fragments: [{ blockId: 'b', sourceStart: 0, sourceEnd: 100, height: 100, source: sources[1] }] }] }
        ]
      });
      const contract = window.__createOutput({ model, renderedRoot: root, document });
      const preview = contract.createConsumerView('preview');
      const print = contract.createConsumerView('print');
      const pdf = contract.createConsumerView('pdf');
      return {
        status: contract.status,
        pageCount: contract.pageCount,
        sameModel: preview.model === contract.model && print.model === contract.model && pdf.model === contract.model,
        indexes: [preview, print, pdf].map(view => view.pages.map(item => item.index)),
        ids: [preview, print, pdf].map(view => view.pages.map(item => item.sourceBlockIds)),
        independentNodes: preview.pages[0].element !== print.pages[0].element &&
          print.pages[0].element !== pdf.pages[0].element,
        supported: contract.supports('preview') && contract.supports('print') && contract.supports('pdf')
      };
    });
    assert.equal(result.status, 'ready');
    assert.equal(result.pageCount, 2);
    assert.equal(result.sameModel, true);
    assert.deepEqual(result.indexes, [[1, 2], [1, 2], [1, 2]]);
    assert.deepEqual(result.ids, [[['a'], ['b']], [['a'], ['b']], [['a'], ['b']]]);
    assert.equal(result.independentNodes, true);
    assert.equal(result.supported, true);
  } finally {
    await browser.close();
  }
});

test('unsupported partial native fragments return an explicit safe fallback', async () => {
  const { browser, page } = await openFixture();
  try {
    const result = await page.evaluate(() => {
      const root = document.querySelector('#root');
      const model = {
        version: '1.0.0', status: 'ready', templateId: 'fixture', pageCount: 1,
        pages: [{ index: 1, columns: [{ fragments: [{
          blockId: 'a', sourceStart: 0, sourceEnd: 40,
          source: { id: 'a', height: 100, geometry: { x: 0, y: 0, width: 100, height: 100 }, sourcePath: [1, 0] }
        }] }] }]
      };
      const contract = window.__createOutput({ model, renderedRoot: root, document });
      return { status: contract.status, pageCount: contract.pageCount, codes: contract.diagnostics.map(item => item.code) };
    });
    assert.equal(result.status, 'fallback-required');
    assert.equal(result.pageCount, 0);
    assert.ok(result.codes.includes('PARTIAL_NATIVE_BLOCK_UNSUPPORTED'));
    assert.ok(result.codes.includes('SEMANTIC_OUTPUT_COMPOSITION_INCOMPLETE'));
  } finally {
    await browser.close();
  }
});

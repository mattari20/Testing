import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';

const modelSource = (await readFile(new URL('../src/layout/native-semantic-page-model.js', import.meta.url), 'utf8')).replace(/^import .*;\n/gm, '').replace(/^export /gm, '');
const fragmentSource = (await readFile(new URL('../src/layout/native-semantic-fragment-renderer.js', import.meta.url), 'utf8')).replace(/^export /gm, '');
const contractSource = (await readFile(new URL('../src/layout/native-semantic-output-contract.js', import.meta.url), 'utf8')).replace(/^import .*;\n/gm, '').replace(/^export /gm, '');
const sequenceSource = (await readFile(new URL('../src/layout/native-preview-page-sequence.js', import.meta.url), 'utf8')).replace(/^import .*;\n/gm, '').replace(/^export /gm, '');

test('live preview sequence uses canonical multi-page model when native composition is complete', async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1000, height: 1200 } });
    await page.setContent('<div id="root" data-v2-template-id="fixture" style="position:relative;width:793px;height:900px"><header>Native header</header><main><section data-v2-layout-block data-v2-layout-block-id="first" style="height:420px">First content</section><section data-v2-layout-block data-v2-layout-block-id="second" style="height:420px">Second content</section></main></div>');
    await page.addScriptTag({ content: modelSource + '\nwindow.__assertModel=assertSharedSemanticPageModel;' });
    await page.addScriptTag({ content: fragmentSource + '\nwindow.__compose=composeNativeSemanticPageFragments;' });
    await page.addScriptTag({ content: contractSource + '\nwindow.__createContract=createNativeSemanticOutputContract;' });
    await page.addScriptTag({ content: sequenceSource + '\nwindow.__sequence=createNativePreviewPageSequence;' });
    const result = await page.evaluate(() => {
      const root = document.querySelector('#root');
      const rootRect = root.getBoundingClientRect();
      const blocks = [...root.querySelectorAll('[data-v2-layout-block]')];
      const sources = blocks.map(node => {
        const path = []; let current = node;
        while (current !== root) { path.unshift([...current.parentNode.childNodes].indexOf(current)); current = current.parentNode; }
        const rect = node.getBoundingClientRect();
        return { id: node.dataset.v2LayoutBlockId, height: rect.height,
          geometry: { x: rect.left-rootRect.left, y: rect.top-rootRect.top, width: rect.width, height: rect.height }, sourcePath: path };
      });
      const model = { version:'1.0.0',status:'ready',templateId:'fixture',pageCount:2,pages:[
        {index:1,geometry:{width:793,height:800,margins:{top:40,right:40,bottom:40,left:40}},columns:[{id:'main',fragments:[{blockId:'first',sourceStart:0,sourceEnd:420,height:420,source:sources[0]}]}]},
        {index:2,geometry:{width:793,height:800,margins:{top:40,right:40,bottom:40,left:40}},columns:[{id:'main',fragments:[{blockId:'second',sourceStart:0,sourceEnd:420,height:420,source:sources[1]}]}]}
      ]};
      const sequence = window.__sequence({model,renderedRoot:root,document});
      return {status:sequence.status,pageCount:sequence.view?.pageCount||0,
        pageIds:sequence.view?.pages.map(item=>item.sourceBlockIds)||[],
        headers:sequence.view?.pages.map(item=>item.element.querySelector('header')?.textContent.trim())||[]};
    });
    assert.equal(result.status,'ready');
    assert.equal(result.pageCount,2);
    assert.deepEqual(result.pageIds,[['first'],['second']]);
    assert.deepEqual(result.headers,['Native header','Native header']);
  } finally { await browser.close(); }
});

test('incomplete semantic model explicitly requests legacy preview fallback', async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.setContent('<div id="root"></div>');
    await page.addScriptTag({ content: fragmentSource + '\nwindow.__compose=composeNativeSemanticPageFragments;' });
    await page.addScriptTag({ content: contractSource + '\nwindow.__createContract=createNativeSemanticOutputContract;' });
    await page.addScriptTag({ content: sequenceSource + '\nwindow.__sequence=createNativePreviewPageSequence;' });
    const result = await page.evaluate(() => window.__sequence({model:{status:'fallback-required',diagnostics:[{code:'NO_SEMANTIC_BLOCK_MARKERS'}]}}));
    assert.equal(result.status,'fallback-required');
    assert.equal(result.view,null);
    assert.equal(result.diagnostics[0].code,'NO_SEMANTIC_BLOCK_MARKERS');
  } finally { await browser.close(); }
});

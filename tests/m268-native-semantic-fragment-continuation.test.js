import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { createSemanticPageLayout } from '../src/layout/semantic-page-engine.js';
import { readFile } from 'node:fs/promises';

const adapterSource = (await readFile(new URL('../src/layout/native-template-semantic-adapter.js', import.meta.url), 'utf8')).replace(/^export /gm, '');
const rendererSource = (await readFile(new URL('../src/layout/native-semantic-fragment-renderer.js', import.meta.url), 'utf8')).replace(/^export /gm, '');

test('native composer preserves oversized semantic content as clipped continuation fragments', async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 900, height: 900 } });
    await page.setContent(`
      <style>
        * { box-sizing: border-box; }
        #native { position: relative; width: 300px; min-height: 300px; }
        [data-v2-layout-block] { width: 280px; }
        .part { height: 90px; width: 280px; border: 1px solid #222; }
      </style>
      <main id="native" data-v2-template-root data-v2-template-id="fixture">
        <section data-v2-layout-block data-v2-layout-block-id="experience-long" data-v2-layout-kind="experience-entry">
          <div class="part">Entry part one</div>
          <div class="part">Entry part two</div>
          <div class="part">Entry part three</div>
        </section>
      </main>`, { waitUntil: 'load' });
    await page.addScriptTag({ content: adapterSource + '\\nwindow.__extract = extractNativeTemplateSemanticBlocks;' });
    await page.addScriptTag({ content: rendererSource + '\\nwindow.__compose = composeNativeSemanticPageFragments;' });

    const result = await page.evaluate(() => {
      const root = document.querySelector('#native');
      const extraction = window.__extract(root, { allowMeasuredChildSplits: true });
      const block = extraction.columns[0].blocks[0];
      const layout = window.__layout(block);
      return { block, layout };
    }).catch(async () => null);

    // Build the canonical plan in Node using the measured browser block.
    const measured = await page.evaluate(() => {
      const root = document.querySelector('#native');
      const extraction = window.__extract(root, { allowMeasuredChildSplits: true });
      return { templateId: extraction.templateId, block: extraction.columns[0].blocks[0] };
    });
    assert.ok(measured.block.splitPoints.length >= 2, 'fixture must expose approved child split boundaries');
    const layout = createSemanticPageLayout({
      page: { width: 300, height: 200, margins: { top: 20, right: 10, bottom: 20, left: 10 } },
      blocks: [{ id: measured.block.id, type: measured.block.type, sectionId: measured.block.sectionId,
        height: measured.block.height, splittable: true, splitPoints: measured.block.splitPoints }]
    });
    assert.ok(layout.pageCount >= 2, 'oversized block must continue onto another page');
    assert.equal(layout.diagnostics.length, 0);

    const composed = await page.evaluate(({ block, pages, count }) => {
      const root = document.querySelector('#native');
      const model = { status: 'ready', templateId: 'fixture', pageCount: count,
        pages: pages.map((item, index) => ({ index: index + 1,
          geometry: { width: 300, height: 200, margins: { top: 20, right: 10, bottom: 20, left: 10 } },
          columns: [{ id: 'main', fragments: item.fragments.map(fragment => ({ ...fragment, source: block })) }],
          pageNumber: { visible: false }, border: { supported: false } })) };
      const output = window.__compose(model, root, document);
      return { status: output.status, diagnostics: output.diagnostics,
        pages: output.pages.map(item => ({ ids: item.sourceBlockIds,
          ranges: [...item.element.querySelectorAll('[data-v2-semantic-fragment-range]')].map(node => node.getAttribute('data-v2-semantic-fragment-range')),
          clipped: [...item.element.querySelectorAll('[data-v2-semantic-fragment-range]')].every(node => node.style.clipPath.startsWith('inset(')) })) };
    }, { block: measured.block, pages: layout.pages, count: layout.pageCount });

    assert.equal(composed.status, 'ready', JSON.stringify(composed.diagnostics));
    assert.equal(composed.pages.length, layout.pageCount);
    assert.ok(composed.pages.every(item => item.ids.includes(measured.block.id)));
    assert.ok(composed.pages.every(item => item.clipped));
    assert.equal(composed.pages.flatMap(item => item.ranges).length, layout.pageCount);
  } finally {
    await browser.close();
  }
});

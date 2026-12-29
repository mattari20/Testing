import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createSemanticPageLayout } from '../src/layout/semantic-page-engine.js';

const extractorSource = (await readFile(new URL('../src/layout/native-template-semantic-adapter.js', import.meta.url), 'utf8'))
  .replace(/^export /gm, '');
const rendererSource = (await readFile(new URL('../src/layout/native-semantic-fragment-renderer.js', import.meta.url), 'utf8'))
  .replace(/^export /gm, '');

const templates = [
  ['t01-modern-minimalist-cv-design_ats', 't01-modern-minimalist-cv-design_ats.html'],
  ['t01-modern-minimalist-cv-design_simple', 't01-modern-minimalist-cv-design_simple.html'],
  ['t01-modern-minimalist-cv-design_modern', 't01-modern-minimalist-cv-design_modern.html'],
  ['t02-professional-cv-design_modern', 't02-professional-cv-design_modern.html'],
  ['t03-professional-cv-design_modern', 't03-professional-cv-design_modern.html'],
  ['t04-modern-blue-corporate_modern', 't04-modern-blue-corporate_modern.html'],
  ['t05-simple-cv-graphic-web-designer_modern', 't05-simple-cv-graphic-web-designer_modern.html'],
  ['t06-professional-cv-graphic-designer_modern', 't06-professional-cv-graphic-designer_modern.html'],
  ['t07-professional-cv-store-manager-incharge_modern', 't07-professional-cv-store-manager-incharge_modern.html']
];

async function extractMeasuredTemplate(page, expectedTemplateId) {
  return page.evaluate(async expectedId => {
    const root = document.querySelector('[data-v2-template-root]');
    if (!root || root.dataset.v2TemplateId !== expectedId) {
      throw new Error('Native template identity mismatch: ' + expectedId);
    }
    await document.fonts.ready;
    root.querySelectorAll('img').forEach(image => image.remove());

    // Deterministic long-content fixture: expand independently measured
    // semantic blocks while preserving the native template's column structure.
    const candidates = [...root.querySelectorAll('[data-v2-layout-block], [data-v2-repeat]')];
    for (const node of candidates) {
      node.style.setProperty('min-height', '460px', 'important');
      node.style.setProperty('box-sizing', 'border-box', 'important');
    }

    const extraction = window.__extractNative(root);
    if (extraction.templateId !== expectedId) throw new Error('Semantic extraction lost template identity.');
    return {
      templateId: extraction.templateId,
      blockCount: extraction.blockCount,
      columns: extraction.columns.map(column => ({ id: column.id, blocks: column.blocks }))
    };
  }, expectedTemplateId);
}

for (const [templateId, filename] of templates) {
  test('M244 measured semantic pagination preserves every native block across A4 pages: ' + templateId, async () => {
    const browser = await chromium.launch({ headless: true });
    try {
      const page = await browser.newPage({ viewport: { width: 1280, height: 1500 } });
      const html = await readFile(new URL('../src/templates/assets/v2/' + filename, import.meta.url), 'utf8');
      await page.setContent(html, { waitUntil: 'load' });
      await page.addScriptTag({ content: extractorSource + '\nwindow.__extractNative = extractNativeTemplateSemanticBlocks;' });
      await page.addScriptTag({ content: rendererSource + '\nwindow.__composeNative = composeNativeSemanticPageFragments;' });

      const extraction = await extractMeasuredTemplate(page, templateId);
      const sourceIds = extraction.columns.flatMap(column => column.blocks.map(block => block.id));
      assert.ok(sourceIds.length >= 3, 'template must expose independently measurable semantic blocks: ' + templateId);

      const pageGeometry = {
        width: 793.7008,
        height: 1122.5197,
        margins: { top: 48, right: 48, bottom: 48, left: 48 }
      };
      const columnPlans = extraction.columns.map(column => ({
        id: column.id,
        blocks: column.blocks,
        plan: createSemanticPageLayout({
          page: pageGeometry,
          blocks: column.blocks.map(block => ({
            id: block.id,
            type: block.type,
            sectionId: block.sectionId,
            height: block.height,
            keepTogether: block.keepTogether,
            keepWithNext: block.keepWithNext,
            splittable: block.splittable,
            splitPoints: block.splitPoints,
            metadata: block.metadata
          }))
        })
      }));
      const pageCount = Math.max(1, ...columnPlans.map(item => item.plan.pageCount));
      assert.ok(pageCount >= 2, 'long-content fixture must produce continuation pages: ' + templateId);
      for (const column of columnPlans) {
        assert.deepEqual(column.plan.diagnostics, [], 'pagination must not need overflow fallback for ' + templateId + '/' + column.id);
        assert.ok(column.plan.pages.every(item => !item.hasOverflow), 'no page may silently overflow for ' + templateId + '/' + column.id);
      }

      const sourceById = new Map(extraction.columns.flatMap(column => column.blocks.map(block => [block.id, block])));
      const pages = Array.from({ length: pageCount }, (_, index) => ({
        index: index + 1,
        geometry: pageGeometry,
        pageNumber: { visible: false, placement: null },
        border: { supported: false, width: 0 },
        columns: columnPlans.map(column => {
          const planned = column.plan.pages[index];
          return {
            id: column.id,
            fragments: (planned?.fragments || []).map(fragment => ({
              ...fragment,
              source: sourceById.get(fragment.blockId)
            }))
          };
        })
      }));

      const composed = await page.evaluate(({ expectedId, pageModels, count }) => {
        const root = document.querySelector('[data-v2-template-root]');
        const result = window.__composeNative({
          status: 'ready',
          templateId: expectedId,
          pageCount: count,
          pages: pageModels
        }, root, document);
        return {
          status: result.status,
          diagnostics: result.diagnostics,
          pages: result.pages.map(item => ({
            index: item.index,
            sourceBlockIds: item.sourceBlockIds,
            rootTemplateId: item.element.querySelector('[data-v2-template-root]')?.dataset.v2TemplateId || null,
            pageWidth: Number.parseFloat(item.element.style.width),
            pageHeight: Number.parseFloat(item.element.style.height),
            pageNumberCount: item.element.querySelectorAll('[data-v2-semantic-page-number]').length,
            borderCount: item.element.querySelectorAll('[data-v2-semantic-page-border]').length
          }))
        };
      }, { expectedId: templateId, pageModels: pages, count: pageCount });

      assert.equal(composed.status, 'ready', JSON.stringify(composed.diagnostics));
      assert.equal(composed.pages.length, pageCount);
      const renderedIds = composed.pages.flatMap(item => item.sourceBlockIds);
      assert.equal(renderedIds.length, sourceIds.length, 'every source block must be rendered exactly once');
      assert.deepEqual([...renderedIds].sort(), [...sourceIds].sort(), 'no native semantic block may be dropped or duplicated');
      assert.equal(new Set(renderedIds).size, sourceIds.length, 'semantic block ownership must be unique across pages');
      for (const renderedPage of composed.pages) {
        assert.equal(renderedPage.rootTemplateId, templateId, 'continuation page must retain the native template shell');
        assert.ok(Math.abs(renderedPage.pageWidth - 793.7008) < 1, JSON.stringify(renderedPage));
        assert.ok(Math.abs(renderedPage.pageHeight - 1122.5197) < 1, JSON.stringify(renderedPage));
        assert.equal(renderedPage.pageNumberCount, 0, 'unsupported page numbering must not be injected');
        assert.equal(renderedPage.borderCount, 0, 'unsupported page borders must not be injected');
      }
    } finally {
      await browser.close();
    }
  });
}

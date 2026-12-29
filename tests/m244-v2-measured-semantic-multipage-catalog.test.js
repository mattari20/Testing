import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const extractorSource = (await readFile(new URL('../src/layout/native-template-semantic-adapter.js', import.meta.url), 'utf8'))
  .replace(/^export /gm, '');
const plannerSource = (await readFile(new URL('../src/layout/semantic-page-engine.js', import.meta.url), 'utf8'))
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

async function buildMeasuredMultiPageModel(page, expectedTemplateId) {
  return page.evaluate(async expectedId => {
    const root = document.querySelector('[data-v2-template-root]');
    if (!root || root.dataset.v2TemplateId !== expectedId) {
      throw new Error('Native template identity mismatch: ' + expectedId);
    }
    await document.fonts.ready;
    root.querySelectorAll('img').forEach(image => image.remove());

    // Deterministic long-content fixture: expand each independently measured
    // semantic block while preserving its native template and column structure.
    const candidates = [...root.querySelectorAll('[data-v2-layout-block], [data-v2-repeat]')];
    for (const node of candidates) {
      node.style.setProperty('min-height', '460px', 'important');
      node.style.setProperty('box-sizing', 'border-box', 'important');
    }

    const extraction = window.__extractNative(root);
    if (extraction.templateId !== expectedId) throw new Error('Semantic extraction lost template identity.');
    if (extraction.blockCount < 3) {
      throw new Error('Insufficient semantic blocks for a meaningful multi-page fixture: ' + extraction.blockCount);
    }

    const pageGeometry = {
      width: 793.7008,
      height: 1122.5197,
      margins: { top: 48, right: 48, bottom: 48, left: 48 }
    };
    const plannerSanity = window.__planSemanticPages({ page: pageGeometry, blocks: [
      { id: 'sanity-a', height: 460 }, { id: 'sanity-b', height: 460 }, { id: 'sanity-c', height: 460 }
    ] });
    const columnPlans = extraction.columns.map(column => {
      const plan = window.__planSemanticPages({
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
      });
      return { id: column.id, blocks: column.blocks, plan };
    });
    const pageCount = Math.max(1, ...columnPlans.map(item => item.plan.pageCount));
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

    const composed = window.__composeNative({
      status: 'ready',
      templateId: expectedId,
      pageCount,
      pages
    }, root, document);

    const sourceIds = extraction.columns.flatMap(column => column.blocks.map(block => block.id));
    return {
      templateId: expectedId,
      sourceIds,
      sourceCount: sourceIds.length,
      pageCount,
      plannerSanity: { pageCount: plannerSanity.pageCount, pageConfig: plannerSanity.page, details: plannerSanity.pages.map(page => ({ contentHeight: page.contentHeight, usedHeight: page.usedHeight, fragments: page.fragments.length })) },
      pageModels: pages,
      plans: columnPlans.map(item => ({
        columnId: item.id,
        pageCount: item.plan.pageCount,
        pageDetails: item.plan.pages.map(page => ({ contentHeight: page.contentHeight, usedHeight: page.usedHeight, fragments: page.fragments.length })),
        diagnostics: item.plan.diagnostics,
        overflows: item.plan.pages.filter(page => page.hasOverflow).length
      })),
      composedStatus: composed.status,
      diagnostics: composed.diagnostics,
      composedPages: composed.pages.map(item => ({
        index: item.index,
        sourceBlockIds: item.sourceBlockIds,
        rootTemplateId: item.element.querySelector('[data-v2-template-root]')?.dataset.v2TemplateId || null,
        pageWidth: Number.parseFloat(item.element.style.width),
        pageHeight: Number.parseFloat(item.element.style.height),
        pageNumberCount: item.element.querySelectorAll('[data-v2-semantic-page-number]').length,
        borderCount: item.element.querySelectorAll('[data-v2-semantic-page-border]').length
      }))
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
      await page.addScriptTag({ content: plannerSource + '\nwindow.__planSemanticPages = createSemanticPageLayout;' });
      await page.addScriptTag({ content: rendererSource + '\nwindow.__composeNative = composeNativeSemanticPageFragments;' });

      const evidence = await buildMeasuredMultiPageModel(page, templateId);
      assert.equal(evidence.templateId, templateId);
      assert.ok(evidence.sourceCount >= 3, JSON.stringify(evidence));
      assert.ok(evidence.pageCount >= 2, 'long-content fixture must produce continuation pages; planner sanity=' + JSON.stringify(evidence.plannerSanity) + '; column plans=' + JSON.stringify(evidence.plans));
      assert.equal(evidence.composedStatus, 'ready', JSON.stringify(evidence.diagnostics));
      assert.equal(evidence.composedPages.length, evidence.pageCount);
      assert.deepEqual(evidence.plans.map(item => item.diagnostics), evidence.plans.map(() => []));
      assert.deepEqual(evidence.plans.map(item => item.overflows), evidence.plans.map(() => 0));

      const renderedIds = evidence.composedPages.flatMap(item => item.sourceBlockIds);
      assert.equal(renderedIds.length, evidence.sourceCount, 'every source block must be rendered exactly once');
      assert.deepEqual([...renderedIds].sort(), [...evidence.sourceIds].sort(), 'no native semantic block may be dropped or duplicated');
      assert.equal(new Set(renderedIds).size, evidence.sourceCount, 'semantic block ownership must be unique across pages');
      for (const renderedPage of evidence.composedPages) {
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

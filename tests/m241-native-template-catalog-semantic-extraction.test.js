import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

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

const adapterSource = await readFile(
  new URL('../src/layout/native-template-semantic-adapter.js', import.meta.url), 'utf8'
);
const browserAdapter = adapterSource.replace(/^export /gm, '') +
  '\nwindow.nativeSemanticAdapter = { extractNativeTemplateSemanticBlocks, waitForNativeTemplateAssets };';

test('Phase 2: every published native V2 template exposes measurable semantic blocks', async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    for (const [templateId, filename] of templates) {
      const html = await readFile(
        new URL('../src/templates/assets/v2/' + filename, import.meta.url), 'utf8'
      );
      const page = await browser.newPage({ viewport: { width: 1440, height: 1600 } });
      try {
        await page.setContent(html, { waitUntil: 'load' });
        await page.evaluate(() => {
          document.querySelectorAll('[data-v2-repeat]').forEach((entry, index) => {
            const fields = entry.querySelectorAll('[data-v2-entry-value], [data-v2-item-value]');
            fields.forEach((field, fieldIndex) => {
              field.textContent = 'Semantic extraction fixture ' + (index + 1) + '.' + (fieldIndex + 1);
            });
            if (!fields.length && !entry.textContent.trim()) {
              entry.textContent = 'Semantic extraction fixture ' + (index + 1);
            }
          });
        });
        await page.addScriptTag({ content: browserAdapter });
        const result = await page.evaluate(async expectedTemplateId => {
          const root = document.querySelector('[data-v2-template-root]');
          if (!root) throw new Error('Native template root marker missing');
          await window.nativeSemanticAdapter.waitForNativeTemplateAssets(root);
          const extraction = window.nativeSemanticAdapter.extractNativeTemplateSemanticBlocks(root);
          const blocks = extraction.columns.flatMap(column => column.blocks);
          return {
            templateId: extraction.templateId,
            rootWidth: extraction.geometry.width,
            rootHeight: extraction.geometry.height,
            blockCount: extraction.blockCount,
            columnCount: extraction.columns.length,
            ids: blocks.map(block => block.id),
            blocks: blocks.map(block => ({
              id: block.id,
              type: block.type,
              sectionId: block.sectionId,
              width: block.geometry.width,
              height: block.geometry.height,
              sourcePath: block.sourcePath,
              marker: block.metadata.marker
            }))
          };
        }, templateId);

        assert.equal(result.templateId, templateId, templateId + ': template identity must be retained');
        assert.ok(result.rootWidth > 0 && result.rootHeight > 0,
          templateId + ': rendered template root must have measurable geometry');
        assert.ok(result.blockCount >= 4,
          templateId + ': expected native semantic block coverage, got ' + result.blockCount);
        assert.ok(result.columnCount >= 1,
          templateId + ': at least one semantic column must be extracted');
        assert.equal(new Set(result.ids).size, result.ids.length,
          templateId + ': semantic block identifiers must be unique');
        for (const block of result.blocks) {
          assert.ok(block.width > 0 && block.height > 0,
            templateId + ': block ' + block.id + ' must have positive measured geometry');
          assert.ok(Array.isArray(block.sourcePath),
            templateId + ': block ' + block.id + ' must retain its source DOM path');
          assert.ok(block.sectionId || block.type,
            templateId + ': block ' + block.id + ' must retain semantic ownership or type');
        }
        assert.ok(result.blocks.some(block => block.marker === 'repeat'),
          templateId + ': repeated template content must be represented as independent semantic blocks');
      } catch (error) {
        throw new Error('Phase 2 semantic extraction failed for ' + templateId + ': ' + error.message);
      } finally {
        await page.close();
      }
    }
  } finally {
    await browser.close();
  }
});

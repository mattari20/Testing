import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const adapterSource = await readFile(new URL('../src/layout/native-template-semantic-adapter.js', import.meta.url), 'utf8');
const browserAdapter = adapterSource.replace(/^export /gm, '') +
  '\nwindow.nativeSemanticAdapter = { extractNativeTemplateSemanticBlocks, waitForNativeTemplateAssets };';

async function inspectTemplate(browser, path) {
  const html = await readFile(new URL('../' + path, import.meta.url), 'utf8');
  const page = await browser.newPage({ viewport: { width: 1280, height: 1500 } });
  await page.setContent(html, { waitUntil: 'load' });
  await page.addScriptTag({ content: browserAdapter });
  const result = await page.evaluate(async () => {
    const root = document.querySelector('[data-v2-template-root]');
    if (!root) throw new Error('Native template root marker missing');
    await window.nativeSemanticAdapter.waitForNativeTemplateAssets(root);
    const extracted = window.nativeSemanticAdapter.extractNativeTemplateSemanticBlocks(root);
    return {
      templateId: extracted.templateId,
      geometry: extracted.geometry,
      blockCount: extracted.blockCount,
      columns: extracted.columns.map(column => ({ id: column.id, count: column.blocks.length })),
      ids: extracted.columns.flatMap(column => column.blocks.map(block => block.id))
    };
  });
  await page.close();
  return result;
}

test('real Chromium measurement extracts native T01 template semantic blocks', async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const result = await inspectTemplate(browser, 'src/templates/assets/v2/t01-modern-minimalist-cv-design_modern.html');
    assert.ok(result.geometry.width > 0);
    assert.ok(result.blockCount >= 4);
    assert.ok(result.ids.some(id => id.includes('experience')));
    assert.ok(result.ids.some(id => id.includes('education')));
  } finally { await browser.close(); }
});

test('real Chromium measurement retains spatial columns in native T05 template', async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const result = await inspectTemplate(browser, 'src/templates/assets/v2/t05-simple-cv-graphic-web-designer_modern.html');
    assert.ok(result.geometry.width > 0);
    assert.ok(result.blockCount >= 3);
    assert.ok(result.columns.length >= 1);
    assert.equal(new Set(result.ids).size, result.ids.length);
  } finally { await browser.close(); }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';

const extractorSource = (await readFile(new URL('../src/layout/native-template-semantic-adapter.js', import.meta.url), 'utf8'))
  .replace(/^export /gm, '');
const fragmentSource = (await readFile(new URL('../src/layout/native-semantic-fragment-renderer.js', import.meta.url), 'utf8'))
  .replace(/^export /gm, '');
const mobileSource = '(function () {\\n' + (await readFile(new URL('../src/export/v2-mobile-pdf-engine.js', import.meta.url), 'utf8'))
  .replace('export async function generateV2MobilePdf', 'window.generateV2MobilePdf = async function generateV2MobilePdf') + '\\n})();';
const desktopSource = '(function () {\\n' + (await readFile(new URL('../src/export/v2-desktop-print-engine.js', import.meta.url), 'utf8'))
  .replace('export async function printV2Desktop', 'window.printV2Desktop = async function printV2Desktop') + '\\n})();';
const html2canvasSource = await readFile(new URL('../node_modules/html2canvas/dist/html2canvas.min.js', import.meta.url), 'utf8');
const jsPdfSource = await readFile(new URL('../node_modules/jspdf/dist/jspdf.umd.min.js', import.meta.url), 'utf8');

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

async function openNativeTemplate(templateId, filename) {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({
    viewport: { width: 1280, height: 1500 },
    acceptDownloads: true
  });
  await page.addInitScript(() => {
    if (window.parent !== window) {
      window.print = () => {
        window.parent.__v2M234PrintEvidence = {
          pageCount: document.querySelectorAll('[data-v2-desktop-print-page]').length,
          pages: [...document.querySelectorAll('[data-v2-desktop-print-page]')].map(node => ({
            templateId: node.querySelector('[data-v2-template-root]')?.dataset.v2TemplateId || null,
            furnitureCount: node.querySelectorAll('header, footer, [data-v2-section="identity"], [class*="name"]').length
          }))
        };
        setTimeout(() => window.dispatchEvent(new Event('afterprint')), 0);
      };
    }
  });
  await page.setContent(await readFile(new URL('../src/templates/assets/v2/' + filename, import.meta.url), 'utf8'), { waitUntil: 'load' });
  await page.addScriptTag({ content: extractorSource + '\nwindow.__extractNative = extractNativeTemplateSemanticBlocks;' });
  await page.addScriptTag({ content: fragmentSource + '\nwindow.__composeNative = composeNativeSemanticPageFragments;' });
  await page.addScriptTag({ content: html2canvasSource });
  await page.addScriptTag({ content: jsPdfSource });
  await page.addScriptTag({ content: mobileSource });
  await page.addScriptTag({ content: desktopSource });
  return { browser, page, templateId };
}

async function buildTwoPageNativeView(page, templateId) {
  return page.evaluate(async (expectedId) => {
    const root = document.querySelector('[data-v2-template-root]');
    if (!root || root.dataset.v2TemplateId !== expectedId) throw new Error('Native template identity mismatch: ' + expectedId);
    root.querySelectorAll('img').forEach(image => image.remove());
    if (expectedId === 't01-modern-minimalist-cv-design_simple') {
      root.style.setProperty('--simple-accent-soft', '#eaf0f8');
      root.querySelectorAll('.simple-tag').forEach(node => node.style.setProperty('border-color', '#c3ccda', 'important'));
    }
    root.querySelectorAll('[data-v2-value]').forEach((field, index) => {
      field.textContent = ({
        'identity.fullName': 'M234 Continuation Candidate',
        'identity.jobTitle': 'Native Template Continuation Verification',
        'identity.email': 'candidate@example.test',
        'identity.phone': '+92 300 0000000',
        'identity.location': 'Lahore, Pakistan'
      })[field.getAttribute('data-v2-value')] || ('Continuation fixture ' + (index + 1));
    });

    const extraction = window.__extractNative(root);
    const allBlocks = extraction.columns.flatMap(column => column.blocks.map(block => ({ ...block, columnId: column.id })));
    if (allBlocks.length < 2) throw new Error('Template does not expose enough independent semantic blocks for a two-page continuation fixture: ' + expectedId);

    const midpoint = Math.ceil(allBlocks.length / 2);
    const pageModels = [allBlocks.slice(0, midpoint), allBlocks.slice(midpoint)].map((selected, pageIndex) => {
      const columns = extraction.columns.map(column => ({
        id: column.id,
        fragments: selected.filter(block => block.columnId === column.id).map(block => ({
          blockId: block.id,
          sourceStart: 0,
          sourceEnd: block.height,
          height: block.height,
          source: block
        }))
      }));
      return {
        index: pageIndex + 1,
        geometry: {
          width: 793.7008,
          height: 1122.5197,
          margins: { top: 48, right: 48, bottom: 48, left: 48 }
        },
        pageNumber: { visible: false, placement: null },
        border: { supported: false, width: 0 },
        columns
      };
    });
    const model = {
      status: 'ready',
      templateId: expectedId,
      pageCount: 2,
      pages: pageModels
    };
    const composed = window.__composeNative(model, root, document);
    if (composed.status !== 'ready' || composed.pages.length !== 2) {
      throw new Error('Native two-page composition failed for ' + expectedId + ': ' + JSON.stringify(composed.diagnostics));
    }
    const views = composed.pages.map((item, index) => ({
      index,
      sourceBlockIds: item.sourceBlockIds,
      element: item.element
    }));
    const pdfView = {
      consumer: 'pdf',
      pageCount: 2,
      model: { pageCount: 2, candidateName: 'M234 Continuation Candidate', pages: [{ index: 0 }, { index: 1 }] },
      pages: views
    };
    let output;
    try {
      output = await window.generateV2MobilePdf(pdfView, { document, candidateName: 'M234 Continuation Candidate' });
    } catch (error) {
      throw new Error('M234 mobile PDF adapter rejected the native continuation view: ' + (error?.message || error));
    }
    const printView = { ...pdfView, consumer: 'print', pages: views.map(item => ({ ...item, element: item.element.cloneNode(true) })) };
    let printOutput;
    try {
      printOutput = await window.printV2Desktop(printView, { document, candidateName: 'M234 Continuation Candidate' });
    } catch (error) {
      throw new Error('M234 desktop print adapter rejected the native continuation view: ' + (error?.message || error));
    }
    await new Promise(resolve => setTimeout(resolve, 30));
    return { output, printOutput, printEvidence: window.__v2M234PrintEvidence || null,
      evidence: {
        templateId: expectedId,
        extractedBlockCount: allBlocks.length,
        sourceIds: allBlocks.map(block => block.id),
        pageIds: views.map(item => item.sourceBlockIds),
        nativeRoots: views.map(item => item.element.querySelector('[data-v2-template-root]')?.dataset.v2TemplateId || null),
        nativeFurnitureCounts: views.map(item => item.element.querySelectorAll('header, footer, [data-v2-section="identity"], [class*="name"]').length),
        numberCount: views.map(item => item.element.querySelectorAll('[data-v2-semantic-page-number]').length),
        borderCount: views.map(item => item.element.querySelectorAll('[data-v2-semantic-page-border]').length)
      }
    };
  }, templateId);
}

for (const [templateId, filename] of templates) {
  test('M234 multi-page continuation preserves native shell for ' + templateId, async () => {
    const { browser, page } = await openNativeTemplate(templateId, filename);
    const tempDir = await mkdtemp(join(tmpdir(), 'cv-v2-m234-'));
    try {
      const downloadPromise = page.waitForEvent('download').catch(error => ({ error }));
      const built = await buildTwoPageNativeView(page, templateId);
      const output = built.output;
      assert.equal(output.status, 'generated');
      assert.equal(output.pageCount, 2);
      const download = await downloadPromise;
      assert.ok(!download.error, 'two-page native PDF download must occur');
      const filePath = join(tempDir, templateId + '-continuation.pdf');
      await download.saveAs(filePath);
      const bytes = await readFile(filePath);
      const pdf = bytes.toString('latin1');
      assert.equal(bytes.subarray(0, 5).toString('ascii'), '%PDF-');
      assert.equal((pdf.match(/\/Type\s*\/Page\b/g) || []).length, 2);
      assert.equal([...pdf.matchAll(/\/MediaBox\s*\[([^\]]+)\]/g)].length, 2);

      const e = built.evidence;
      assert.equal(e.nativeRoots.length, 2);
      assert.deepEqual(e.nativeRoots, [templateId, templateId]);
      assert.ok(e.nativeFurnitureCounts.every(count => count > 0), 'each continuation page must retain native template identity/header/footer furniture');
      assert.equal(built.printOutput.status, 'print-dialog-opened');
      assert.equal(built.printOutput.pageCount, 2);
      assert.equal(built.printEvidence?.pageCount, 2, 'desktop print must receive both semantic pages');
      assert.deepEqual(built.printEvidence?.pages.map(item => item.templateId), [templateId, templateId]);
      assert.ok(built.printEvidence.pages.every(item => item.furnitureCount > 0), 'desktop print must preserve native template furniture');
      assert.deepEqual(e.numberCount, [0, 0], 'unsupported template page numbers must not be injected');
      assert.deepEqual(e.borderCount, [0, 0], 'unsupported template borders must not be injected');
      assert.deepEqual([...e.pageIds[0], ...e.pageIds[1]].sort(), [...e.sourceIds].sort(), 'every native semantic block must be assigned exactly once');
      assert.equal(new Set([...e.pageIds[0], ...e.pageIds[1]]).size, e.sourceIds.length);
    } finally {
      await browser.close();
      await rm(tempDir, { recursive: true, force: true });
    }
  });
}

test('M234 renders supported page numbers and borders, but suppresses page numbers for a single page', async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.setContent('<div id="root"><header>Template header</header><main><section data-v2-layout-block data-v2-layout-block-id="a" style="height:40px">Alpha</section><section data-v2-layout-block data-v2-layout-block-id="b" style="height:40px">Bravo</section></main><footer>Template footer</footer></div>');
    await page.addScriptTag({ content: fragmentSource + '\nwindow.__composeNative = composeNativeSemanticPageFragments;' });
    const result = await page.evaluate(() => {
      const root = document.querySelector('#root');
      const blocks = [...root.querySelectorAll('[data-v2-layout-block]')].map((node, index) => {
        const path = [];
        let current = node;
        while (current !== root) { path.unshift([...current.parentNode.childNodes].indexOf(current)); current = current.parentNode; }
        const rect = node.getBoundingClientRect();
        return {
          id: node.dataset.v2LayoutBlockId,
          height: 40,
          geometry: { x: rect.left, y: rect.top, width: rect.width, height: 40 },
          sourcePath: path
        };
      });
      const makePage = (index, selected, pageCount) => ({
        index,
        geometry: { width: 793.7, height: 1122.5, margins: { top: 72, right: 48, bottom: 72, left: 48 } },
        header: { visible: true, height: 24 },
        footer: { visible: true, height: 24 },
        pageNumber: { visible: pageCount > 1, placement: 'footer-end' },
        border: { supported: true, width: 2, styleToken: 'test-page-border' },
        columns: [{ id: 'main', fragments: [{
          blockId: selected.id, sourceStart: 0, sourceEnd: 40, height: 40, source: selected
        }] }]
      });
      const multi = { status: 'ready', pageCount: 2, pages: [makePage(1, blocks[0], 2), makePage(2, blocks[1], 2)] };
      const two = window.__composeNative(multi, root, document);
      const singleModel = { status: 'ready', pageCount: 1, pages: [makePage(1, blocks[0], 1)] };
      const one = window.__composeNative(singleModel, root, document);
      return {
        twoStatus: two.status,
        numbers: two.pages.map(item => item.element.querySelector('[data-v2-semantic-page-number]')?.textContent || null),
        labels: two.pages.map(item => item.element.querySelector('[data-v2-semantic-page-number]')?.getAttribute('aria-label') || null),
        borders: two.pages.map(item => item.element.querySelectorAll('[data-v2-semantic-page-border]').length),
        singleNumbers: one.pages[0].element.querySelectorAll('[data-v2-semantic-page-number]').length,
        nativeHeaders: two.pages.map(item => item.element.querySelector('header')?.textContent.trim()),
        nativeFooters: two.pages.map(item => item.element.querySelector('footer')?.textContent.trim())
      };
    });
    assert.equal(result.twoStatus, 'ready');
    assert.deepEqual(result.numbers, ['1', '2']);
    assert.deepEqual(result.labels, ['Page 1 of 2', 'Page 2 of 2']);
    assert.deepEqual(result.borders, [1, 1]);
    assert.equal(result.singleNumbers, 0);
    assert.deepEqual(result.nativeHeaders, ['Template header', 'Template header']);
    assert.deepEqual(result.nativeFooters, ['Template footer', 'Template footer']);
  } finally {
    await browser.close();
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';

const mobileSource = (await readFile(new URL('../src/export/v2-mobile-pdf-engine.js', import.meta.url), 'utf8'))
  .replace('export async function generateV2MobilePdf', 'window.generateV2MobilePdf = async function generateV2MobilePdf');
const html2canvasSource = await readFile(new URL('../node_modules/html2canvas/dist/html2canvas.min.js', import.meta.url), 'utf8');
const jsPdfSource = await readFile(new URL('../node_modules/jspdf/dist/jspdf.umd.min.js', import.meta.url), 'utf8');

async function generateAndInspectPdf(pageCount) {
  const browser = await chromium.launch({ headless: true });
  const tempDir = await mkdtemp(join(tmpdir(), 'cv-v2-real-pdf-'));
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 1200 }, acceptDownloads: true });
    await page.setContent(`<!doctype html><html><head><style>
      .template-page{box-sizing:border-box;width:793.7008px;height:1122.5197px;position:relative;background:#fff;
        border:3px solid #183a5a;padding:48px;font-family:Arial,sans-serif;color:#183a5a}
      .template-page header{font-size:24px;border-bottom:2px solid #183a5a;padding-bottom:16px}
      .template-page footer{position:absolute;bottom:32px;left:48px;right:48px;border-top:1px solid #888;padding-top:10px}
      .template-page .page-number{position:absolute;right:48px;bottom:32px}
      .template-page .body{margin-top:32px;font-size:18px}
    </style></head><body><main id="host"></main></body></html>`);
    await page.addScriptTag({ content: html2canvasSource });
    await page.addScriptTag({ content: jsPdfSource });
    await page.addScriptTag({ content: mobileSource });

    const downloadPromise = page.waitForEvent('download');
    const evidence = await page.evaluate(async (count) => {
      const host = document.querySelector('#host');
      const pages = Array.from({ length: count }, (_, index) => {
        const element = document.createElement('section');
        element.className = 'template-page';
        element.innerHTML = '<header>eStudent CV — Template Header</header>' +
          '<div class="body"><h2>Professional Experience</h2><p>Real Chromium PDF page ' + (index + 1) +
          ' with semantic content and template decoration.</p></div>' +
          '<footer>Template footer — continuation page ' + (index + 1) +
          '<span class="page-number">Page ' + (index + 1) + '</span></footer>';
        host.appendChild(element);
        return { index: index + 1, element };
      });
      const view = {
        consumer: 'pdf',
        pageCount: count,
        model: {
          pageCount: count,
          candidateName: 'Phase 9 Browser Verification',
          pages: pages.map(item => ({ index: item.index }))
        },
        pages
      };
      const output = await window.generateV2MobilePdf(view, { document, candidateName: 'Phase 9 Browser Verification' });
      return {
        output,
        sourcePageCount: host.children.length,
        stagingCount: document.querySelectorAll('[data-v2-mobile-pdf-staging]').length
      };
    }, pageCount);
    const download = await downloadPromise;
    const filePath = join(tempDir, 'generated.pdf');
    await download.saveAs(filePath);
    const bytes = await readFile(filePath);
    const pdf = bytes.toString('latin1');
    const pageObjects = (pdf.match(/\/Type\s*\/Page\b/g) || []).length;
    const mediaBoxes = [...pdf.matchAll(/\/MediaBox\s*\[([^\]]+)\]/g)].map(match => match[1].trim().split(/\s+/).map(Number));

    assert.equal(evidence.output.status, 'generated');
    assert.equal(evidence.output.mimeType, 'application/pdf');
    assert.ok(evidence.output.size > 1000, 'real generated PDF should contain meaningful bytes');
    assert.equal(evidence.output.pageCount, pageCount);
    assert.equal(evidence.sourcePageCount, pageCount, 'source semantic preview must remain unchanged');
    assert.equal(evidence.stagingCount, 0, 'export staging must be removed');
    assert.equal(bytes.subarray(0, 5).toString('ascii'), '%PDF-', 'download must be a real PDF file');
    assert.equal(pageObjects, pageCount, 'parsed PDF page object count must equal semantic page count');
    assert.equal(mediaBoxes.length, pageCount, 'each PDF page must declare a physical page box');
    for (const box of mediaBoxes) {
      assert.equal(box.length, 4);
      assert.ok(Math.abs(box[2] - 595.28) < 0.1, 'A4 width must be 210mm in PDF points');
      assert.ok(Math.abs(box[3] - 841.89) < 0.1, 'A4 height must be 297mm in PDF points');
    }
    return { pageCount, bytes: bytes.length, pageObjects, mediaBoxes };
  } finally {
    await browser.close();
    await rm(tempDir, { recursive: true, force: true });
  }
}

test('real pinned html2canvas and jsPDF generate a valid one-page A4 PDF in Chromium', async () => {
  const result = await generateAndInspectPdf(1);
  assert.equal(result.pageObjects, 1);
});

test('real pinned html2canvas and jsPDF generate a valid two-page A4 PDF in Chromium', async () => {
  const result = await generateAndInspectPdf(2);
  assert.equal(result.pageObjects, 2);
});

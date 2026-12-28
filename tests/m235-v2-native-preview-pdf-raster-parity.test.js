import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';

const mobileSource = '(function () {\n' + (await readFile(new URL('../src/export/v2-mobile-pdf-engine.js', import.meta.url), 'utf8'))
  .replace('export async function generateV2MobilePdf', 'window.generateV2MobilePdf = async function generateV2MobilePdf') + '\n})();';
const html2canvasSource = await readFile(new URL('../node_modules/html2canvas/dist/html2canvas.min.js', import.meta.url), 'utf8');
const jsPdfSource = await readFile(new URL('../node_modules/jspdf/dist/jspdf.umd.min.js', import.meta.url), 'utf8');
const pdfJsSource = await readFile(new URL('../node_modules/pdfjs-dist/build/pdf.min.js', import.meta.url), 'utf8');
const pdfJsWorkerSource = await readFile(new URL('../node_modules/pdfjs-dist/build/pdf.worker.min.js', import.meta.url), 'utf8');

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

for (const [templateId, filename] of templates) {
  test('M235 raster comparison: native preview and real PDF match for ' + templateId, async () => {
    const browser = await chromium.launch({ headless: true });
    const tempDir = await mkdtemp(join(tmpdir(), 'cv-v2-m235-'));
    try {
      const page = await browser.newPage({
        viewport: { width: 1280, height: 1500 },
        deviceScaleFactor: 1,
        acceptDownloads: true
      });
      await page.setContent(await readFile(new URL('../src/templates/assets/v2/' + filename, import.meta.url), 'utf8'), { waitUntil: 'load' });
      await page.addScriptTag({ content: html2canvasSource });
      await page.addScriptTag({ content: jsPdfSource });
      await page.addScriptTag({ content: pdfJsSource });
      await page.addScriptTag({ content: mobileSource });

      const downloadPromise = page.waitForEvent('download').catch(error => ({ error }));
      const preview = page.locator('[data-v2-template-root]');
      const setup = await page.evaluate(async expectedId => {
        const root = document.querySelector('[data-v2-template-root]');
        if (!root || root.dataset.v2TemplateId !== expectedId) throw new Error('Native template identity mismatch: ' + expectedId);
        await document.fonts.ready;
        root.querySelectorAll('img').forEach(image => image.remove());
        root.querySelectorAll('[data-v2-value]').forEach((field, index) => {
          field.textContent = ({
            'identity.fullName': 'M235 Visual Parity Candidate',
            'identity.jobTitle': 'Native Template Visual Comparison',
            'identity.email': 'candidate@example.test',
            'identity.phone': '+92 300 0000000',
            'identity.location': 'Lahore, Pakistan'
          })[field.getAttribute('data-v2-value')] || ('Visual parity fixture ' + (index + 1));
        });
        if (expectedId === 't01-modern-minimalist-cv-design_simple') {
          root.style.setProperty('--simple-accent-soft', '#eaf0f8');
          root.querySelectorAll('.simple-tag').forEach(node => node.style.setProperty('border-color', '#c3ccda', 'important'));
        }
        root.setAttribute('data-v2-mobile-pdf-page', '1');
        root.hidden = false;
        Object.assign(root.style, {
          boxSizing: 'border-box',
          width: '793.7008px',
          height: '1122.5197px',
          minHeight: '1122.5197px',
          maxHeight: '1122.5197px',
          overflow: 'hidden',
          position: 'relative',
          margin: '0',
          transform: 'none',
          background: '#fff'
        });
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const rect = root.getBoundingClientRect();
        const view = {
          consumer: 'pdf',
          pageCount: 1,
          model: { pageCount: 1, candidateName: 'M235 Visual Parity Candidate', pages: [{ index: 0 }] },
          pages: [{ index: 0, element: root }]
        };
        const output = await window.generateV2MobilePdf(view, {
          document,
          candidateName: 'M235 Visual Parity Candidate'
        });
        return {
          templateId: expectedId,
          width: rect.width,
          height: rect.height,
          output,
          sourcePreserved: document.querySelectorAll('[data-v2-template-root]').length === 1,
          stagingCount: document.querySelectorAll('[data-v2-mobile-pdf-staging]').length
        };
      }, templateId);
      assert.equal(setup.output.status, 'generated');
      assert.equal(setup.output.pageCount, 1);
      assert.ok(Math.abs(setup.width - 793.7) < 1.5, 'canonical preview surface must be A4 width');
      assert.ok(Math.abs(setup.height - 1122.5) < 2, 'canonical preview surface must be A4 height');
      assert.equal(setup.sourcePreserved, true);
      assert.equal(setup.stagingCount, 0);

      const previewPng = await preview.screenshot({ type: 'png', animations: 'disabled' });
      const download = await downloadPromise;
      assert.ok(!download.error, 'real PDF download must be produced');
      const pdfPath = join(tempDir, templateId + '.pdf');
      await download.saveAs(pdfPath);
      const pdfBytes = await readFile(pdfPath);
      assert.equal(pdfBytes.subarray(0, 5).toString('ascii'), '%PDF-');

      const comparison = await page.evaluate(async ({ pdfData, previewData, workerSource }) => {
        window.pdfjsLib.GlobalWorkerOptions.workerSrc = URL.createObjectURL(new Blob([workerSource], { type: 'application/javascript' }));
        const loading = window.pdfjsLib.getDocument({ data: new Uint8Array(pdfData), disableWorker: true });
        const pdf = await loading.promise;
        const pdfPage = await pdf.getPage(1);
        const viewport = pdfPage.getViewport({ scale: 96 / 72 });
        const pdfCanvas = document.createElement('canvas');
        pdfCanvas.width = Math.ceil(viewport.width);
        pdfCanvas.height = Math.ceil(viewport.height);
        const pdfContext = pdfCanvas.getContext('2d', { willReadFrequently: true });
        await pdfPage.render({ canvasContext: pdfContext, viewport }).promise;

        const previewImage = await createImageBitmap(new Blob([new Uint8Array(previewData)], { type: 'image/png' }));
        const previewCanvas = document.createElement('canvas');
        previewCanvas.width = previewImage.width;
        previewCanvas.height = previewImage.height;
        const previewContext = previewCanvas.getContext('2d', { willReadFrequently: true });
        previewContext.drawImage(previewImage, 0, 0);
        const pdfImage = pdfContext.getImageData(0, 0, pdfCanvas.width, pdfCanvas.height);
        const previewPixels = previewContext.getImageData(0, 0, previewCanvas.width, previewCanvas.height);
        const sameDimensions = pdfCanvas.width === previewCanvas.width && pdfCanvas.height === previewCanvas.height;
        if (!sameDimensions) {
          return { sameDimensions, pdfWidth: pdfCanvas.width, pdfHeight: pdfCanvas.height,
            previewWidth: previewCanvas.width, previewHeight: previewCanvas.height, mae: Infinity, changedRatio: 1 };
        }
        let absoluteError = 0;
        let changed = 0;
        const pixelCount = pdfCanvas.width * pdfCanvas.height;
        for (let index = 0; index < pdfImage.data.length; index += 4) {
          let pixelError = 0;
          for (let channel = 0; channel < 3; channel += 1) {
            const difference = Math.abs(pdfImage.data[index + channel] - previewPixels.data[index + channel]);
            absoluteError += difference;
            pixelError = Math.max(pixelError, difference);
          }
          if (pixelError > 32) changed += 1;
        }
        return {
          sameDimensions,
          pdfWidth: pdfCanvas.width,
          pdfHeight: pdfCanvas.height,
          previewWidth: previewCanvas.width,
          previewHeight: previewCanvas.height,
          mae: absoluteError / (pixelCount * 3),
          changedRatio: changed / pixelCount
        };
      }, { pdfData: [...pdfBytes], previewData: [...previewPng], workerSource: pdfJsWorkerSource });

      assert.equal(comparison.sameDimensions, true, 'preview and PDF raster must use identical pixel dimensions');
      assert.ok(comparison.mae <= 12, 'preview/PDF mean RGB absolute error must remain within JPEG tolerance: ' + comparison.mae);
      assert.ok(comparison.changedRatio <= 0.08, 'large pixel deviations must remain below 8%: ' + comparison.changedRatio);
      assert.equal((pdfBytes.toString('latin1').match(/\/Type\s*\/Page\b/g) || []).length, 1);
    } finally {
      await browser.close();
      await rm(tempDir, { recursive: true, force: true });
    }
  });
}

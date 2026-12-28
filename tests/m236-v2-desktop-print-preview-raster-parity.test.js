import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const desktopSource = '(function () {\n' + (await readFile(new URL('../src/export/v2-desktop-print-engine.js', import.meta.url), 'utf8'))
  .replace('export async function printV2Desktop', 'window.printV2Desktop = async function printV2Desktop') + '\n})();';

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
  test('M236 raster comparison: native preview and desktop print match for ' + templateId, async () => {
    const browser = await chromium.launch({ headless: true });
    try {
      const page = await browser.newPage({
        viewport: { width: 1280, height: 1500 },
        deviceScaleFactor: 1
      });
      await page.addInitScript(() => {
        if (window.parent !== window) {
          window.print = () => {
            const frame = window.frameElement;
            if (frame) {
              Object.assign(frame.style, {
                position: 'fixed',
                left: '0',
                top: '0',
                right: 'auto',
                bottom: 'auto',
                width: '1280px',
                height: '1500px',
                opacity: '1',
                pointerEvents: 'auto',
                zIndex: '999999'
              });
            }
            window.parent.__v2M236PrintInvoked = true;
          };
        }
      });
      await page.setContent(await readFile(new URL('../src/templates/assets/v2/' + filename, import.meta.url), 'utf8'), { waitUntil: 'load' });
      await page.addScriptTag({ content: desktopSource });

      const setup = await page.evaluate(async expectedId => {
        const root = document.querySelector('[data-v2-template-root]');
        if (!root || root.dataset.v2TemplateId !== expectedId) throw new Error('Native template identity mismatch: ' + expectedId);
        await document.fonts.ready;
        root.querySelectorAll('img').forEach(image => image.remove());
        root.querySelectorAll('[data-v2-value]').forEach((field, index) => {
          field.textContent = ({
            'identity.fullName': 'M236 Desktop Print Candidate',
            'identity.jobTitle': 'Native Desktop Print Visual Comparison',
            'identity.email': 'candidate@example.test',
            'identity.phone': '+92 300 0000000',
            'identity.location': 'Lahore, Pakistan'
          })[field.getAttribute('data-v2-value')] || ('Desktop print fixture ' + (index + 1));
        });
        Object.assign(root.style, {
          display: 'block',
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
          consumer: 'print',
          pageCount: 1,
          model: { pageCount: 1, candidateName: 'M236 Desktop Print Candidate', pages: [{ index: 0 }] },
          pages: [{ index: 0, element: root }]
        };
        const output = await window.printV2Desktop(view, {
          document,
          candidateName: 'M236 Desktop Print Candidate'
        });
        return { output, width: rect.width, height: rect.height, templateId: root.dataset.v2TemplateId, printInvoked: window.__v2M236PrintInvoked === true };
      }, templateId);

      assert.equal(setup.output.status, 'print-dialog-opened');
      assert.equal(setup.output.pageCount, 1);
      assert.equal(setup.templateId, templateId);
      assert.equal(setup.printInvoked, true, 'desktop print adapter must invoke the browser print path');
      assert.ok(Math.abs(setup.width - 793.7) < 1.5);
      assert.ok(Math.abs(setup.height - 1122.5) < 2);

      const printFrame = page.frameLocator('iframe[title="CV Builder V2 print document"]');
      const printPage = printFrame.locator('[data-v2-desktop-print-page="1"]');
      await printPage.waitFor({ state: 'visible', timeout: 5000 });
      const printPng = await printPage.screenshot({ type: 'png', animations: 'disabled' });
      await page.locator('iframe[title="CV Builder V2 print document"]').evaluate(frame => { frame.style.visibility = 'hidden'; });
      const previewPng = await page.locator('[data-v2-template-root]').screenshot({ type: 'png', animations: 'disabled' });
      const comparison = await page.evaluate(async ({ printData, previewData }) => {
        const loadImage = data => createImageBitmap(new Blob([new Uint8Array(data)], { type: 'image/png' }));
        const printImage = await loadImage(printData);
        const previewImage = await loadImage(previewData);
        const printCanvas = document.createElement('canvas');
        const previewCanvas = document.createElement('canvas');
        printCanvas.width = printImage.width;
        printCanvas.height = printImage.height;
        previewCanvas.width = previewImage.width;
        previewCanvas.height = previewImage.height;
        const printContext = printCanvas.getContext('2d', { willReadFrequently: true });
        const previewContext = previewCanvas.getContext('2d', { willReadFrequently: true });
        printContext.drawImage(printImage, 0, 0);
        previewContext.drawImage(previewImage, 0, 0);
        const sameDimensions = printCanvas.width === previewCanvas.width && printCanvas.height === previewCanvas.height;
        if (!sameDimensions) return {
          sameDimensions,
          printWidth: printCanvas.width, printHeight: printCanvas.height,
          previewWidth: previewCanvas.width, previewHeight: previewCanvas.height,
          mae: Infinity, changedRatio: 1
        };
        const a = printContext.getImageData(0, 0, printCanvas.width, printCanvas.height).data;
        const b = previewContext.getImageData(0, 0, previewCanvas.width, previewCanvas.height).data;
        let absoluteError = 0;
        let changed = 0;
        const pixels = printCanvas.width * printCanvas.height;
        for (let i = 0; i < a.length; i += 4) {
          let pixelError = 0;
          for (let channel = 0; channel < 3; channel += 1) {
            const difference = Math.abs(a[i + channel] - b[i + channel]);
            absoluteError += difference;
            pixelError = Math.max(pixelError, difference);
          }
          if (pixelError > 32) changed += 1;
        }
        return {
          sameDimensions,
          printWidth: printCanvas.width, printHeight: printCanvas.height,
          previewWidth: previewCanvas.width, previewHeight: previewCanvas.height,
          mae: absoluteError / (pixels * 3),
          changedRatio: changed / pixels
        };
      }, { printData: [...printPng], previewData: [...previewPng] });

      assert.equal(comparison.sameDimensions, true, 'desktop print and native preview raster dimensions must match');
      assert.ok(comparison.mae <= 4, 'desktop print/native preview mean RGB error must be <=4: ' + comparison.mae);
      assert.ok(comparison.changedRatio <= 0.02, 'desktop print/native preview large pixel deviations must be <=2%: ' + comparison.changedRatio);
      await page.evaluate(() => {
        const frame = document.querySelector('iframe[title="CV Builder V2 print document"]');
        frame?.contentWindow?.dispatchEvent(new Event('afterprint'));
      });
    } finally {
      await browser.close();
    }
  });
}

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';

const html2canvasSource = await readFile(new URL('../node_modules/html2canvas/dist/html2canvas.min.js', import.meta.url), 'utf8');
const jsPdfSource = await readFile(new URL('../node_modules/jspdf/dist/jspdf.umd.min.js', import.meta.url), 'utf8');
const mobileSource = (await readFile(new URL('../src/export/v2-mobile-pdf-engine.js', import.meta.url), 'utf8'))
  .replace('export async function generateV2MobilePdf', 'window.generateV2MobilePdf = async function generateV2MobilePdf');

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
  test('full native catalog: ' + templateId + ' produces a real A4 PDF', async () => {
    const html = await readFile(new URL('../src/templates/assets/v2/' + filename, import.meta.url), 'utf8');
    const browser = await chromium.launch({ headless: true });
    const tempDir = await mkdtemp(join(tmpdir(), 'cv-v2-catalog-pdf-'));
    try {
      const page = await browser.newPage({
        viewport: { width: 1280, height: 1500 },
        acceptDownloads: true
      });
      await page.setContent(html, { waitUntil: 'load' });
      await page.addScriptTag({ content: html2canvasSource });
      await page.addScriptTag({ content: jsPdfSource });
      await page.addScriptTag({ content: mobileSource });

      const downloadPromise = page.waitForEvent('download').catch(error => ({ error }));
      const evidence = await page.evaluate(async (expectedId) => {
        const root = document.querySelector('[data-v2-template-root]');
        if (!root || root.dataset.v2TemplateId !== expectedId) {
          throw new Error('Native catalog identity mismatch: ' + expectedId);
        }
        await document.fonts.ready;
        root.querySelectorAll('img').forEach(image => image.remove());
        // html2canvas 1.4.1 cannot parse CSS color-mix(); replace only those two fixture color values, not layout or template structure.
        if (expectedId === 't01-modern-minimalist-cv-design_simple') {
          root.ownerDocument.querySelectorAll('style').forEach(style => {
            style.textContent = style.textContent
              .replaceAll('color-mix(in srgb, var(--simple-blue) 10%, white)', '#eaf0f8')
              .replaceAll('color-mix(in srgb, var(--simple-blue) 28%, #d0d5dd)', '#c3ccda');
          });
        }

        const populatedRoot = root.cloneNode(true);
        populatedRoot.querySelectorAll('[data-v2-value]').forEach((field, index) => {
          field.textContent = ({
            'identity.fullName': 'Phase 9 Candidate',
            'identity.jobTitle': 'Native Template PDF Verification',
            'identity.email': 'candidate@example.test',
            'identity.phone': '+92 300 0000000',
            'identity.location': 'Lahore, Pakistan'
          })[field.getAttribute('data-v2-value')] || ('Verified fixture content ' + (index + 1));
        });
        populatedRoot.querySelectorAll('[data-v2-repeat]').forEach((entry, index) => {
          entry.querySelectorAll('[data-v2-value]').forEach(field => {
            if (!field.textContent.trim()) field.textContent = 'Native template fixture ' + (index + 1);
          });
        });

        const pageSurface = root.querySelector('.cv-shell') || root;
        const rect = pageSurface.getBoundingClientRect();
        const furniture = populatedRoot.querySelectorAll('header, footer, [data-v2-layout-kind="header"], [data-v2-layout-kind="footer"], [data-v2-section="identity"]').length;
        const view = {
          consumer: 'pdf',
          pageCount: 1,
          model: {
            pageCount: 1,
            candidateName: 'Phase 9 Candidate',
            pages: [{ index: 0 }]
          },
          pages: [{ index: 0, element: populatedRoot }]
        };
        const output = await window.generateV2MobilePdf(view, {
          document,
          candidateName: 'Phase 9 Candidate'
        });
        return {
          templateId: root.dataset.v2TemplateId,
          width: rect.width,
          height: rect.height,
          furniture,
          output,
          sourceRootCount: document.querySelectorAll('[data-v2-template-root]').length,
          stagingCount: document.querySelectorAll('[data-v2-mobile-pdf-staging]').length
        };
      }, templateId);

      const download = await downloadPromise;
      assert.ok(!download.error, 'native template PDF download event must occur: ' + (download.error?.message || 'unknown error'));
      const filePath = join(tempDir, templateId + '.pdf');
      await download.saveAs(filePath);
      const bytes = await readFile(filePath);
      const pdf = bytes.toString('latin1');
      const pageObjects = (pdf.match(/\/Type\s*\/Page\b/g) || []).length;
      const mediaBoxes = [...pdf.matchAll(/\/MediaBox\s*\[([^\]]+)\]/g)];

      assert.equal(evidence.templateId, templateId);
      assert.ok(evidence.width > 790 && evidence.width < 800, 'native template must retain A4 CSS width');
      assert.ok(evidence.height > 1100 && evidence.height < 1140, 'native template must retain A4 CSS height');
      assert.ok(evidence.furniture > 0, 'native template header/footer furniture must remain present');
      assert.equal(evidence.output.status, 'generated');
      assert.equal(evidence.output.pageCount, 1);
      assert.equal(evidence.output.mimeType, 'application/pdf');
      assert.ok(bytes.length > 1000, 'PDF must contain meaningful generated bytes');
      assert.equal(bytes.subarray(0, 5).toString('ascii'), '%PDF-');
      assert.equal(pageObjects, 1);
      assert.equal(mediaBoxes.length, 1);
      const box = mediaBoxes[0][1].trim().split(/\s+/).map(Number);
      assert.ok(Math.abs(box[2] - 595.28) < 0.1, 'PDF page width must be A4');
      assert.ok(Math.abs(box[3] - 841.89) < 0.1, 'PDF page height must be A4');
      assert.equal(evidence.sourceRootCount, 1, 'source native preview must remain intact');
      assert.equal(evidence.stagingCount, 0, 'temporary export staging must be cleaned');
    } finally {
      await browser.close();
      await rm(tempDir, { recursive: true, force: true });
    }
  });
}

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
  {
    id: 't01-modern-minimalist-cv-design_modern',
    path: '../src/templates/assets/v2/t01-modern-minimalist-cv-design_modern.html',
    selector: '.t01-modern-minimalist-cv-design'
  },
  {
    id: 't05-simple-cv-graphic-web-designer_modern',
    path: '../src/templates/assets/v2/t05-simple-cv-graphic-web-designer_modern.html',
    selector: '.T05-Simple-CV-Graphics-Web-Designer'
  }
];

for (const template of templates) {
  test('real PDF export preserves native ' + template.id + ' template styling and A4 page geometry', async () => {
    const html = await readFile(new URL(template.path, import.meta.url), 'utf8');
    const browser = await chromium.launch({ headless: true });
    const tempDir = await mkdtemp(join(tmpdir(), 'cv-v2-native-template-pdf-'));
    try {
      const page = await browser.newPage({ viewport: { width: 1280, height: 1500 }, acceptDownloads: true });
      await page.setContent(html, { waitUntil: 'load' });
      await page.addScriptTag({ content: html2canvasSource });
      await page.addScriptTag({ content: jsPdfSource });
      await page.addScriptTag({ content: mobileSource });
      const downloadPromise = page.waitForEvent('download');
      const evidence = await page.evaluate(async ({ templateId, selector }) => {
        const root = document.querySelector('[data-v2-template-root]');
        if (!root || root.dataset.v2TemplateId !== templateId || !root.matches(selector)) {
          throw new Error('Expected native V2 template root was not found: ' + templateId);
        }
        await document.fonts.ready;
        // Template catalog fixtures can contain an unbound profile-photo placeholder.
        // Remove only those fixture images so the test focuses on layout/template styling.
        root.querySelectorAll('img').forEach(image => image.remove());
        const rect = root.getBoundingClientRect();
        const header = root.querySelector('header');
        const headerStyle = header ? getComputedStyle(header) : null;
        const pageElement = root.cloneNode(true);
        const nameField = pageElement.querySelector('[data-v2-value="identity.fullName"]');
        const titleField = pageElement.querySelector('[data-v2-value="identity.jobTitle"]');
        if (nameField) nameField.textContent = 'Phase 9 Candidate';
        if (titleField) titleField.textContent = 'Native Template Verification';
        const view = {
          consumer: 'pdf',
          pageCount: 1,
          model: { pageCount: 1, candidateName: 'Native Template Verification', pages: [{ index: 0 }] },
          pages: [{ index: 0, element: pageElement }]
        };
        const output = await window.generateV2MobilePdf(view, {
          document, candidateName: 'Native Template Verification'
        });
        return {
          output,
          templateId: root.dataset.v2TemplateId,
          width: rect.width,
          height: rect.height,
          headerText: pageElement.querySelector('header')?.textContent.trim() || '',
          headerDisplay: headerStyle?.display || null,
          headerColor: headerStyle?.color || null,
          stagingCount: document.querySelectorAll('[data-v2-mobile-pdf-staging]').length
        };
      }, { templateId: template.id, selector: template.selector });
      const download = await downloadPromise;
      const filePath = join(tempDir, 'native-template.pdf');
      await download.saveAs(filePath);
      const bytes = await readFile(filePath);
      const pdf = bytes.toString('latin1');
      const pageObjects = (pdf.match(/\/Type\s*\/Page\b/g) || []).length;
      const mediaBoxes = [...pdf.matchAll(/\/MediaBox\s*\[([^\]]+)\]/g)];

      assert.equal(evidence.templateId, template.id);
      assert.ok(evidence.width > 790 && evidence.width < 800, 'native template should retain A4 CSS width');
      assert.ok(evidence.height > 1100 && evidence.height < 1140, 'native template should retain A4 CSS height');
      assert.ok(evidence.headerText.length > 0, 'native template header content should be present');
      assert.ok(evidence.headerDisplay && evidence.headerDisplay !== 'none', 'native header should remain visible');
      assert.equal(evidence.output.status, 'generated');
      assert.equal(evidence.output.pageCount, 1);
      assert.equal(evidence.output.mimeType, 'application/pdf');
      assert.ok(bytes.length > 1000);
      assert.equal(bytes.subarray(0, 5).toString('ascii'), '%PDF-');
      assert.equal(pageObjects, 1);
      assert.equal(mediaBoxes.length, 1);
      const box = mediaBoxes[0][1].trim().split(/\s+/).map(Number);
      assert.ok(Math.abs(box[2] - 595.28) < 0.1);
      assert.ok(Math.abs(box[3] - 841.89) < 0.1);
      assert.equal(evidence.stagingCount, 0);
    } finally {
      await browser.close();
      await rm(tempDir, { recursive: true, force: true });
    }
  });
}

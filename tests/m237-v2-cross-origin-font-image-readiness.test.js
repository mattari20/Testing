import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const mobileSource = '(function () {\n' + (await readFile(new URL('../src/export/v2-mobile-pdf-engine.js', import.meta.url), 'utf8'))
  .replace('export async function generateV2MobilePdf', 'window.generateV2MobilePdf = async function generateV2MobilePdf') + '\n})();';
const desktopSource = '(function () {\n' + (await readFile(new URL('../src/export/v2-desktop-print-engine.js', import.meta.url), 'utf8'))
  .replace('export async function printV2Desktop', 'window.printV2Desktop = async function printV2Desktop') + '\n})();';
const html2canvasSource = await readFile(new URL('../node_modules/html2canvas/dist/html2canvas.min.js', import.meta.url), 'utf8');
const jsPdfSource = await readFile(new URL('../node_modules/jspdf/dist/jspdf.umd.min.js', import.meta.url), 'utf8');
const fontBytes = await readFile(new URL('../node_modules/@fontsource/inter/files/inter-latin-400-normal.woff2', import.meta.url));
const probeSvg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><rect width="64" height="64" rx="10" fill="#1769aa"/><circle cx="32" cy="32" r="17" fill="#fff"/><path d="M22 33l7 7 14-16" fill="none" stroke="#1769aa" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>');

function listen(server) {
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve(server.address().port));
  });
}
function close(server) {
  return new Promise(resolve => server.close(() => resolve()));
}

const templates = [
  ['t01-modern-minimalist-cv-design_modern', 't01-modern-minimalist-cv-design_modern.html'],
  ['t05-simple-cv-graphic-web-designer_modern', 't05-simple-cv-graphic-web-designer_modern.html']
];

for (const [templateId, filename] of templates) {
  test('M237 cross-origin font and image readiness survives mobile PDF and desktop print for ' + templateId, async () => {
    const templateHtml = await readFile(new URL('../src/templates/assets/v2/' + filename, import.meta.url), 'utf8');
    const assetServer = createServer((request, response) => {
      response.setHeader('Access-Control-Allow-Origin', '*');
      response.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
      if (request.method === 'OPTIONS') { response.writeHead(204); response.end(); return; }
      if (request.url === '/font.woff2') {
        response.writeHead(200, { 'Content-Type': 'font/woff2', 'Cache-Control': 'no-store' });
        response.end(fontBytes);
      } else if (request.url === '/probe.svg') {
        response.writeHead(200, { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'no-store' });
        response.end(probeSvg);
      } else {
        response.writeHead(404); response.end();
      }
    });
    const assetPort = await listen(assetServer);
    const assetOrigin = 'http://127.0.0.1:' + assetPort;
    const appServer = createServer((request, response) => {
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      response.end('<!doctype html><html><head><meta charset="utf-8"></head><body>' + templateHtml + '</body></html>');
    });
    const appPort = await listen(appServer);
    const browser = await chromium.launch({ headless: true });
    try {
      const page = await browser.newPage({
        viewport: { width: 1280, height: 1500 },
        deviceScaleFactor: 1,
        acceptDownloads: true
      });
      await page.addInitScript(() => {
        if (window.parent !== window) {
          window.print = () => {
            const frame = window.frameElement;
            if (frame) Object.assign(frame.style, {
              position: 'fixed', left: '0', top: '0', right: 'auto', bottom: 'auto',
              width: '1280px', height: '1500px', opacity: '1', pointerEvents: 'auto', zIndex: '999999'
            });
            window.parent.__m237PrintEvidence = {
              fonts: [...document.fonts].filter(face => face.family.includes('CrossOriginInter')).map(face => ({ family: face.family, status: face.status })),
              images: [...document.images].map(image => ({ complete: image.complete, width: image.naturalWidth, height: image.naturalHeight }))
            };
          };
        }
      });
      await page.goto('http://127.0.0.1:' + appPort + '/template', { waitUntil: 'load' });
      await page.addScriptTag({ content: html2canvasSource });
      await page.addScriptTag({ content: jsPdfSource });
      await page.addScriptTag({ content: mobileSource });
      await page.addScriptTag({ content: desktopSource });

      const downloadPromise = page.waitForEvent('download').catch(error => ({ error }));
      const evidence = await page.evaluate(async ({ expectedId, assetOrigin }) => {
        const root = document.querySelector('[data-v2-template-root]');
        if (!root || root.dataset.v2TemplateId !== expectedId) throw new Error('Native template identity mismatch: ' + expectedId);
        root.querySelectorAll('img').forEach(image => image.remove());
        const style = document.createElement('style');
        style.textContent = "@font-face{font-family:'CrossOriginInter';src:url('" + assetOrigin + "/font.woff2') format('woff2');font-style:normal;font-weight:400;font-display:block;}";
        document.head.appendChild(style);
        root.style.setProperty('font-family', 'CrossOriginInter, Arial, sans-serif', 'important');
        const probe = document.createElement('img');
        probe.id = 'm237-cross-origin-image';
        probe.crossOrigin = 'anonymous';
        probe.src = assetOrigin + '/probe.svg';
        probe.alt = 'Cross-origin readiness probe';
        probe.style.cssText = 'position:absolute;top:12px;right:12px;width:32px;height:32px;z-index:20;';
        root.appendChild(probe);
        await document.fonts.load('400 16px CrossOriginInter');
        await probe.decode();
        await document.fonts.ready;
        const fontFace = [...document.fonts].find(face => face.family.includes('CrossOriginInter'));
        const parentAssets = {
          fontStatus: fontFace?.status || 'missing',
          fontCheck: document.fonts.check('400 16px CrossOriginInter'),
          imageComplete: probe.complete,
          imageWidth: probe.naturalWidth,
          imageHeight: probe.naturalHeight
        };
        const view = {
          consumer: 'pdf',
          pageCount: 1,
          model: { pageCount: 1, candidateName: 'M237 Cross-Origin Candidate', pages: [{ index: 1 }] },
          pages: [{ index: 1, element: root }]
        };
        const pdfOutput = await window.generateV2MobilePdf(view, { document, candidateName: 'M237 Cross-Origin Candidate' });
        const printView = { ...view, consumer: 'print', pages: [{ index: 1, element: root.cloneNode(true) }] };
        const printOutput = await window.printV2Desktop(printView, { document, candidateName: 'M237 Cross-Origin Candidate' });
        await new Promise(resolve => setTimeout(resolve, 40));
        return {
          pdfOutput,
          printOutput,
          parentAssets,
          printAssets: window.__m237PrintEvidence || null,
          stagingCount: document.querySelectorAll('[data-v2-mobile-pdf-staging]').length
        };
      }, { expectedId: templateId, assetOrigin });

      assert.equal(evidence.parentAssets.fontStatus, 'loaded', 'cross-origin WOFF2 font must finish loading in preview');
      assert.equal(evidence.parentAssets.fontCheck, true);
      assert.equal(evidence.parentAssets.imageComplete, true);
      assert.ok(evidence.parentAssets.imageWidth > 0 && evidence.parentAssets.imageHeight > 0, 'cross-origin image must decode');
      assert.equal(evidence.pdfOutput.status, 'generated');
      assert.equal(evidence.pdfOutput.pageCount, 1);
      assert.equal(evidence.printOutput.status, 'print-dialog-opened');
      assert.equal(evidence.printAssets?.fonts.some(face => face.status === 'loaded'), true, 'desktop print iframe must load the cross-origin font');
      assert.equal(evidence.printAssets?.images.some(image => image.complete && image.width > 0 && image.height > 0), true,
        'desktop print iframe must load the cross-origin image');
      assert.equal(evidence.stagingCount, 0);
      const download = await downloadPromise;
      assert.ok(!download.error, 'cross-origin asset PDF must download');
      const path = await download.path();
      assert.ok(path, 'cross-origin asset PDF download must have a file path');
      const pdfBytes = await readFile(path);
      assert.ok(pdfBytes.length > 1000);
      assert.equal(pdfBytes.subarray(0, 5).toString('ascii'), '%PDF-');
    } finally {
      await browser.close();
      await close(appServer);
      await close(assetServer);
    }
  });
}

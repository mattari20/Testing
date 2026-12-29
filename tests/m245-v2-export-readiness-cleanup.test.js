import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const mobileSource = (await readFile(new URL('../src/export/v2-mobile-pdf-engine.js', import.meta.url), 'utf8'))
  .replace('export async function generateV2MobilePdf', 'window.generateV2MobilePdf = async function generateV2MobilePdf');
const desktopSource = (await readFile(new URL('../src/export/v2-desktop-print-engine.js', import.meta.url), 'utf8'))
  .replace('export async function printV2Desktop', 'window.printV2Desktop = async function printV2Desktop');

function listen(server) {
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve(server.address().port));
  });
}
function close(server) {
  return new Promise(resolve => server.close(() => resolve()));
}
function view(consumer, element) {
  return {
    consumer,
    pageCount: 1,
    model: { pageCount: 1, candidateName: 'Phase 6 Export Protection', pages: [{ index: 0 }] },
    pages: [{ index: 0, element }]
  };
}

test('M245 mobile PDF rejects a broken image and always removes temporary staging', async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.setContent('<!doctype html><html><body><main id="host"><section id="cv"><img src="http://127.0.0.1:1/missing.png" alt="broken"></section></main></body></html>');
    await page.addScriptTag({ content: mobileSource });
    const result = await page.evaluate(async () => {
      const element = document.querySelector('#cv');
      const image = element.querySelector('img');
      await new Promise(resolve => {
        if (image.complete) resolve();
        else image.addEventListener('error', resolve, { once: true });
      });
      let error = '';
      try {
        await window.generateV2MobilePdf({ consumer: 'pdf', pageCount: 1, model: { pageCount: 1, pages: [{ index: 0 }] }, pages: [{ index: 0, element }] }, {
          document, html2canvas: async () => { throw new Error('capture must not run'); },
          jsPDF: class {}, assetTimeoutMs: 500
        });
      } catch (caught) { error = caught.message; }
      return {
        error,
        stagingCount: document.querySelectorAll('[data-v2-mobile-pdf-staging]').length,
        sourceStillPresent: document.querySelectorAll('#cv').length === 1
      };
    });
    assert.match(result.error, /image could not be prepared/i);
    assert.equal(result.stagingCount, 0, 'failed PDF export must remove its staging tree');
    assert.equal(result.sourceStillPresent, true, 'failed PDF export must not mutate the source preview');
  } finally {
    await browser.close();
  }
});

test('M245 desktop print preserves the document base URL and waits for relative images', async () => {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><rect width="32" height="32" fill="#1769aa"/></svg>';
  const server = createServer((request, response) => {
    if (request.url === '/cv/builder/assets/probe.svg') {
      response.writeHead(200, { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'no-store' });
      response.end(svg);
    } else {
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      response.end('<!doctype html><html><body><main id="host"><section id="cv"><img src="assets/probe.svg" alt="probe"></section></main></body></html>');
    }
  });
  const port = await listen(server);
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.addInitScript(() => {
      if (window.parent !== window) {
        window.print = () => {
          const image = document.querySelector('[data-v2-desktop-print-page] img');
          window.parent.__m245PrintEvidence = {
            base: document.querySelector('base')?.href || null,
            imageComplete: image?.complete || false,
            imageWidth: image?.naturalWidth || 0
          };
          setTimeout(() => window.dispatchEvent(new Event('afterprint')), 0);
        };
      }
    });
    await page.goto('http://127.0.0.1:' + port + '/cv/builder/', { waitUntil: 'load' });
    await page.addScriptTag({ content: desktopSource });
    const evidence = await page.evaluate(async () => {
      const element = document.querySelector('#cv');
      const image = element.querySelector('img');
      await image.decode();
      const output = await window.printV2Desktop({ consumer: 'print', pageCount: 1, model: { pageCount: 1, pages: [{ index: 0 }] }, pages: [{ index: 0, element }] }, { document, assetTimeoutMs: 1000 });
      await new Promise(resolve => setTimeout(resolve, 30));
      return {
        output,
        expectedBase: document.baseURI,
        printEvidence: window.__m245PrintEvidence || null,
        iframeCount: document.querySelectorAll('iframe[title="CV Builder V2 print document"]').length
      };
    });
    assert.equal(evidence.output.status, 'print-dialog-opened');
    assert.equal(evidence.printEvidence?.base, evidence.expectedBase, 'iframe must retain the parent document base URL');
    assert.equal(evidence.printEvidence?.imageComplete, true);
    assert.ok(evidence.printEvidence?.imageWidth > 0, 'relative print image must decode before print is invoked');
    assert.equal(evidence.iframeCount, 0, 'afterprint must clean up the iframe');
  } finally {
    await browser.close();
    await close(server);
  }
});

test('M245 desktop print blocks broken images and removes the failed print iframe', async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.setContent('<!doctype html><html><body><section id="cv"><img src="http://127.0.0.1:1/missing.svg" alt="broken"></section></body></html>');
    await page.addScriptTag({ content: desktopSource });
    const result = await page.evaluate(async () => {
      const element = document.querySelector('#cv');
      const image = element.querySelector('img');
      await new Promise(resolve => {
        if (image.complete) resolve();
        else image.addEventListener('error', resolve, { once: true });
      });
      let error = '';
      try { await window.printV2Desktop({ consumer: 'print', pageCount: 1, model: { pageCount: 1, pages: [{ index: 0 }] }, pages: [{ index: 0, element }] }, { document, assetTimeoutMs: 500 }); }
      catch (caught) { error = caught.message; }
      return {
        error,
        iframeCount: document.querySelectorAll('iframe[title="CV Builder V2 print document"]').length
      };
    });
    assert.match(result.error, /image could not be prepared/i);
    assert.equal(result.iframeCount, 0, 'failed print export must remove its iframe');
  } finally {
    await browser.close();
  }
});

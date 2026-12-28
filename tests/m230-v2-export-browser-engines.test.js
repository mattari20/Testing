import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const mobileSource = (await readFile(new URL('../src/export/v2-mobile-pdf-engine.js', import.meta.url), 'utf8'))
  .replace('export async function generateV2MobilePdf', 'window.generateV2MobilePdf = async function generateV2MobilePdf');
const desktopSource = (await readFile(new URL('../src/export/v2-desktop-print-engine.js', import.meta.url), 'utf8'))
  .replace('export async function printV2Desktop', 'window.printV2Desktop = async function printV2Desktop');

async function launchPage() {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 1200 } });
  await page.setContent('<!doctype html><html><head><style>.template-token{font-family:Arial;color:#123456}</style></head><body><main id="host"></main></body></html>');
  return { browser, page };
}

test('real Chromium mobile PDF adapter assembles one A4 PDF page per canonical semantic page and cleans staging', async () => {
  const { browser, page } = await launchPage();
  try {
    await page.addScriptTag({ content: mobileSource });
    const result = await page.evaluate(async () => {
      const host = document.querySelector('#host');
      const pages = [1, 2].map(index => {
        const element = document.createElement('section');
        element.className = 'template-token';
        element.innerHTML = '<header>Template header ' + index + '</header><main>Semantic page ' + index + '</main><footer>Template footer ' + index + '</footer>';
        host.appendChild(element);
        return { index: index - 1, element };
      });
      const calls = { captures: [], addPages: 0, images: 0, saves: [], constructor: null, canvases: [] };
      class MockPdf {
        constructor(options) { calls.constructor = options; }
        addPage(size, orientation) { calls.addPages += 1; calls.lastPage = { size, orientation }; }
        addImage(data, type, x, y, width, height) { calls.images += 1; calls.lastImage = { type, x, y, width, height }; }
        output(kind) { calls.outputKind = kind; return new Blob(['%PDF-1.7\n' + 'mock-pdf-content-'.repeat(20)], { type: 'application/pdf' }); }
        save(filename) { calls.saves.push(filename); }
      }
      const html2canvas = async (element, options) => {
        calls.captures.push({ text: element.textContent, width: options.width, height: options.height });
        const canvas = { width: 794, height: 1123, toDataURL: () => 'data:image/jpeg;base64,bW9jaw==' };
        calls.canvases.push(canvas);
        return canvas;
      };
      const view = { consumer: 'pdf', pageCount: 2, model: { pageCount: 2, candidateName: 'Browser Test', pages: pages.map(page => ({ index: page.index })) }, pages };
      const output = await window.generateV2MobilePdf(view, { document, html2canvas, jsPDF: MockPdf, candidateName: 'Browser Test' });
      return {
        output, calls, stagingCount: document.querySelectorAll('[data-v2-mobile-pdf-staging]').length,
        sourcePageCount: host.children.length,
        canvasDimensionsAfterCleanup: calls.canvases.map(canvas => [canvas.width, canvas.height])
      };
    });
    assert.equal(result.output.status, 'generated');
    assert.equal(result.output.engine, 'v2-mobile-pdf');
    assert.equal(result.output.pageCount, 2);
    assert.equal(result.output.mimeType, 'application/pdf');
    assert.ok(result.output.size > 100);
    assert.equal(result.calls.captures.length, 2);
    assert.match(result.calls.captures[0].text, /Semantic page 1/);
    assert.match(result.calls.captures[1].text, /Semantic page 2/);
    assert.equal(result.calls.addPages, 1);
    assert.equal(result.calls.images, 2);
    assert.equal(result.calls.constructor.format, 'a4');
    assert.equal(result.calls.lastImage.width, 210);
    assert.equal(result.calls.lastImage.height, 297);
    assert.equal(result.calls.saves.length, 1);
    assert.equal(result.stagingCount, 0);
    assert.equal(result.sourcePageCount, 2);
    assert.deepEqual(result.canvasDimensionsAfterCleanup, [[1, 1], [1, 1]]);
  } finally { await browser.close(); }
});

test('real Chromium desktop print adapter preserves semantic page order and template styles, then cleans iframe', async () => {
  const { browser, page } = await launchPage();
  try {
    await page.addInitScript(() => {
      if (window.parent !== window) {
        window.print = () => {
          window.parent.__v2PrintEvidence = {
            title: document.title,
            pages: [...document.querySelectorAll('[data-v2-desktop-print-page]')].map(node => node.textContent.trim()),
            pageCount: document.querySelectorAll('[data-v2-desktop-print-page]').length,
            pageRule: [...document.querySelectorAll('style')].map(node => node.textContent).join('\n').includes('@page{size:A4;margin:0}'),
            templateStyle: [...document.querySelectorAll('style')].map(node => node.textContent).join('\n').includes('.template-token{font-family:Arial;color:#123456}')
          };
          setTimeout(() => window.dispatchEvent(new Event('afterprint')), 0);
        };
      }
    });
    await page.addScriptTag({ content: desktopSource });
    const result = await page.evaluate(async () => {
      const pages = [1, 2].map(index => {
        const element = document.createElement('section');
        element.className = 'template-token';
        element.innerHTML = '<header>Header ' + index + '</header><main>Semantic desktop page ' + index + '</main><footer>Footer ' + index + '</footer>';
        return { index: index - 1, element };
      });
      const view = { consumer: 'print', pageCount: 2, model: { pageCount: 2, candidateName: 'Browser Test', pages: pages.map(page => ({ index: page.index })) }, pages };
      const output = await window.printV2Desktop(view, { document, candidateName: 'Browser Test' });
      await new Promise(resolve => setTimeout(resolve, 30));
      return { output, iframeCount: document.querySelectorAll('iframe[title="CV Builder V2 print document"]').length, evidence: window.__v2PrintEvidence || null };
    });
    assert.equal(result.output.status, 'print-dialog-opened');
    assert.equal(result.output.engine, 'v2-desktop-browser-print');
    assert.equal(result.output.pageCount, 2);
    assert.equal(result.iframeCount, 0);
    assert.ok(result.evidence);
    assert.equal(result.evidence.pageCount, 2);
    assert.match(result.evidence.pages[0], /Semantic desktop page 1/);
    assert.match(result.evidence.pages[1], /Semantic desktop page 2/);
    assert.equal(result.evidence.pageRule, true);
    assert.equal(result.evidence.templateStyle, true);
  } finally { await browser.close(); }
});

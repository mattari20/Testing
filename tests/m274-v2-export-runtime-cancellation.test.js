import test from 'node:test';
import assert from 'node:assert/strict';
import { generateV2MobilePdf } from '../src/export/v2-mobile-pdf-engine.js';
import { printV2Desktop } from '../src/export/v2-desktop-print-engine.js';

function createPdfView() {
  return {
    consumer: 'pdf',
    pageCount: 1,
    model: { pageCount: 1, candidateName: 'Test Candidate', pages: [{ index: 0 }] },
    pages: [{
      index: 0,
      element: {
        cloneNode() {
          return {
            hidden: false,
            setAttribute() {},
            querySelectorAll() { return []; },
            scrollWidth: 100,
            scrollHeight: 100
          };
        }
      }
    }]
  };
}

test('mobile PDF export aborts while waiting for fonts and removes its staging surface', async () => {
  const controller = new AbortController();
  let staging = null;
  const document = {
    styleSheets: [],
    fonts: { ready: new Promise(() => {}) },
    body: { appendChild(node) { staging = node; } },
    querySelectorAll() { return []; },
    createElement(tag) {
      if (tag === 'style') return { textContent: '' };
      return {
        style: {},
        setAttribute() {},
        appendChild() {},
        removeChild() {},
        querySelectorAll() { return []; },
        remove() { this.removed = true; }
      };
    }
  };
  const pending = generateV2MobilePdf(createPdfView(), {
    document,
    signal: controller.signal,
    html2canvas: async () => ({ width: 100, height: 100 }),
    jsPDF: class {}
  });
  await Promise.resolve();
  controller.abort();
  await assert.rejects(pending, { name: 'AbortError' });
  assert.equal(staging.removed, true);
});

test('desktop print export rejects an already-aborted runtime before creating a print frame', async () => {
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(
    printV2Desktop({ consumer: 'print' }, { signal: controller.signal }),
    { name: 'AbortError' }
  );
});

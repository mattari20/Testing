import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { createA4DocumentPagination, mountA4DocumentPages } from '../../src/ui/a4-document-pagination.js';

test('A4 pagination creates selectable continuation pages from a long native template root', async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 1200 } });
    await page.setContent('<!doctype html><html><body><div id="preview"></div></body></html>');
    await page.evaluate(() => {
      const style = document.createElement('style');
      style.textContent = '.native{width:210mm;height:297mm;overflow:hidden;box-sizing:border-box}.content{height:100%;display:flex;flex-direction:column}.block{height:600px;flex:0 0 600px;border:1px solid #000}';
      document.head.append(style);
      const root = document.createElement('div');
      root.className = 'native';
      root.dataset.v2TemplateRoot = '';
      root.innerHTML = '<div class="content"><section class="block">Page content A</section><section class="block">Page content B</section><section class="block">Page content C</section></div>';
      window.__paginationSource = root;
    });
    const result = await page.evaluate(async () => {
      const { createA4DocumentPagination, mountA4DocumentPages } = await import('/src/ui/a4-document-pagination.js');
      const source = window.__paginationSource;
      const pagination = createA4DocumentPagination(document, source);
      const mounted = mountA4DocumentPages(document.querySelector('#preview'), pagination, 1);
      return { pageCount: pagination.pageCount, measuredHeight: pagination.measuredHeight, mountedCount: mounted.pageCount };
    });
    assert.equal(result.pageCount, 2);
    assert.equal(result.mountedCount, 2);
    const secondPage = await page.evaluate(() => {
      const container = document.querySelector('#preview');
      const pages = [...container.querySelectorAll('[data-page-number]')];
      pages[1].hidden = false;
      const block = pages[1].querySelectorAll('.block')[2];
      const rect = block.getBoundingClientRect();
      const pageRect = pages[1].getBoundingClientRect();
      return {
        visible: !pages[1].hidden,
        pageHeight: pageRect.height,
        blockTopWithinPage: rect.top - pageRect.top,
        blockText: block.textContent.trim()
      };
    });
    assert.equal(secondPage.visible, true);
    assert.equal(secondPage.blockText, 'Page content C');
    assert.ok(secondPage.pageHeight > 1100 && secondPage.pageHeight < 1130);
    assert.ok(secondPage.blockTopWithinPage >= 0 && secondPage.blockTopWithinPage < 100);
  } finally {
    await browser.close();
  }
});

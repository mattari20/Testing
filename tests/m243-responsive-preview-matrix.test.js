import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer, createConnection } from 'node:net';

const TEMPLATES = [
  't01-modern-minimalist-cv-design_ats',
  't01-modern-minimalist-cv-design_simple',
  't01-modern-minimalist-cv-design_modern',
  't02-professional-cv-design_modern',
  't03-professional-cv-design_modern',
  't04-modern-blue-corporate_modern',
  't05-simple-cv-graphic-web-designer_modern',
  't06-professional-cv-graphic-designer_modern',
  't07-professional-cv-store-manager-incharge_modern'
];

async function freePort() {
  const server = createServer();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  server.close();
  await once(server, 'close');
  return port;
}

async function waitForServer(port, serverProcess, timeoutMs = 5000) {
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    if (serverProcess.exitCode !== null) throw new Error('Phase 4 test server exited: ' + serverProcess.exitCode);
    const ready = await new Promise(resolve => {
      const socket = createConnection({ port, host: '127.0.0.1' });
      socket.once('connect', () => { socket.end(); resolve(true); });
      socket.once('error', () => resolve(false));
    });
    if (ready) return;
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  throw new Error('Phase 4 test server did not become ready.');
}

test('Phase 4 responsive preview remains measurable across all native V2 templates and breakpoint transitions', async () => {
  const { chromium } = await import('playwright');
  const port = await freePort();
  const server = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { stdio: 'ignore' });
  await waitForServer(port, server);
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    page.setDefaultTimeout(12000);

    const viewports = [
      { width: 320, height: 740, mobile: true, columns: 1 },
      { width: 360, height: 800, mobile: true, columns: 1 },
      { width: 390, height: 844, mobile: true, columns: 1 },
      { width: 760, height: 900, mobile: true, columns: 1 },
      { width: 761, height: 900, mobile: false, columns: 1 },
      { width: 768, height: 900, mobile: false, columns: 1 },
      { width: 1000, height: 900, mobile: false, columns: 1 },
      { width: 1050, height: 900, mobile: false, columns: 1 },
      { width: 1051, height: 900, mobile: false, columns: 1 },
      { width: 1100, height: 900, mobile: false, columns: 2 },
      { width: 1440, height: 1000, mobile: false, columns: 2 }
    ];

    for (const templateId of TEMPLATES) {
      await page.goto('http://127.0.0.1:' + port + '/builder.html?template=' + encodeURIComponent(templateId), { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.v2ProductionReady === true);
      await page.waitForFunction(expected => {
        const select = document.querySelector('#template-select');
        const stage = document.querySelector('.v2-preview-stage');
        return select?.value === expected && stage?.clientWidth > 0 &&
          Number(stage.dataset.previewAvailableWidth) === Math.round(stage.clientWidth) &&
          Number(stage.dataset.previewNaturalWidth) > 1;
      }, templateId);

      for (const viewport of viewports) {
        await page.setViewportSize({ width: viewport.width, height: viewport.height });
        if (viewport.mobile) {
          await page.locator('#mobile-preview-tab').dispatchEvent('click');
          await page.waitForFunction(() => document.querySelector('#v2-editor')?.getAttribute('data-mobile-view') === 'preview');
        }
        await page.waitForFunction(() => {
          const stage = document.querySelector('.v2-preview-stage');
          return stage?.clientWidth > 0 &&
            Number(stage.dataset.previewAvailableWidth) === Math.round(stage.clientWidth) &&
            Number(stage.dataset.previewNaturalWidth) > 1;
        });
        const layout = await page.evaluate(() => {
          const editor = document.querySelector('#v2-editor');
          const form = document.querySelector('[data-v2-editor-form]');
          const preview = document.querySelector('[data-v2-editor-preview-root]');
          const stage = document.querySelector('.v2-preview-stage');
          const pageShell = stage?.firstElementChild;
          const columns = getComputedStyle(editor).gridTemplateColumns.trim().split(/\\s+/).length;
          const tabletLayout = matchMedia('(max-width: 1050px)').matches;
          const rect = node => {
            const value = node?.getBoundingClientRect();
            return value ? { width: value.width, height: value.height } : null;
          };
          return {
            documentWidth: document.documentElement.scrollWidth,
            bodyWidth: document.body.scrollWidth,
            columns,
            gridTemplateColumns: getComputedStyle(editor).gridTemplateColumns,
            tabletLayout,
            editorPanelInlineMaxHeight: editor.children[0].style.maxHeight,
            editorPanelInlineOverflowY: editor.children[0].style.overflowY,
            tabsVisible: getComputedStyle(document.querySelector('.mobile-view-switch')).display !== 'none',
            formDisplay: getComputedStyle(form).display,
            previewDisplay: getComputedStyle(preview).display,
            stage: rect(stage),
            page: rect(pageShell),
            availableWidth: Number(stage?.dataset.previewAvailableWidth),
            naturalWidth: Number(stage?.dataset.previewNaturalWidth),
            scale: Number(stage?.dataset.previewScale)
          };
        });
        assert.ok(layout.documentWidth <= viewport.width + 1,
          'no horizontal overflow for ' + templateId + ' at ' + viewport.width + 'px: ' + JSON.stringify(layout));
        if (viewport.columns !== undefined) {
          assert.equal(layout.columns, viewport.columns,
            'responsive column count for ' + templateId + ' at ' + viewport.width + 'px (CSS tablet breakpoint: ' + layout.tabletLayout + ', tracks: ' + layout.gridTemplateColumns + ')');
        }
        assert.equal(layout.tabsVisible, viewport.mobile,
          'mobile controls breakpoint for ' + templateId + ' at ' + viewport.width + 'px');
        if (layout.tabletLayout || viewport.mobile) {
          assert.equal(layout.editorPanelInlineMaxHeight, '',
            'stacked editor panel must not inherit desktop preview height for ' + templateId + ' at ' + viewport.width + 'px');
          assert.equal(layout.editorPanelInlineOverflowY, '',
            'stacked editor panel must not retain desktop internal scrolling for ' + templateId + ' at ' + viewport.width + 'px');
        }
        assert.ok(layout.stage?.width > 0 && layout.stage?.height > 0,
          'stage has measurable geometry for ' + templateId + ' at ' + viewport.width + 'px');
        assert.ok(layout.page?.width > 0 && layout.page?.height > 0,
          'page remains visible for ' + templateId + ' at ' + viewport.width + 'px');
        assert.ok(layout.page.width <= layout.stage.width + 2,
          'page fits stage for ' + templateId + ' at ' + viewport.width + 'px: ' + JSON.stringify(layout));
        assert.ok(layout.scale > 0 && layout.scale <= 1.001,
          'fit scale remains valid for ' + templateId + ' at ' + viewport.width + 'px');
        if (!viewport.mobile) {
          assert.notEqual(layout.formDisplay, 'none');
          assert.notEqual(layout.previewDisplay, 'none');
        }
      }
    }
  } finally {
    await browser.close();
    server.kill();
  }
});

test('Phase 4 mobile preview activation and template replacement receive fresh geometry', async () => {
  const { chromium } = await import('playwright');
  const port = await freePort();
  const server = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { stdio: 'ignore' });
  await waitForServer(port, server);
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.goto('http://127.0.0.1:' + port + '/builder.html?template=' + TEMPLATES[2], { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.v2ProductionReady === true);
    // Production readiness is published before the async first template fetch
    // finishes. Wait until the page shell is mounted so the runtime has also
    // installed its preview-visibility listener before activating mobile preview.
    await page.waitForFunction(() => {
      const stage = document.querySelector('.v2-preview-stage');
      return !!stage?.firstElementChild && !!stage.querySelector('[data-v2-template-root]');
    });
    await page.locator('#mobile-preview-tab').dispatchEvent('click');
    await page.waitForFunction(() => {
      const stage = document.querySelector('.v2-preview-stage');
      return document.querySelector('#v2-editor')?.getAttribute('data-mobile-view') === 'preview' &&
        stage?.clientWidth > 0 &&
        Number(stage.dataset.previewAvailableWidth) === Math.round(stage.clientWidth);
    });

    const oldPage = await page.locator('.v2-preview-stage').evaluateHandle(stage => stage.firstElementChild);
    const select = page.locator('#template-select');
    await select.selectOption(TEMPLATES[3]);
    await page.waitForFunction(expected => document.querySelector('#template-select')?.value === expected, TEMPLATES[3]);
    await page.waitForFunction(old => {
      const stage = document.querySelector('.v2-preview-stage');
      return stage?.firstElementChild && stage.firstElementChild !== old &&
        stage.clientWidth > 0 &&
        Number(stage.dataset.previewAvailableWidth) === Math.round(stage.clientWidth);
    }, oldPage);
    await oldPage.dispose();

    for (let cycle = 0; cycle < 3; cycle += 1) {
      await page.locator('#mobile-edit-tab').dispatchEvent('click');
      await page.locator('#mobile-preview-tab').dispatchEvent('click');
      await page.waitForFunction(() => {
        const stage = document.querySelector('.v2-preview-stage');
        return document.querySelector('#v2-editor')?.getAttribute('data-mobile-view') === 'preview' &&
          stage?.clientWidth > 0 &&
          Number(stage.dataset.previewAvailableWidth) === Math.round(stage.clientWidth) &&
          Number(stage.dataset.previewScale) > 0;
      });
    }
  } finally {
    await browser.close();
    server.kill();
  }
});

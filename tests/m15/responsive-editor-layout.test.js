import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer, createConnection } from 'node:net';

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
    if (serverProcess.exitCode !== null) {
      throw new Error('J04.09 local HTTP server exited before becoming ready (code ' + serverProcess.exitCode + ')');
    }
    const ready = await new Promise(resolve => {
      const socket = createConnection({ port, host: '127.0.0.1' });
      socket.once('connect', () => { socket.end(); resolve(true); });
      socket.once('error', () => resolve(false));
    });
    if (ready) return;
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  throw new Error('J04.09 local HTTP server did not become ready on port ' + port);
}

test('J04.09 responsive editor remains usable across phone, tablet and desktop viewports', async () => {
  const { chromium } = await import('playwright');
  const port = await freePort();
  const server = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { stdio: 'ignore' });
  await waitForServer(port, server);
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    await page.goto('http://127.0.0.1:' + port + '/builder.html?template=t01-modern-minimalist-cv-design_modern', { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.v2ProductionReady === true);
    await page.locator('[data-v2-editor-form] input:not([type="file"]):visible, [data-v2-editor-form] textarea:visible').first().waitFor({ state: 'visible' });

    const fullName = page.locator('[data-v2-editor-identity-field="fullName"]').first();
    await fullName.fill('Responsive Layout Acceptance');
    await fullName.blur();

    const viewports = [
      { width: 360, height: 800, mobileTabs: true, columns: 1 },
      { width: 390, height: 844, mobileTabs: true, columns: 1 },
      { width: 760, height: 900, mobileTabs: true, columns: 1 },
      { width: 768, height: 900, mobileTabs: false, columns: 1 },
      { width: 1000, height: 900, mobileTabs: false, columns: 1 },
      { width: 1440, height: 1000, mobileTabs: false, columns: 2 }
    ];

    for (const viewport of viewports) {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await page.waitForTimeout(50);
      const layout = await page.evaluate(() => {
        const editor = document.querySelector('#v2-editor');
        const form = document.querySelector('[data-v2-editor-form]');
        const preview = document.querySelector('[data-v2-editor-preview-root]');
        const tabs = document.querySelector('.mobile-view-switch');
        const columns = getComputedStyle(editor).gridTemplateColumns.trim().split(/\s+/).length;
        return {
          width: innerWidth,
          documentWidth: document.documentElement.scrollWidth,
          bodyWidth: document.body.scrollWidth,
          columns,
          formVisible: !!form && getComputedStyle(form).display !== 'none',
          previewVisible: !!preview && getComputedStyle(preview).display !== 'none',
          tabsVisible: !!tabs && getComputedStyle(tabs).display !== 'none',
          formRect: form?.getBoundingClientRect().toJSON(),
          previewRect: preview?.getBoundingClientRect().toJSON()
        };
      });
      assert.ok(layout.documentWidth <= viewport.width + 1,
        'J04.09 no horizontal page overflow at ' + viewport.width + 'px: ' + JSON.stringify(layout));
      assert.equal(layout.columns, viewport.columns,
        'J04.09 expected responsive column count at ' + viewport.width + 'px');
      assert.equal(layout.tabsVisible, viewport.mobileTabs,
        'J04.09 mobile edit/preview tabs visibility at ' + viewport.width + 'px');
      assert.ok(layout.formRect.width > 0,
        'J04.09 editor form retains measurable layout at ' + viewport.width + 'px');
      if (!viewport.mobileTabs) assert.ok(layout.previewRect.width > 0,
        'J04.09 preview retains measurable layout outside mobile tab mode at ' + viewport.width + 'px');
      if (!viewport.mobileTabs) {
        assert.equal(layout.formVisible, true, 'form remains visible outside mobile tab mode');
        assert.equal(layout.previewVisible, true, 'preview remains visible outside mobile tab mode');
      }
    }

    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(50);
    assert.equal(await page.locator('#v2-editor').getAttribute('data-mobile-view'), 'edit');
    assert.equal(await page.locator('#mobile-edit-tab').isVisible(), true);
    assert.equal(await page.locator('#mobile-preview-tab').isVisible(), true);
    assert.equal(await page.locator('#v2-editor > section').nth(1).evaluate(node => getComputedStyle(node).display), 'none');

    await page.locator('#mobile-preview-tab').dispatchEvent('click');
    await page.waitForFunction(() => document.querySelector('#v2-editor')?.getAttribute('data-mobile-view') === 'preview', null, { timeout: 5000 });
    assert.equal(await page.locator('#v2-editor').getAttribute('data-mobile-view'), 'preview');
    assert.equal(await page.locator('#v2-editor > section').nth(0).evaluate(node => getComputedStyle(node).display), 'none');
    assert.notEqual(await page.locator('#v2-editor > section').nth(1).evaluate(node => getComputedStyle(node).display), 'none');
    // Wait for a fresh measurement from the visible mobile stage, rather
    // than sleeping for an arbitrary interval or accepting the desktop width.
    const waitForFreshPreviewMeasurement = async (label) => {
      try {
        await page.waitForFunction(() => {
          const stage = document.querySelector('.v2-preview-stage');
          return stage && stage.clientWidth > 0 &&
            Number(stage.dataset.previewAvailableWidth) === Math.round(stage.clientWidth);
        }, null, { timeout: 5000 });
      } catch (error) {
        const diagnostics = await page.evaluate(() => {
          const stage = document.querySelector('.v2-preview-stage');
          const root = document.querySelector('[data-v2-editor-preview-root]');
          const editor = document.querySelector('#v2-editor');
          const previewPanel = root?.closest('section');
          const rect = node => {
            const value = node?.getBoundingClientRect();
            return value ? { x: value.x, y: value.y, width: value.width, height: value.height } : null;
          };
          return {
            viewport: { width: innerWidth, height: innerHeight },
            mobileView: editor?.getAttribute('data-mobile-view'),
            stage: rect(stage),
            stageClientWidth: stage?.clientWidth ?? null,
            stageOffsetWidth: stage?.offsetWidth ?? null,
            stageDataset: stage ? { ...stage.dataset } : null,
            stageComputed: stage ? {
              display: getComputedStyle(stage).display,
              width: getComputedStyle(stage).width,
              visibility: getComputedStyle(stage).visibility
            } : null,
            previewRoot: rect(root),
            previewPanel: rect(previewPanel),
            previewPanelDisplay: previewPanel ? getComputedStyle(previewPanel).display : null,
            page: rect(stage?.firstElementChild),
            pageOffsetWidth: stage?.firstElementChild?.offsetWidth ?? null
          };
        });
        throw new Error('J04.09 fresh preview measurement failed (' + label + '): ' +
          JSON.stringify(diagnostics) + '; original: ' + String(error?.message || error));
      }
    };
    await waitForFreshPreviewMeasurement('initial preview activation');

    const previewFit = await page.evaluate(() => {
      const stage = document.querySelector('.v2-preview-stage');
      const sheet = stage?.firstElementChild;
      const template = stage?.querySelector('[data-v2-template-root]');
      const rect = node => {
        const value = node?.getBoundingClientRect();
        return value ? { width: value.width, height: value.height } : null;
      };
      return {
        stage: rect(stage),
        stageClientWidth: stage?.clientWidth || 0,
        stageOffsetWidth: stage?.offsetWidth || 0,
        stageComputedWidth: stage ? getComputedStyle(stage).width : null,
        sheet: rect(sheet),
        template: rect(template),
        scale: stage?.dataset.previewScale || null,
        naturalWidth: stage?.dataset.previewNaturalWidth || null,
        naturalHeight: stage?.dataset.previewNaturalHeight || null,
        availableWidth: stage?.dataset.previewAvailableWidth || null,
        sheetTransform: sheet ? getComputedStyle(sheet).transform : null
      };
    });
    assert.ok(previewFit.stage?.width > 0 && previewFit.stage?.height > 0);
    assert.ok(previewFit.sheet?.width > 0 && previewFit.sheet?.height > 0);
    assert.ok(previewFit.template?.width > 0 && previewFit.template?.height > 0);
    assert.ok(previewFit.sheet.width <= previewFit.stage.width + 2,
      'J04.09 complete A4 page shell must fit within its preview stage: ' + JSON.stringify(previewFit));
    assert.ok(previewFit.template.width <= previewFit.stage.width + 2,
      'J04.09 native template must fit within its preview stage: ' + JSON.stringify(previewFit));
    assert.ok(previewFit.stage.height + 2 >= previewFit.sheet.height,
      'J04.09 preview stage must reserve the scaled page height: ' + JSON.stringify(previewFit));

    // Repeated Edit/Preview transitions must each trigger a new visible-width
    // measurement; stale desktop measurements must never be reused.
    for (let cycle = 0; cycle < 2; cycle += 1) {
      await page.locator('#mobile-edit-tab').click();
      assert.equal(await page.locator('#v2-editor').getAttribute('data-mobile-view'), 'edit');
      await page.locator('#mobile-preview-tab').click();
      await waitForFreshPreviewMeasurement('Edit/Preview cycle ' + (cycle + 1));
    }
    await page.locator('#mobile-edit-tab').click();
    assert.equal(await page.locator('#v2-editor').getAttribute('data-mobile-view'), 'edit');
    assert.equal(await fullName.inputValue(), 'Responsive Layout Acceptance');

    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.waitForTimeout(50);
    assert.equal(await fullName.inputValue(), 'Responsive Layout Acceptance',
      'J04.09 viewport changes must not discard editor content');
    assert.equal(await page.locator('[data-v2-editor-form]').isVisible(), true);
    assert.equal(await page.locator('[data-v2-editor-preview-root]').isVisible(), true);
  } finally {
    await browser.close();
    server.kill();
  }
});

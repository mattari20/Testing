import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';

async function freePort(){
  const server=createServer();
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const port=server.address().port;
  server.close();
  await once(server,'close');
  return port;
}


test('mobile More menu dismisses on outside click and after opening a tool', async () => {
  const { chromium } = await import('playwright');
  const port=await freePort();
  const server=spawn('python3',['-m','http.server',String(port),'--bind','127.0.0.1'],{stdio:'ignore'});
  const browser=await chromium.launch({headless:true});
  try {
    const page=await browser.newPage({viewport:{width:390,height:844}});
    await page.goto('http://127.0.0.1:'+port+'/builder.html',{waitUntil:'networkidle'});
    await page.waitForSelector('#cv-document-list .cv-document');
    await page.waitForFunction(() => window.v2ProductionReady === true);
    assert.ok(await page.locator('[data-v2-editor-form] input, [data-v2-editor-form] textarea, [data-v2-editor-form] select').count() > 0,
      'editor form fields should mount instead of remaining blank');
    assert.ok(await page.locator('[data-v2-editor-preview-root] [data-v2-template-root]').count() > 0,
      'CV preview template should mount instead of remaining blank');
    assert.match(await page.locator('#app-status').textContent(), /V2 editor ready/i,
      'startup status should confirm the editor is ready');
    const menu=page.locator('.toolbar-menu');
    const more=menu.locator('summary');

    assert.equal(await menu.evaluate(node=>node.open),false,'More menu should start closed on mobile');
    assert.equal(await page.locator('#career-tools-btn').isVisible(),false,'mobile tools should not cover the page before More is opened');

    await more.click();
    assert.equal(await menu.evaluate(node=>node.open),true,'More control should open the menu');
    await page.locator('.brand').click();
    assert.equal(await menu.evaluate(node=>node.open),false,'outside tap should close More menu');

    await more.click();
    assert.equal(await menu.evaluate(node=>node.open),true,'More control should reopen the menu');
    assert.equal(await menu.locator('.toolbar-secondary').evaluate(node=>getComputedStyle(node).position),'static',
      'open mobile More panel must stay in document flow instead of covering editor controls');

    // A control below the menu must remain clickable and close the menu.
    await page.locator('#mobile-preview-tab').click();
    assert.equal(await menu.evaluate(node=>node.open),false,'opening Preview should dismiss More menu');
    assert.equal(await page.locator('#v2-editor').getAttribute('data-mobile-view'),'preview',
      'Preview tab should still respond while More menu was open');

    // Save once so the Version History section is available, then verify
    // it remains reachable after opening More on a small viewport.
    await page.locator('#save-btn').click();
    await page.waitForSelector('#cv-version-history .cv-version-history-head');
    await more.click();
    assert.equal(await menu.evaluate(node=>node.open),true,'More control should reopen the menu');
    await page.locator('#cv-version-history .cv-version-history-head button').click();
    assert.equal(await menu.evaluate(node=>node.open),false,'opening Version History should dismiss More');
    assert.ok((await page.locator('#cv-version-history .cv-version-item').count()) > 0,
      'Version History should expand and show saved versions');

    await more.click();
    assert.equal(await menu.evaluate(node=>node.open),true,'More control should reopen the menu');
    await page.locator('#career-tools-btn').click();
    assert.equal(await menu.evaluate(node=>node.open),false,'choosing a tool should close More menu');
    await page.waitForFunction(()=>!document.querySelector('#career-tools-modal').hidden);
    await page.locator('[data-close-tool-modal="career-tools-modal"]').click();
  } finally {
    await browser.close();
    server.kill();
  }
});

test('production CV workspace supports multi-CV lifecycle and reload persistence', async () => {
  const { chromium } = await import('playwright');
  const port=await freePort();
  const server=spawn('python3',['-m','http.server',String(port),'--bind','127.0.0.1'],{stdio:'ignore'});
  const browser=await chromium.launch({headless:true});
  try {
    const context=await browser.newContext();
    const page=await context.newPage({viewport:{width:1440,height:1000}});
    await page.goto('http://127.0.0.1:'+port+'/?template=t01-modern-minimalist-cv-design_modern',{waitUntil:'networkidle'});
    await page.waitForSelector('#cv-document-list .cv-document');
    assert.equal(await page.locator('#cv-document-list .cv-document').count(),1);

    // Establish a real content baseline and a version that can be restored.
    const fullNameInput = page.locator('[data-v2-editor-identity-field="fullName"]').first();
    await fullNameInput.fill('Baseline Engineer');
    await fullNameInput.blur();
    await page.locator('#save-btn').click();
    await page.waitForTimeout(150);
    assert.ok((await page.locator('#cv-version-history').textContent()).includes('Version History'));

    const baselineName = await page.evaluate(() =>
      window.eStudentCVBuilderV2.surface.getState().session.application.masterProfile.careerData.identity.fullName
    );
    assert.equal(baselineName, 'Baseline Engineer');

    // Duplicate the edited original and verify the duplicate carries real content.
    await page.locator('#duplicate-cv-btn').click();
    await page.waitForTimeout(100);
    assert.equal(await page.locator('#cv-document-list .cv-document').count(),2);

    const duplicatedName = await page.evaluate(() =>
      window.eStudentCVBuilderV2.surface.getState().session.application.masterProfile.careerData.identity.fullName
    );
    assert.equal(duplicatedName, 'Baseline Engineer');

    // Switch back to the original CV and verify its content remains intact.
    const originalCard = page.locator('#cv-document-list .cv-document').first();
    await originalCard.click();
    await page.waitForTimeout(100);
    const switchedName = await page.evaluate(() =>
      window.eStudentCVBuilderV2.surface.getState().session.application.masterProfile.careerData.identity.fullName
    );
    assert.equal(switchedName, 'Baseline Engineer');

    page.once('dialog',dialog=>dialog.accept('Renamed CV'));
    await page.locator('#rename-cv-btn').click();
    await page.waitForTimeout(100);
    assert.equal(await page.locator('.cv-document-title', {hasText:'Renamed CV'}).count(),1);

    // Change real CV content, save a second version, then restore the first version.
    await fullNameInput.fill('Edited Engineer');
    await fullNameInput.blur();
    await page.locator('#save-btn').click();
    await page.waitForTimeout(200);
    assert.equal(await page.locator('#cv-version-history').getAttribute('hidden'),null);
    await page.locator('#cv-version-history button').filter({hasText:'View history'}).click();
    assert.ok((await page.locator('.cv-version-item').count()) >= 2);
    const versionCountBeforeNoOpSave = await page.locator('#cv-version-history .cv-version-item').count();
    await page.locator('#save-btn').click();
    await page.waitForTimeout(100);
    assert.equal(await page.locator('#cv-version-history .cv-version-item').count(), versionCountBeforeNoOpSave,
      'saving unchanged content should not create another version');

    const versionBeforeRestore = await page.evaluate(() =>
      window.eStudentCVBuilderV2.surface.getState().session.application.masterProfile.careerData.identity.fullName
    );
    assert.equal(versionBeforeRestore, 'Edited Engineer');

    const restoreButtons = page.locator('.cv-version-item button');
    assert.ok((await restoreButtons.count()) >= 2);
    page.once('dialog', dialog => dialog.accept());
    await restoreButtons.nth(1).click();
    await page.waitForTimeout(150);
    const restoredName = await page.evaluate(() =>
      window.eStudentCVBuilderV2.surface.getState().session.application.masterProfile.careerData.identity.fullName
    );
    assert.equal(restoredName, 'Baseline Engineer');
    assert.ok((await page.locator('#cv-version-history').textContent()).includes('Version History'));

    // Create a separate CV, then archive it to verify the active-document handoff.
    page.once('dialog',dialog=>dialog.accept('Second CV'));
    await page.locator('#new-cv-btn').click();
    await page.waitForTimeout(100);
    assert.equal(await page.locator('#cv-document-list .cv-document').count(),3);

    page.once('dialog',dialog=>dialog.accept());
    await page.locator('#archive-cv-btn').click();
    await page.waitForTimeout(100);
    assert.ok(await page.locator('.cv-document.archived').count() >= 1);
    assert.equal(await page.locator('#cv-document-list .cv-document').count(),3);

    await page.reload({waitUntil:'networkidle'});
    await page.waitForSelector('#cv-document-list .cv-document');
    assert.ok((await page.locator('#cv-document-list .cv-document').count()) >= 2);
  } finally {
    await browser.close();
    server.kill();
  }
});


test('adding editor items preserves the current viewport without jumping to the section top', async () => {
  const { chromium } = await import('playwright');
  const port = await freePort();
  const server = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], {stdio:'ignore'});
  const browser = await chromium.launch({headless:true});
  try {
    const page = await browser.newPage({viewport:{width:390,height:844}});
    await page.goto('http://127.0.0.1:' + port + '/builder.html?template=t01-modern-minimalist-cv-design_modern', {waitUntil:'networkidle'});
    await page.waitForFunction(() => window.v2ProductionReady === true);

    // Controlled A/B: run the same Add Skill action from a fresh page using
    // Playwright's locator.click() and a coordinate-based browser mouse click.
    // The latter avoids Playwright's actionability auto-scroll. Keep this
    // diagnostic independent from the assertions below so it identifies
    // whether the 15px shift is introduced by the test click mechanism.
    const runSkillClickExperiment = async mode => {
      const experimentPage = await browser.newPage({viewport:{width:390,height:844}});
      try {
        await experimentPage.goto('http://127.0.0.1:' + port + '/builder.html?template=t01-modern-minimalist-cv-design_modern', {waitUntil:'networkidle'});
        await experimentPage.waitForFunction(() => window.v2ProductionReady === true);
        const button = experimentPage.locator('[data-v2-editor-section="skills"] .editor-add-entry');
        await button.scrollIntoViewIfNeeded();
        const before = await button.evaluate(node => {
          const rect = node.getBoundingClientRect();
          return {top:rect.top,left:rect.left,width:rect.width,height:rect.height,scrollY:window.scrollY};
        });
        if (mode === 'locator') {
          await button.click();
        } else {
          await experimentPage.mouse.click(before.left + before.width / 2, before.top + before.height / 2);
        }
        await experimentPage.waitForFunction(() => {
          const section = document.querySelector('[data-v2-editor-section="skills"]');
          return section?.querySelectorAll('[data-v2-editor-entry]').length > 0;
        });
        await experimentPage.waitForTimeout(100);
        const after = await button.evaluate(node => {
          const rect = node.getBoundingClientRect();
          return {top:rect.top,left:rect.left,scrollY:window.scrollY};
        });
        return {mode,before,after,deltaTop:after.top-before.top,deltaScroll:after.scrollY-before.scrollY};
      } finally {
        await experimentPage.close();
      }
    };
    const clickExperiment = {
      locator: await runSkillClickExperiment('locator'),
      coordinate: await runSkillClickExperiment('coordinate')
    };
    console.log('CV_VIEWPORT_CLICK_AB_EXPERIMENT ' + JSON.stringify(clickExperiment));

    const checkViewportPreserved = async (button, countLocator, expectedCount, label) => {
      await button.scrollIntoViewIfNeeded();
      const before = await page.evaluate(() => ({
        x:window.scrollX,y:window.scrollY,
        documentHeight:document.documentElement.scrollHeight
      }));
      const clickGeometry = await button.evaluate(node => {
        const rect = node.getBoundingClientRect();
        const x = rect.left + rect.width / 2;
        const y = rect.top + rect.height / 2;
        const hit = document.elementFromPoint(x, y);
        return {
          rect: {left:rect.left, top:rect.top, right:rect.right, bottom:rect.bottom, width:rect.width, height:rect.height},
          center: {x,y},
          hitTag: hit?.tagName || null,
          hitClass: typeof hit?.className === 'string' ? hit.className : null,
          hitText: hit?.textContent?.trim()?.slice(0,120) || null,
          hitIsButton: hit === node,
          buttonOuterHTML: node.outerHTML.slice(0,600),
          pointerEvents: getComputedStyle(node).pointerEvents,
          visibility: getComputedStyle(node).visibility,
          display: getComputedStyle(node).display
        };
      });
      // Playwright may perform a final scroll adjustment between its
      // actionability check and dispatching pointerdown. The runtime's
      // preservation contract begins at the actual user interaction, so
      // capture the control geometry at pointerdown rather than comparing
      // against a potentially stale pre-actionability measurement.
      await button.evaluate(node => {
        node.dataset.viewportPointerDownTop = '';
        node.addEventListener('pointerdown', () => {
          node.dataset.viewportPointerDownTop = String(node.getBoundingClientRect().top);
        }, {once:true, capture:true});
      });
      const buttonTopBeforeActionability = await button.evaluate(node => node.getBoundingClientRect().top);
      await button.click();
      const buttonTop = await button.evaluate(node => Number(node.dataset.viewportPointerDownTop));
      try {
        await page.waitForFunction(({selector,count}) => document.querySelectorAll(selector).length === count,
          {selector:countLocator, count:expectedCount}, {timeout:5000});
      } catch (error) {
        const diagnostics = await page.evaluate((selector) => {
          const app = window.eStudentCVBuilderV2;
          const sections = app?.surface?.getState()?.session?.application?.masterProfile?.careerData?.sections || [];
          return {
            sectionSummary: sections.map(section => ({id:section.id,type:section.type,repeatable:section.repeatable,entries:section.entries?.length,fields:section.fields?.length})),
            action: [...document.querySelectorAll('[data-v2-editor-command]')].map(node => ({type:node.dataset.v2EditorCommand,target:node.dataset.v2Target,payload:node.dataset.v2Payload,text:node.textContent.trim()})).filter(item => ['add-entry','add-field','add-section'].includes(item.type)),
            renderedEntries: document.querySelectorAll(selector).length,
            lastAction: document.querySelector('[data-v2-editor-form]')?.dataset.v2LastEditorAction || null,
            lastActionError: document.querySelector('[data-v2-editor-form]')?.dataset.v2LastEditorActionError || null,
            viewportAnchor: (() => { const root = document.querySelector('[data-v2-editor-root]'); return root?.dataset.v2ViewportAnchor ? JSON.parse(root.dataset.v2ViewportAnchor) : null; })(),
            eventPipeline: (() => { const root = document.querySelector('[data-v2-editor-root]'); return root ? {clickSeen:root.dataset.v2ActionClickSeen || '0', matched:root.dataset.v2ActionMatched || null, resolution:root.dataset.v2ActionResolution || null, dispatch:root.dataset.v2ActionDispatch || null, pathLength:root.dataset.v2ActionPathLength || null, pathCandidate:root.dataset.v2ActionPathCandidate || null, targetCandidate:root.dataset.v2ActionTargetCandidate || null, legacyCandidate:root.dataset.v2ActionLegacyCandidate || null, pathNodes:root.dataset.v2ActionPathNodes || null, targetMarkup:root.dataset.v2ActionTargetMarkup || null, coordinates:root.dataset.v2ActionCoordinates || null, contained:root.dataset.v2ActionContained || null, eventTarget:root.dataset.v2ActionTarget || null} : null; })(),
            editorText: document.querySelector('[data-v2-editor-form]')?.innerText?.slice(0,1200) || ''
          };
        }, countLocator);
        throw new Error(label + ' did not produce expected content; clickGeometry=' + JSON.stringify(clickGeometry) + '; diagnostics=' + JSON.stringify(diagnostics) + '; original=' + error.message);
      }
      await page.waitForTimeout(100);
      const after = await page.evaluate(() => ({
        x:window.scrollX,y:window.scrollY,
        documentHeight:document.documentElement.scrollHeight
      }));
      const newButtonTop = await button.evaluate(node => node.getBoundingClientRect().top);
      // Adding a row immediately before its action button can legitimately change
      // document scrollY through browser scroll anchoring. The user-visible
      // requirement is that the action remains within a 3px viewport tolerance
      // and the page does not jump back to the section top. Small layout/scroll
      // anchoring adjustments are expected when a new row is inserted.
      const viewportDiagnostics = await page.evaluate(() => {
        const root = document.querySelector('[data-v2-editor-root]');
        const form = document.querySelector('[data-v2-editor-form]');
        return {
          anchor: root?.dataset.v2ViewportAnchor ? JSON.parse(root.dataset.v2ViewportAnchor) : null,
          viewportEvents: root?.dataset.v2ViewportEvents ? JSON.parse(root.dataset.v2ViewportEvents) : [],
          scrollY: window.scrollY,
          rootScrollHeight: root?.scrollHeight ?? null,
          formScrollHeight: form?.scrollHeight ?? null,
          activeElement: document.activeElement?.outerHTML?.slice(0,300) || null
        };
      });
      assert.ok(Number.isFinite(buttonTop) && Math.abs(newButtonTop-buttonTop) <= 3,
        label + ' action must stay at the same viewport position from pointerdown (preActionabilityTop=' + buttonTopBeforeActionability + ', pointerDownTop=' + buttonTop + ', afterTop=' + newButtonTop + ', beforeScroll=' + JSON.stringify(before) + ', afterScroll=' + JSON.stringify(after) + ', viewportDiagnostics=' + JSON.stringify(viewportDiagnostics) + ')');
      const documentGrowth = Math.max(0, after.documentHeight - before.documentHeight);
      const allowedScrollShift = documentGrowth + 3;
      assert.ok(Math.abs(after.x-before.x) <= 1 && Math.abs(after.y-before.y) <= allowedScrollShift,
        label + ' must not scroll farther than the actual document growth (growth=' + documentGrowth + 'px, allowed=' + allowedScrollShift + 'px, before=' + JSON.stringify(before) + ', after=' + JSON.stringify(after) + ')');
    };

    const skillButton = page.locator('[data-v2-editor-section="skills"] .editor-add-entry');
    const skillsBefore = await page.locator('[data-v2-editor-section="skills"] [data-v2-editor-entry]').count();
    await checkViewportPreserved(skillButton, '[data-v2-editor-section="skills"] [data-v2-editor-entry]', skillsBefore + 1, 'Add Skill');

    const languageButton = page.locator('[data-v2-editor-section="languages"] .editor-add-entry');
    const languagesBefore = await page.locator('[data-v2-editor-section="languages"] [data-v2-editor-entry]').count();
    await checkViewportPreserved(languageButton, '[data-v2-editor-section="languages"] [data-v2-editor-entry]', languagesBefore + 1, 'Add Language');

    const addSection = page.locator('.editor-add-section');
    const sectionsBefore = await page.locator('[data-v2-editor-section]').count();
    await checkViewportPreserved(addSection, '[data-v2-editor-section]', sectionsBefore + 1, 'Add Custom Section');

    const customSection = page.locator('.editor-section-card:has(.editor-custom-title)').last();
    const addField = customSection.locator('.editor-add-field');
    await addField.scrollIntoViewIfNeeded();
    const fieldScrollBefore = await page.evaluate(() => ({x:window.scrollX,y:window.scrollY}));
    const fieldButtonTop = await addField.evaluate(node => node.getBoundingClientRect().top);
    await addField.click();
    await page.waitForSelector('.editor-section-card:has(.editor-custom-title) .editor-field-card');
    await page.waitForTimeout(100);
    const fieldScrollAfter = await page.evaluate(() => ({x:window.scrollX,y:window.scrollY}));
    const fieldButtonAfter = customSection.locator('.editor-add-field');
    const fieldButtonTopAfter = await fieldButtonAfter.evaluate(node => node.getBoundingClientRect().top);
    // The added field may alter the document scroll offset, but the action
    // control itself must remain anchored in the same viewport position.
    assert.ok(Math.abs(fieldButtonTopAfter-fieldButtonTop) <= 2,
      'Add Field must keep the action at the same viewport position');
    assert.ok(Math.abs(fieldScrollAfter.y-fieldScrollBefore.y) <= 200 && Math.abs(fieldScrollAfter.x-fieldScrollBefore.x) <= 1,
      'Add Field must not jump the viewport to the section top');
  } finally {
    await browser.close();
    server.kill();
  }
});

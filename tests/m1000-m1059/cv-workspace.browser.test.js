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

    const checkViewportPreserved = async (button, countLocator, expectedCount, label) => {
      await button.scrollIntoViewIfNeeded();
      const before = await page.evaluate(() => ({x:window.scrollX,y:window.scrollY}));
      const beforeGeometry = await button.evaluate(node => {
        const section=node.closest('.editor-section-card');
        const rect=section?.getBoundingClientRect();
        return {buttonTop:node.getBoundingClientRect().top,sectionTop:rect?.top,sectionHeight:rect?.height,
          sectionBottom:rect?.bottom,previous:section?.previousElementSibling?.outerHTML.slice(0,500),
          previousHeight:section?.previousElementSibling?.getBoundingClientRect().height,
          formTop:node.closest('[data-v2-editor-form]')?.getBoundingClientRect().top,
          formHeight:node.closest('[data-v2-editor-form]')?.getBoundingClientRect().height,
          ancestors:(()=>{const out=[];for(let el=section;el&&el!==document.documentElement;el=el.parentElement){const r=el.getBoundingClientRect();const s=getComputedStyle(el);out.push({tag:el.tagName,className:String(el.className||'').slice(0,80),top:r.top,height:r.height,display:s.display,alignItems:s.alignItems,justifyContent:s.justifyContent,transform:s.transform,scrollTop:el.scrollTop,children:[...el.children].map(child=>({tag:child.tagName,className:String(child.className||'').slice(0,70),top:child.getBoundingClientRect().top,height:child.getBoundingClientRect().height,display:getComputedStyle(child).display}))});}return out;})()};
      });
      const buttonTop = beforeGeometry.buttonTop;
      await button.click();
      assert.equal(await page.locator('.workspace-menu').evaluate(node => node.open), true,
        label + ' must not collapse the workspace panel during editor interaction');
      await page.waitForFunction(({selector,count}) => document.querySelectorAll(selector).length === count,
        {selector:countLocator, count:expectedCount});
      await page.waitForTimeout(100);
      const after = await page.evaluate(() => ({x:window.scrollX,y:window.scrollY}));
      const afterButton = page.locator(button).first();
      assert.ok(Math.abs(after.x-before.x) <= 1 && Math.abs(after.y-before.y) <= 1,
        label + ' must not change page scroll (before=' + JSON.stringify(before) + ', after=' + JSON.stringify(after) + ')');
      const diagnostics = await button.evaluate(node => {
        const section = node.closest('.editor-section-card');
        const form = node.closest('[data-v2-editor-form]');
        const ancestors = [];
        for (let current = section; current && current !== document.documentElement; current = current.parentElement) {
          const rect = current.getBoundingClientRect();
          const style = getComputedStyle(current);
          ancestors.push({tag: current.tagName, id: current.id, className: String(current.className || '').slice(0, 100),
            top: rect.top, height: rect.height, scrollTop: current.scrollTop, scrollHeight: current.scrollHeight,
            clientHeight: current.clientHeight, display: style.display, position: style.position, overflowY: style.overflowY});
        }
        const siblings = [...(form?.children || [])].map(child => ({className: String(child.className || '').slice(0, 100),
          top: child.getBoundingClientRect().top, height: child.getBoundingClientRect().height}));
        return {top: node.getBoundingClientRect().top, sectionTop: section?.getBoundingClientRect().top,
          sectionHeight: section?.getBoundingClientRect().height, previous: section?.previousElementSibling?.outerHTML.slice(0, 500),
          previousHeight: section?.previousElementSibling?.getBoundingClientRect().height, ancestors, siblings,
          scrollHeight: document.documentElement.scrollHeight, clientHeight: document.documentElement.clientHeight,
          appShellChildren:(()=>{const host=document.querySelector('.app-shell');return [...(host?.children||[])].map(el=>{const r=el.getBoundingClientRect(),s=getComputedStyle(el);return {tag:el.tagName,className:String(el.className||'').slice(0,80),top:r.top,height:r.height,display:s.display,position:s.position,marginTop:s.marginTop,gridRow:s.gridRow};});})(),
          active: document.activeElement?.outerHTML?.slice(0, 250)};
      });
      console.log('[viewport-diagnostic]', label, JSON.stringify({buttonTop, before, after, beforeGeometry, diagnostics}));
      const newButtonTop = diagnostics.top;
      assert.ok(Math.abs(newButtonTop-buttonTop) <= 2,
        label + ' action must stay at the same viewport position');
    };

    const skillButton = page.locator('[data-v2-editor-section="skills"] .editor-add-entry');
    const skillsBefore = await page.locator('[data-v2-editor-section="skills"] [data-v2-editor-entry]').count();
    await checkViewportPreserved(skillButton, '[data-v2-editor-section="skills"] [data-v2-editor-entry]', skillsBefore + 1, 'Add Skill');

    const languageButton = page.locator('[data-v2-editor-section="languages"] .editor-add-entry');
    const languagesBefore = await page.locator('[data-v2-editor-section="languages"] [data-v2-editor-entry]').count();
    await checkViewportPreserved(languageButton, '[data-v2-editor-section="languages"] [data-v2-editor-entry]', languagesBefore + 1, 'Add Language');

    // Adding a custom section inserts a new block immediately before the
    // Add Section button. The button is therefore expected to move down by
    // the new block's height; use the last pre-existing section as the
    // viewport anchor instead of asserting that the insertion button stays put.
    const addSection = page.locator('.editor-add-section');
    await addSection.scrollIntoViewIfNeeded();
    const sectionsBefore = await page.locator('[data-v2-editor-section]').count();
    const existingSectionAnchor = page.locator('[data-v2-editor-section]').nth(sectionsBefore - 1);
    const existingSectionTop = await existingSectionAnchor.evaluate(node => node.getBoundingClientRect().top);
    const customSectionScrollBefore = await page.evaluate(() => ({x:window.scrollX,y:window.scrollY}));
    await addSection.click();
    await page.waitForFunction(count => document.querySelectorAll('[data-v2-editor-section]').length === count,
      sectionsBefore + 1);
    await page.waitForTimeout(100);
    assert.equal(await page.locator('.workspace-menu').evaluate(node => node.open), true,
      'Add Custom Section must not collapse the workspace panel during editor interaction');
    const customSectionScrollAfter = await page.evaluate(() => ({x:window.scrollX,y:window.scrollY}));
    const existingSectionTopAfter = await existingSectionAnchor.evaluate(node => node.getBoundingClientRect().top);
    assert.ok(Math.abs(customSectionScrollAfter.x-customSectionScrollBefore.x) <= 1 &&
      Math.abs(customSectionScrollAfter.y-customSectionScrollBefore.y) <= 1,
      'Add Custom Section must preserve the page scroll position');
    assert.ok(Math.abs(existingSectionTopAfter-existingSectionTop) <= 2,
      'Adding a custom section must not move the existing editor content in the viewport');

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
    assert.ok(Math.abs(fieldScrollAfter.y-fieldScrollBefore.y) <= 1 && Math.abs(fieldScrollAfter.x-fieldScrollBefore.x) <= 1,
      'Add Field must preserve the page scroll position');
    assert.ok(Math.abs(fieldButtonTopAfter-fieldButtonTop) <= 2,
      'Add Field must keep the action at the same viewport position');
  } finally {
    await browser.close();
    server.kill();
  }
});

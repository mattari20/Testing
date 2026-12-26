import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

test('A4 pagination creates selectable continuation pages from a long native template root', async () => {
  const sourcePath = new URL('../src/ui/a4-document-pagination.js', import.meta.url);
  const server = createServer(async (request, response) => {
    try {
      if (request.url === '/') {
        response.writeHead(200, { 'content-type': 'text/html' });
        response.end('<!doctype html><html><head></head><body></body></html>');
        return;
      }
      const moduleSource = await readFile(sourcePath);
      response.writeHead(200, { 'content-type': 'text/javascript' });
      response.end(moduleSource);
    } catch (error) {
      response.writeHead(500);
      response.end(String(error));
    }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 1200 } });
    await page.goto('http://127.0.0.1:' + address.port + '/');
    await page.setContent('<!doctype html><html><body><div id="preview"></div></body></html>');
    await page.evaluate(() => {
      const style = document.createElement('style');
      style.textContent = '.native{width:210mm;height:297mm;overflow:hidden;box-sizing:border-box}.content{height:100%;overflow:hidden;display:flex;flex-direction:column}.block{height:600px;flex:0 0 600px;border:1px solid #000}';
      document.head.append(style);
      const root = document.createElement('div');
      root.className = 'native';
      root.dataset.v2TemplateRoot = '';
      root.innerHTML = '<div class="content"><section class="block">Page content A</section><section class="block">Page content B</section><section class="block">Page content C</section></div>';
      window.__paginationSource = root;
    });
    const result = await page.evaluate(async () => {
      const { createA4DocumentPagination, mountA4DocumentPages, selectA4DocumentPage } = await import('/a4-document-pagination.js');
      const pagination = createA4DocumentPagination(document, window.__paginationSource);
      const container = document.querySelector('#preview');
      const mounted = mountA4DocumentPages(container, pagination, 1);
      const selected = selectA4DocumentPage(container, 2);
      return { pageCount: pagination.pageCount, measuredHeight: pagination.measuredHeight, verticalMargin: pagination.verticalMargin, contentHeight: pagination.contentHeight, mountedCount: mounted.pageCount, selectedPage: selected.currentPage, visiblePages: [...container.querySelectorAll('[data-page-number]')].filter(node => !node.hidden).length, activePages: [...container.querySelectorAll('[data-page-number]')].filter(node => node.getAttribute('data-page-active') === 'true').length };
    });
    assert.equal(result.pageCount, 2);
    assert.ok(result.verticalMargin > 40 && result.verticalMargin < 50);
    assert.ok(result.contentHeight < 1040 && result.contentHeight > 1020);
    assert.equal(result.mountedCount, 2);
    assert.equal(result.selectedPage, 2);
    assert.equal(result.visiblePages, 2);
    assert.equal(result.activePages, 1);
    const secondPage = await page.evaluate(() => {
      const pages = [...document.querySelectorAll('#preview [data-page-number]')];
      pages[1].hidden = false;
      const block = pages[1].querySelectorAll('.block')[1];
      const rect = block.getBoundingClientRect();
      const pageRect = pages[1].getBoundingClientRect();
      const viewport = pages[1].querySelector('.v2-a4-page-content-viewport');
      const viewportRect = viewport.getBoundingClientRect();
      return {
        visible: !pages[1].hidden,
        pageHeight: pageRect.height,
        blockTopWithinPage: rect.top - pageRect.top,
        contentTopWithinPage: viewportRect.top - pageRect.top,
        contentBottomWithinPage: pageRect.bottom - viewportRect.bottom,
        contentHeight: viewportRect.height,
        blockText: block.textContent.trim()
      };
    });
    assert.equal(secondPage.visible, true);
    assert.equal(secondPage.blockText, 'Page content B');
    assert.ok(secondPage.pageHeight > 1100 && secondPage.pageHeight < 1130);
    assert.ok(secondPage.contentTopWithinPage >= 40 && secondPage.contentTopWithinPage < 50, JSON.stringify(secondPage));
    assert.ok(secondPage.contentBottomWithinPage >= 40 && secondPage.contentBottomWithinPage < 50, JSON.stringify(secondPage));
    assert.ok(secondPage.contentHeight > 1020 && secondPage.contentHeight < 1040, JSON.stringify(secondPage));
    assert.ok(secondPage.blockTopWithinPage < secondPage.contentTopWithinPage, JSON.stringify(secondPage));

    const absoluteOverflow = await page.evaluate(async () => {
      const root = window.__paginationSource;
      const overflow = document.createElement('div');
      overflow.style.cssText = 'position:absolute;left:0;top:2450px;width:100px;height:120px;background:#ddd';
      overflow.textContent = 'positioned continuation';
      root.appendChild(overflow);
      const { createA4DocumentPagination } = await import('/a4-document-pagination.js');
      const result = createA4DocumentPagination(document, root);
      return { pageCount: result.pageCount, measuredHeight: result.measuredHeight };
    });
    assert.ok(absoluteOverflow.measuredHeight >= 2570, JSON.stringify(absoluteOverflow));
    assert.ok(absoluteOverflow.pageCount >= 3, JSON.stringify(absoluteOverflow));
  } finally {
    await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
});


test('A4 pagination moves complete sections to the next page instead of cutting them', async () => {
  const sourcePath = new URL('../src/ui/a4-document-pagination.js', import.meta.url);
  const server = createServer(async (request, response) => {
    if (request.url === '/') {
      response.writeHead(200, { 'content-type': 'text/html' });
      response.end('<!doctype html><html><head></head><body></body></html>');
      return;
    }
    response.writeHead(200, { 'content-type': 'text/javascript' });
    response.end(await readFile(sourcePath));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 1200 } });
    await page.goto('http://127.0.0.1:' + server.address().port + '/');
    await page.evaluate(() => {
      const root = document.createElement('div');
      root.style.cssText = 'position:relative;width:210mm;height:2600px;overflow:hidden';
      root.innerHTML = [
        '<h2 data-v2-section="intro" style="position:absolute;top:900px;height:30px">SECTION ONE</h2>',
        '<div style="position:absolute;top:940px;height:300px;width:100%">Section one complete body</div>',
        '<h2 data-v2-section="next" style="position:absolute;top:1500px;height:30px">SECTION TWO</h2>',
        '<div style="position:absolute;top:1540px;height:300px;width:100%">Section two complete body</div>'
      ].join('');
      window.__sectionSource = root;
    });
    const result = await page.evaluate(async () => {
      const { createA4DocumentPagination, mountA4DocumentPages } = await import('/a4-document-pagination.js');
      const pagination = createA4DocumentPagination(document, window.__sectionSource);
      const container = document.createElement('div');
      document.body.appendChild(container);
      mountA4DocumentPages(container, pagination, 1);
      const pages = [...container.querySelectorAll('[data-page-number]')];
      const firstViewport = pages[0].querySelector('.v2-a4-page-content-viewport');
      const secondViewport = pages[1].querySelector('.v2-a4-page-content-viewport');
      const secondHeading = pages[1].querySelector('[data-v2-section="intro"]');
      const firstViewportRect = firstViewport.getBoundingClientRect();
      const secondHeadingRect = secondHeading.getBoundingClientRect();
      return {
        pageCount: pagination.pageCount,
        firstViewportHeight: firstViewportRect.height,
        secondHeadingTop: secondHeadingRect.top - pages[1].getBoundingClientRect().top,
        topMargin: secondViewport.getBoundingClientRect().top - pages[1].getBoundingClientRect().top
      };
    });
    assert.ok(result.pageCount >= 2, JSON.stringify(result));
    assert.ok(result.firstViewportHeight < 920, JSON.stringify(result));
    assert.ok(Math.abs(result.secondHeadingTop - result.topMargin) < 2, JSON.stringify(result));
  } finally {
    await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
});


test('custom section wrapper moves with its heading and all fields to the next A4 page', async () => {
  const sourcePath = new URL('../src/ui/a4-document-pagination.js', import.meta.url);
  const server = createServer(async (request, response) => {
    if (request.url === '/') {
      response.writeHead(200, { 'content-type': 'text/html' });
      response.end('<!doctype html><html><head></head><body><div id="preview"></div></body></html>');
      return;
    }
    response.writeHead(200, { 'content-type': 'text/javascript' });
    response.end(await readFile(sourcePath));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 1200 } });
    await page.goto('http://127.0.0.1:' + server.address().port + '/');
    await page.evaluate(() => {
      const style = document.createElement('style');
      style.textContent = '.native{position:relative;width:210mm;height:2600px;overflow:hidden}.custom{position:absolute;top:900px;left:20px;width:500px;height:260px}.custom h2{height:30px;margin:0}.custom .field{height:70px}';
      document.head.appendChild(style);
      const root = document.createElement('div');
      root.className = 'native';
      root.dataset.v2TemplateRoot = '';
      root.innerHTML = '<div style="position:absolute;top:100px;height:600px">Earlier content</div><section class="custom" data-v2-custom-section-id="custom-1"><h2>NEW SECTION</h2><div class="field">Field one</div><div class="field">Field two</div></section><div style="position:absolute;top:1500px;height:400px">Later content</div>';
      window.__customPaginationSource = root;
    });
    const result = await page.evaluate(async () => {
      const { createA4DocumentPagination, mountA4DocumentPages } = await import('/a4-document-pagination.js');
      const pagination = createA4DocumentPagination(document, window.__customPaginationSource);
      const container = document.querySelector('#preview');
      mountA4DocumentPages(container, pagination, 1);
      const pages = [...container.querySelectorAll('[data-page-number]')];
      const section = pages[1].querySelector('[data-v2-custom-section-id="custom-1"]');
      const viewport = pages[1].querySelector('.v2-a4-page-content-viewport');
      const sectionRect = section.getBoundingClientRect();
      const pageRect = pages[1].getBoundingClientRect();
      const viewportRect = viewport.getBoundingClientRect();
      return {
        pageCount: pagination.pageCount,
        sectionTop: sectionRect.top - pageRect.top,
        sectionBottom: sectionRect.bottom - pageRect.top,
        viewportTop: viewportRect.top - pageRect.top,
        viewportBottom: viewportRect.bottom - pageRect.top,
        text: section.textContent
      };
    });
    assert.ok(result.pageCount >= 2, JSON.stringify(result));
    assert.ok(Math.abs(result.sectionTop - result.viewportTop) < 2, JSON.stringify(result));
    assert.ok(result.sectionBottom <= result.viewportBottom + 1, JSON.stringify(result));
    assert.match(result.text, /NEW SECTION/);
    assert.match(result.text, /Field one/);
    assert.match(result.text, /Field two/);
  } finally {
    await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
});


test('native section pagination measures overflowing descendants, not only wrapper boxes', async () => {
  const sourcePath = new URL('../src/ui/a4-document-pagination.js', import.meta.url);
  const server = createServer(async (request, response) => {
    if (request.url === '/') {
      response.writeHead(200, { 'content-type': 'text/html' });
      response.end('<!doctype html><html><head></head><body><div id="preview"></div></body></html>');
      return;
    }
    response.writeHead(200, { 'content-type': 'text/javascript' });
    response.end(await readFile(sourcePath));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 1200 } });
    await page.goto('http://127.0.0.1:' + server.address().port + '/');
    await page.evaluate(() => {
      const root = document.createElement('div');
      root.style.cssText = 'position:relative;width:210mm;height:2600px;overflow:visible';
      root.innerHTML = [
        '<div style="position:absolute;top:0;height:850px;width:100%">Earlier content</div>',
        '<h2 data-v2-section="skills" style="position:absolute;top:900px;height:30px;margin:0">SKILLS</h2>',
        '<div class="skills-list" style="position:absolute;top:935px;height:40px;width:100%;overflow:visible">',
        '<div style="height:30px">Visible skills</div>',
        '<div style="position:absolute;top:180px;height:100px">Overflowing final skills</div>',
        '</div>',
        '<div style="position:absolute;top:1500px;height:300px;width:100%">Later content</div>'
      ].join('');
      window.__overflowingSectionSource = root;
    });
    const result = await page.evaluate(async () => {
      const { createA4DocumentPagination, mountA4DocumentPages } = await import('/a4-document-pagination.js');
      const pagination = createA4DocumentPagination(document, window.__overflowingSectionSource);
      const container = document.querySelector('#preview');
      mountA4DocumentPages(container, pagination, 1);
      const pages = [...container.querySelectorAll('[data-page-number]')];
      const heading = pages[1].querySelector('[data-v2-section="skills"]');
      const viewport = pages[1].querySelector('.v2-a4-page-content-viewport');
      return {
        pageCount: pagination.pageCount,
        headingTop: heading.getBoundingClientRect().top - pages[1].getBoundingClientRect().top,
        viewportTop: viewport.getBoundingClientRect().top - pages[1].getBoundingClientRect().top,
        overflowText: pages[1].textContent.includes('Overflowing final skills')
      };
    });
    assert.ok(result.pageCount >= 2, JSON.stringify(result));
    assert.ok(result.headingTop >= result.viewportTop && result.headingTop < result.viewportTop + 100, JSON.stringify(result));
    assert.equal(result.overflowText, true, JSON.stringify(result));
  } finally {
    await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
});


test('shared A4 page boundaries keep native and movable custom sections together in both columns', async () => {
  const sourcePath = new URL('../src/ui/a4-document-pagination.js', import.meta.url);
  const server = createServer(async (request, response) => {
    if (request.url === '/') {
      response.writeHead(200, { 'content-type': 'text/html' });
      response.end('<!doctype html><html><head></head><body><div id="preview"></div></body></html>');
      return;
    }
    response.writeHead(200, { 'content-type': 'text/javascript' });
    response.end(await readFile(sourcePath));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 1200 } });
    await page.goto('http://127.0.0.1:' + server.address().port + '/');
    await page.evaluate(() => {
      const root = document.createElement('div');
      root.style.cssText = 'position:relative;width:210mm;height:2500px;overflow:visible';
      root.innerHTML = [
        '<aside style="position:absolute;left:0;top:0;width:35%">',
        '<div style="position:absolute;top:100px;height:650px">Earlier sidebar content</div>',
        '<h2 data-v2-section="skills" style="position:absolute;top:900px;height:30px;margin:0">SKILLS</h2>',
        '<div class="sidebar-list" style="position:absolute;top:940px;height:210px;width:100%">',
        '<div style="height:35px">Skill 1</div><div style="height:35px">Skill 2</div>',
        '<div style="height:35px">Skill 3</div><div style="height:35px">Skill 4</div>',
        '<div style="height:35px">Skill 5</div><div style="height:35px">Skill 6</div>',
        '</div></aside>',
        '<main style="position:absolute;left:35%;top:0;width:65%">',
        '<div style="position:absolute;top:100px;height:650px">Earlier main content</div>',
        '<section data-v2-custom-section-id="custom-right" style="position:absolute;top:850px;height:130px;width:100%">',
        '<h2>Custom section on right</h2><div>Custom field A</div><div>Custom field B</div>',
        '</section></main>'
      ].join('');
      window.__twoColumnSource = root;
    });
    const result = await page.evaluate(async () => {
      const { createA4DocumentPagination, mountA4DocumentPages } = await import('/a4-document-pagination.js');
      const pagination = createA4DocumentPagination(document, window.__twoColumnSource);
      const container = document.querySelector('#preview');
      mountA4DocumentPages(container, pagination, 1);
      const pages = [...container.querySelectorAll('[data-page-number]')];
      const firstPage = pages[0];
      const secondPage = pages[1];
      const firstViewport = firstPage.querySelector('.v2-a4-page-content-viewport');
      const secondViewport = secondPage.querySelector('.v2-a4-page-content-viewport');
      const pageRect = secondPage.getBoundingClientRect();
      const top = secondViewport.getBoundingClientRect().top - pageRect.top;
      const skills = secondPage.querySelector('[data-v2-section="skills"]');
      const custom = secondPage.querySelector('[data-v2-custom-section-id="custom-right"]');
      return {
        pageCount: pagination.pageCount,
        firstViewportHeight: firstViewport.getBoundingClientRect().height,
        secondViewportTop: top,
        skillsTop: skills.getBoundingClientRect().top - pageRect.top,
        customTop: custom.getBoundingClientRect().top - pageRect.top,
        skillText: secondPage.querySelector('.sidebar-list').textContent,
        customText: custom.textContent
      };
    });
    assert.ok(result.pageCount >= 2, JSON.stringify(result));
    assert.ok(result.firstViewportHeight < 900, JSON.stringify(result));
    assert.ok(result.skillsTop >= result.secondViewportTop + 40, JSON.stringify(result));
    assert.ok(Math.abs(result.customTop - result.secondViewportTop) < 2, JSON.stringify(result));
    assert.match(result.skillText, /Skill 6/);
    assert.match(result.customText, /Custom field B/);
  } finally {
    await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
});


test('nested native section content is kept together across wrapper boundaries and columns', async () => {
  const sourcePath = new URL('../src/ui/a4-document-pagination.js', import.meta.url);
  const server = createServer(async (request, response) => {
    if (request.url === '/') {
      response.writeHead(200, { 'content-type': 'text/html' });
      response.end('<!doctype html><html><head></head><body><div id="preview"></div></body></html>');
      return;
    }
    response.writeHead(200, { 'content-type': 'text/javascript' });
    response.end(await readFile(sourcePath));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 1200 } });
    await page.goto('http://127.0.0.1:' + server.address().port + '/');
    await page.evaluate(() => {
      const root = document.createElement('div');
      root.style.cssText = 'position:relative;width:210mm;height:2500px;overflow:visible';
      root.innerHTML = [
        '<aside style="position:absolute;left:0;top:0;width:35%">',
        '<div style="position:absolute;top:100px;height:700px">Sidebar lead-in</div>',
        '<div class="heading-wrap" style="position:absolute;top:900px;width:100%">',
        '<div><h2 data-v2-section="skills" style="height:30px;margin:0">SKILLS</h2></div></div>',
        '<div class="body-wrap" style="position:absolute;top:940px;width:100%;height:230px">',
        '<div style="height:38px">Skill 1</div><div style="height:38px">Skill 2</div>',
        '<div style="height:38px">Skill 3</div><div style="height:38px">Skill 4</div>',
        '<div style="height:38px">Skill 5</div><div style="height:38px">Skill 6</div>',
        '</div></aside>',
        '<main style="position:absolute;left:35%;top:0;width:65%">',
        '<div style="position:absolute;top:100px;height:700px">Main lead-in</div>',
        '<section data-v2-custom-section-id="custom-right" style="position:absolute;top:850px;height:150px;width:100%">',
        '<h2>Custom section on right</h2><div>Custom field A</div><div>Custom field B</div>',
        '</section></main>'
      ].join('');
      window.__nestedTwoColumnSource = root;
    });
    const result = await page.evaluate(async () => {
      const { createA4DocumentPagination, mountA4DocumentPages } = await import('/a4-document-pagination.js');
      const pagination = createA4DocumentPagination(document, window.__nestedTwoColumnSource);
      const container = document.querySelector('#preview');
      mountA4DocumentPages(container, pagination, 1);
      const pages = [...container.querySelectorAll('[data-page-number]')];
      const second = pages[1];
      const pageRect = second.getBoundingClientRect();
      const viewportRect = second.querySelector('.v2-a4-page-content-viewport').getBoundingClientRect();
      const heading = second.querySelector('[data-v2-section="skills"]');
      const skillsBody = second.querySelector('.body-wrap');
      const custom = second.querySelector('[data-v2-custom-section-id="custom-right"]');
      return {
        pageCount: pagination.pageCount,
        headingTop: heading.getBoundingClientRect().top - pageRect.top,
        viewportTop: viewportRect.top - pageRect.top,
        bodyTop: skillsBody.getBoundingClientRect().top - pageRect.top,
        bodyBottom: skillsBody.getBoundingClientRect().bottom - pageRect.top,
        viewportBottom: viewportRect.bottom - pageRect.top,
        customTop: custom.getBoundingClientRect().top - pageRect.top,
        customText: custom.textContent,
        skillText: skillsBody.textContent
      };
    });
    assert.ok(result.pageCount >= 2, JSON.stringify(result));
    assert.ok(result.headingTop >= result.viewportTop && result.headingTop < result.viewportTop + 100, JSON.stringify(result));
    assert.ok(result.bodyTop >= result.viewportTop, JSON.stringify(result));
    assert.ok(result.bodyBottom <= result.viewportBottom + 1, JSON.stringify(result));
    assert.ok(result.customTop >= result.viewportTop, JSON.stringify(result));
    assert.match(result.customText, /Custom field B/);
    assert.match(result.skillText, /Skill 6/);
  } finally {
    await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
});


test('production T06 template keeps the complete rendered Skills group together at an A4 page break', async () => {
  const paginationPath = new URL('../src/ui/a4-document-pagination.js', import.meta.url);
  const templatePath = new URL('../src/templates/assets/v2/t06-professional-cv-graphic-designer_modern.html', import.meta.url);
  const server = createServer(async (request, response) => {
    if (request.url === '/') {
      response.writeHead(200, { 'content-type': 'text/html' });
      response.end(await readFile(templatePath, 'utf8'));
      return;
    }
    response.writeHead(200, { 'content-type': 'text/javascript' });
    response.end(await readFile(paginationPath, 'utf8'));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 1500 } });
    await page.goto('http://127.0.0.1:' + server.address().port + '/');
    const result = await page.evaluate(async () => {
      const root = document.querySelector('[data-v2-template-root]');
      const heading = root.querySelector('[data-v2-section="skills"]');
      const repeat = root.querySelector('[data-v2-repeat="skills:values"]');
      if (!root || !heading || !repeat) throw new Error('T06 Skills source contract was not found.');

      // Reproduce the native renderer's repeated-item output, including its
      // semantic section binding. Keep the actual production T06 template CSS.
      const list = repeat.parentElement;
      const prototype = repeat.cloneNode(true);
      prototype.removeAttribute('data-v2-repeat');
      const fragment = document.createDocumentFragment();
      for (let index = 1; index <= 7; index += 1) {
        const item = prototype.cloneNode(true);
        item.setAttribute('data-v2-preview-section-type', 'skills');
        item.setAttribute('data-v2-skills-languages-item', 'skills');
        item.querySelector('[data-v2-item-value="skill"]').textContent = 'Production skill ' + index;
        fragment.appendChild(item);
      }
      repeat.replaceWith(fragment);

      // Push the real Skills group close to the A4 content boundary to force
      // the exact production failure mode shown in the user's screenshot.
      const spacer = document.createElement('div');
      spacer.setAttribute('data-v2-pagination-test-spacer', 'true');
      spacer.style.cssText = 'height:760px;min-height:760px;flex:0 0 760px';
      heading.parentNode.insertBefore(spacer, heading);

      const { createA4DocumentPagination } = await import('/a4-document-pagination.js');
      const pagination = createA4DocumentPagination(document, root);
      const pageResults = pagination.pages.map(pageNode => {
        const viewport = pageNode.querySelector('.v2-a4-page-content-viewport');
        const viewportRect = viewport.getBoundingClientRect();
        const sectionHeading = pageNode.querySelector('[data-v2-section="skills"]');
        const items = [...pageNode.querySelectorAll('[data-v2-skills-languages-item="skills"]')];
        const rects = [sectionHeading, ...items].map(element => {
          const rect = element.getBoundingClientRect();
          return { top: rect.top - viewportRect.top, bottom: rect.bottom - viewportRect.top };
        });
        const allInside = rects.length === 8 &&
          rects.every(rect => rect.top >= -1 && rect.bottom <= viewportRect.height + 1);
        return {
          allInside,
          headingTop: rects[0].top,
          itemCount: items.length,
          itemText: items.map(item => item.textContent.trim()),
          viewportHeight: viewportRect.height
        };
      });
      return { pageCount: pagination.pageCount, pageResults };
    });

    assert.ok(result.pageCount >= 2, JSON.stringify(result));
    assert.ok(result.pageResults.some(page => page.allInside && page.itemCount === 7), JSON.stringify(result));
    assert.ok(result.pageResults.every(page => page.itemText.length === 7), JSON.stringify(result));
  } finally {
    await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
});


test('native repeated sections paginate at entry boundaries instead of moving the whole section', async () => {
  const sourcePath = new URL('../src/ui/a4-document-pagination.js', import.meta.url);
  const server = createServer(async (request, response) => {
    if (request.url === '/') {
      response.writeHead(200, { 'content-type': 'text/html' });
      response.end('<!doctype html><html><head></head><body><div id="preview"></div></body></html>');
      return;
    }
    response.writeHead(200, { 'content-type': 'text/javascript' });
    response.end(await readFile(sourcePath));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 1200 } });
    await page.goto('http://127.0.0.1:' + server.address().port + '/');
    await page.evaluate(() => {
      const root = document.createElement('div');
      root.style.cssText = 'position:relative;width:210mm;height:2700px;overflow:visible';
      root.innerHTML = [
        '<div style="position:absolute;top:0;height:850px;width:100%">Earlier content</div>',
        '<h2 data-v2-section="experience" style="position:absolute;top:900px;height:30px;margin:0">EXPERIENCE</h2>',
        ...Array.from({ length: 8 }, (_, index) =>
          '<article data-v2-preview-entry-id="experience-' + (index + 1) + '" data-v2-preview-section-type="experience" style="position:absolute;top:' + (940 + index * 190) + 'px;height:140px;width:100%;box-sizing:border-box;border:1px solid #333">' +
          '<h3>Experience entry ' + (index + 1) + '</h3><p>Role and description for entry ' + (index + 1) + '</p></article>'
        )
      ].join('');
      window.__entryPaginationSource = root;
    });
    const result = await page.evaluate(async () => {
      const { createA4DocumentPagination } = await import('/a4-document-pagination.js');
      const pagination = createA4DocumentPagination(document, window.__entryPaginationSource);
      const host = document.querySelector('#preview');
      host.replaceChildren(...pagination.pages);
      const pageEvidence = pagination.pages.map((pageNode, index) => {
        // Pagination pages are initially hidden until selected by the preview
        // controller. Reveal each one for real Chromium geometry measurement.
        pageNode.hidden = false;
        const viewport = pageNode.querySelector('.v2-a4-page-content-viewport');
        const viewportRect = viewport.getBoundingClientRect();
        const entries = [...pageNode.querySelectorAll('[data-v2-preview-section-type="experience"]')].map(entry => {
          const rect = entry.getBoundingClientRect();
          return {
            id: entry.getAttribute('data-v2-preview-entry-id'),
            top: rect.top - viewportRect.top,
            bottom: rect.bottom - viewportRect.top,
            height: rect.height
          };
        });
        return { page: index + 1, viewportHeight: viewportRect.height, entries };
      });
      return { pageCount: pagination.pageCount, pageEvidence };
    });
    assert.ok(result.pageCount >= 3, JSON.stringify(result));
    const entryLocations = new Map();
    for (const pageEvidence of result.pageEvidence) {
      for (const entry of pageEvidence.entries) {
        if (entry.top >= -1 && entry.bottom <= pageEvidence.viewportHeight + 1) {
          entryLocations.set(entry.id, (entryLocations.get(entry.id) || 0) + 1);
        }
      }
    }
    assert.equal(entryLocations.size, 8, JSON.stringify(result));
    assert.ok([...entryLocations.values()].every(count => count === 1), JSON.stringify(result));
    assert.ok(result.pageEvidence.some(pageEvidence => pageEvidence.page === 2 && pageEvidence.entries.some(entry => entry.id === 'experience-5' && entry.top >= -1 && entry.bottom <= pageEvidence.viewportHeight + 1)), JSON.stringify(result));
  } finally {
    await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
});

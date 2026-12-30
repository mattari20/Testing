import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { extractNativeTemplateSemanticBlocks } from '../src/layout/native-template-semantic-adapter.js';

const rendererSource = await readFile(
  new URL('../src/render/native-v2-template-renderer.js', import.meta.url), 'utf8'
);

test('generated custom and personal-information sections are registered as semantic layout blocks', () => {
  assert.match(rendererSource, /setAttribute\('data-v2-layout-block-id','v2-custom-'\+sid\)/);
  assert.match(rendererSource, /setAttribute\('data-v2-layout-kind','custom-section'\)/);
  assert.match(rendererSource, /setAttribute\('data-v2-layout-block-id','v2-identity-personal-information'\)/);
  assert.match(rendererSource, /setAttribute\('data-v2-layout-kind','personal-information'\)/);
});

test('T06 semantic extraction includes generated custom and personal-information content', async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 1500 } });
    const html = await readFile(
      new URL('../src/templates/assets/v2/t06-professional-cv-graphic-designer_modern.html', import.meta.url),
      'utf8'
    );
    await page.setContent(html, { waitUntil: 'load' });
    const result = await page.evaluate(() => {
      const root = document.querySelector('[data-v2-template-root]');
      if (!root) throw new Error('T06 native template root missing');
      const main = root.querySelector('.cv-main, main, [data-v2-column="left"]');
      const sidebar = root.querySelector('.cv-sidebar, aside, [data-v2-column="right"]');
      if (!main || !sidebar) throw new Error('T06 two-column layout roots missing');

      const custom = document.createElement('section');
      custom.className = 'v2-custom-preview-section';
      custom.setAttribute('data-v2-layout-block', '');
      custom.setAttribute('data-v2-layout-block-id', 'v2-custom-test-section');
      custom.setAttribute('data-v2-layout-kind', 'custom-section');
      custom.setAttribute('data-v2-section', 'custom');
      custom.innerHTML = '<div class="v2-custom-preview-heading">Portfolio Highlights</div><div class="v2-custom-preview-field">A measurable custom section</div>';
      main.appendChild(custom);

      const personal = document.createElement('section');
      personal.className = 't06-personal-info';
      personal.setAttribute('data-v2-layout-block', '');
      personal.setAttribute('data-v2-layout-block-id', 'v2-identity-personal-information');
      personal.setAttribute('data-v2-layout-kind', 'personal-information');
      personal.setAttribute('data-v2-section', 'identity');
      personal.textContent = 'Personal Information';
      sidebar.appendChild(personal);

      const extraction = window.__extract(root);
      return {
        templateId: extraction.templateId,
        ids: extraction.columns.flatMap(column => column.blocks.map(block => block.id)),
        generated: extraction.columns.flatMap(column => column.blocks)
          .filter(block => block.id === 'v2-custom-test-section' || block.id === 'v2-identity-personal-information')
          .map(block => ({ id: block.id, width: block.geometry.width, height: block.height }))
      };
    });
    assert.equal(result.templateId, 't06-professional-cv-graphic-designer_modern');
    assert.ok(result.ids.includes('v2-custom-test-section'), 'custom section must enter the semantic model');
    assert.ok(result.ids.includes('v2-identity-personal-information'), 'personal-information group must enter the semantic model');
    assert.equal(result.generated.length, 2);
    assert.ok(result.generated.every(block => block.width > 0 && block.height > 0));
  } finally {
    await browser.close();
  }
});

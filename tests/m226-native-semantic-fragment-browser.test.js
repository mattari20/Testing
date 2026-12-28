import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
import { extractNativeTemplateSemanticBlocks } from '../src/layout/native-template-semantic-adapter.js';
import { composeNativeSemanticPageFragments } from '../src/layout/native-semantic-fragment-renderer.js';
for (const path of ['src/templates/assets/v2/t01-modern-minimalist-cv-design_modern.html','src/templates/assets/v2/t05-simple-cv-graphic-web-designer_modern.html']) {
 test('keeps native template shell and source IDs for '+path.split('/').pop(),async()=>{
  const browser=await chromium.launch({headless:true});
  try {
   const page=await browser.newPage({viewport:{width:1280,height:1500}});
   await page.setContent(await readFile(new URL('../'+path,import.meta.url),'utf8'),{waitUntil:'load'});
   await page.addScriptTag({content:(await readFile(new URL('../src/layout/native-template-semantic-adapter.js',import.meta.url),'utf8')).replace(/^export /gm,'')+'\nwindow.__extract=extractNativeTemplateSemanticBlocks;'});\n   await page.addScriptTag({content:(await readFile(new URL('../src/layout/native-semantic-fragment-renderer.js',import.meta.url),'utf8')).replace(/^export /gm,'')+'\nwindow.__compose=composeNativeSemanticPageFragments;'});\n   const result=await page.evaluate(()=>{
    const root=document.querySelector('[data-v2-template-root]');
    const extraction=window.__extract(root);
    const blocks=extraction.columns.flatMap(c=>c.blocks);
    const source=blocks.map(b=>({id:b.id,height:b.height,sourcePath:b.sourcePath}));
    const model={status:'ready',pageCount:1,pages:[{index:1,columns:extraction.columns.map(c=>({fragments:c.blocks.map(b=>({blockId:b.id,sourceStart:0,sourceEnd:b.height,source:b}))}))}]};
    const composed=window.__compose(model,root,document);
    return {status:composed.status,templateId:composed.pages[0]?.element.firstElementChild?.getAttribute('data-v2-template-id'),ids:composed.pages[0]?.sourceBlockIds,unique:new Set(composed.pages[0]?.sourceBlockIds).size};
   });
   assert.equal(result.status,'ready'); assert.ok(result.templateId); assert.ok(result.ids.length>0); assert.equal(result.unique,result.ids.length);
  } finally {await browser.close();}
 });
}

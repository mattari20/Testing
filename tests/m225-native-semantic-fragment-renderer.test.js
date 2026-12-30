import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
import { composeNativeSemanticPageFragments } from '../src/layout/native-semantic-fragment-renderer.js';

test('composes page-specific native clones and preserves native header', async () => {
 const browser=await chromium.launch({headless:true});
 try {
  const page=await browser.newPage();
  await page.setContent('<div id="root"><header>Native header</header><main><section data-v2-layout-block data-v2-layout-block-id="a">Alpha</section><section data-v2-layout-block data-v2-layout-block-id="b">Bravo</section></main></div>');
  const result=await page.evaluate((source)=>{
   const root=document.querySelector('#root');
   const blocks=[...root.querySelectorAll('[data-v2-layout-block]')];
   const sourceFor=node=>{
    const path=[];let n=node;
    while(n!==root){path.unshift([...n.parentNode.childNodes].indexOf(n));n=n.parentNode;}
    const rect=node.getBoundingClientRect(), rootRect=root.getBoundingClientRect();
    return {id:node.dataset.v2LayoutBlockId,height:100,
      geometry:{x:rect.left-rootRect.left,y:rect.top-rootRect.top,width:rect.width,height:100},
      sourcePath:path};
   };
   const sources=blocks.map(sourceFor);
   const model={status:'ready',pageCount:2,pages:[
    {index:1,geometry:{width:793.7,height:1122.5,margins:{top:48,right:48,bottom:48,left:48}},columns:[{fragments:[{blockId:'a',sourceStart:0,sourceEnd:100,height:100,source:sources[0]}]}]},
    {index:2,geometry:{width:793.7,height:1122.5,margins:{top:48,right:48,bottom:48,left:48}},columns:[{fragments:[{blockId:'b',sourceStart:0,sourceEnd:100,height:100,source:sources[1]}]}]}
   ]};
   const run=new Function(source+';return composeNativeSemanticPageFragments;')();
   const output=run(model,root,document);
   return {status:output.status,ids:output.pages.map(p=>[...p.element.querySelectorAll('[data-v2-layout-block]')].map(n=>n.dataset.v2LayoutBlockId)),headers:output.pages.map(p=>p.element.querySelector('header')?.textContent.trim())};
  },(await readFile(new URL('../src/layout/native-semantic-fragment-renderer.js',import.meta.url),'utf8')).replace(/^export /gm,''));
  assert.equal(result.status,'ready'); assert.deepEqual(result.ids,[['a'],['b']]); assert.deepEqual(result.headers,['Native header','Native header']);
 } finally {await browser.close();}
});
test('fails closed when a partial fragment source node cannot be resolved',()=>{
 const model={status:'ready',pageCount:1,pages:[{index:1,geometry:{width:793.7,height:1122.5,margins:{top:48,right:48,bottom:48,left:48}},columns:[{fragments:[{blockId:'x',sourceStart:0,sourceEnd:40,height:40,source:{id:'x',height:100,geometry:{x:0,y:0,width:100,height:100},sourcePath:[0]}}]}]}]};
 const root={cloneNode(){return this;}}; const doc={createElement(){return {};}};
 const result=composeNativeSemanticPageFragments(model,root,doc);
 assert.equal(result.status,'fallback-required'); assert.equal(result.diagnostics[0].code,'NATIVE_SOURCE_NODE_OR_GEOMETRY_NOT_FOUND');
});

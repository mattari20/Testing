import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { listNativeV2Templates } from '../../src/templates/v2-native-template-catalog.js';

const root=path.resolve(process.cwd());
const evidenceDir=path.join(root,'tests/m208-m217');
await mkdir(evidenceDir,{recursive:true});
const server=createServer(async(req,res)=>{
 try{
  const clean=decodeURIComponent((req.url||'/').split('?')[0]);
  const file=clean==='/'?'/tests/browser/editor-runtime-flow.html':clean;
  const body=await readFile(path.join(root,file));
  const ext=path.extname(file);
  res.writeHead(200,{'Content-Type':ext==='.js'?'text/javascript':'text/html'});
  res.end(body);
 }catch(error){res.writeHead(404);res.end(String(error));}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const address=server.address();
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({viewport:{width:1200,height:1000}});
 await page.goto('http://127.0.0.1:'+address.port+'/tests/browser/editor-runtime-flow.html');
 await page.waitForFunction(()=>window.editorRuntimeTestReady===true);

 const nativeTemplatePaginationEvidence=[];
 for(const item of listNativeV2Templates()){
  const result=await page.evaluate(async(templateId)=>{
   await window.runTemplatePreview(templateId);
   const root=document.querySelector('#preview [data-v2-template-root]');
   if(!root)return {rendered:false};
   const marker=document.createElement('section');
   marker.dataset.v2PaginationTestContinuation='true';
   marker.style.cssText='display:block;position:relative;height:1500px;min-height:1500px;overflow:visible;padding:8px;';
   marker.textContent='A4 continuation content '+templateId;
   root.appendChild(marker);
   const {createA4DocumentPagination,selectA4DocumentPage}=await import('/src/ui/a4-document-pagination.js');
   const pagination=createA4DocumentPagination(document,root);
   const host=document.createElement('div');
   document.body.appendChild(host);
   const pages=pagination.pages;
   host.replaceChildren(...pages);
   const selection=selectA4DocumentPage(host,2);
   const secondPage=pages[1];
   const continuation=secondPage?.querySelector('[data-v2-pagination-test-continuation]');
   const markerRect=continuation?.getBoundingClientRect();
   const pageRect=secondPage?.getBoundingClientRect();
   const visible=Boolean(markerRect&&pageRect&&markerRect.bottom>pageRect.top&&markerRect.top<pageRect.bottom);
   host.remove();
   return {rendered:true,pageCount:pagination.pageCount,selectedPage:selection.currentPage,visiblePages:pages.filter(page=>!page.hidden).length,continuationVisible:visible,measuredHeight:pagination.measuredHeight};
  },item.id);
  assert.equal(result.rendered,true,item.id);
  assert.ok(result.pageCount>=2,item.id+' should paginate long content');
  assert.equal(result.selectedPage,2,item.id+' should select page two');
  assert.equal(result.visiblePages,result.pageCount,item.id+' should keep all A4 pages visible in continuous preview');
  assert.equal(result.continuationVisible,true,item.id+' should show continuation content on page two');
  nativeTemplatePaginationEvidence.push({id:item.id,...result});
 }

 const columnPlacementEvidence=await page.evaluate(async()=>{
  const {resolveNativeTemplateColumns}=await import('/src/render/native-v2-template-renderer.js');
  const root=document.createElement('div');
  root.style.cssText='display:grid;grid-template-columns:64mm 1fr;width:210mm;position:absolute;left:-10000px;top:0';
  root.innerHTML='<aside class="simple-side"></aside><main class="simple-main"></main>';
  document.body.appendChild(root);
  const columns=resolveNativeTemplateColumns(root);
  const result={leftTag:columns.left.tagName,rightTag:columns.right.tagName,leftX:columns.left.getBoundingClientRect().left,rightX:columns.right.getBoundingClientRect().left};
  root.remove();
  return result;
 });
 assert.equal(columnPlacementEvidence.leftTag,'ASIDE','visual left column must be resolved from geometry');
 assert.equal(columnPlacementEvidence.rightTag,'MAIN','visual right column must be resolved from geometry');
 assert.ok(columnPlacementEvidence.leftX<columnPlacementEvidence.rightX);

 const template=await page.evaluate(()=>window.runTemplatePreview('t01-modern-minimalist-cv-design_modern'));
 const templateEvidence=await page.evaluate(()=>{
  const root=document.querySelector('#preview [data-v2-template-root],#preview [data-v2-template-id]');
  if(!root) return {rendered:false};
  const rect=root.getBoundingClientRect();
  return {rendered:true,width:rect.width,height:rect.height,scrollHeight:root.scrollHeight,textLength:root.innerText.length};
 });
 assert.equal(templateEvidence.rendered,true);
 assert.ok(templateEvidence.width>0);
 assert.ok(templateEvidence.height>0);
 await page.screenshot({path:path.join(evidenceDir,'template-before-fragmentation.png'),fullPage:true});

 await page.evaluate(()=>window.runFragmentationDemo());
 const browserEvidence=await page.evaluate(()=>{
  const pages=[...document.querySelectorAll('#preview [data-v2-preview-page]')];
  const fragments=[...document.querySelectorAll('#preview [data-v2-fragment-of]')];
  const perBlock=new Map();
  for(const fragment of fragments){
   const blockId=fragment.dataset.v2FragmentOf;
   const part=Number(fragment.dataset.v2FragmentPart||1);
   const page=Number(fragment.closest('[data-v2-preview-page]')?.dataset.v2PageNumber||0);
   if(!perBlock.has(blockId)) perBlock.set(blockId,[]);
   perBlock.get(blockId).push({part,page});
  }
  const ordering=[...perBlock.entries()].map(([blockId,parts])=>({
   blockId,
   parts,
   ordered:parts.every((item,index)=>index===0 || item.part===parts[index-1].part+1)
  }));
  const pageGeometry=pages.map((page,index)=>{
   const wasHidden=page.hidden;
   page.hidden=false;
   const rect=page.getBoundingClientRect();
   const evidence={page:index+1,width:rect.width,height:rect.height,scrollHeight:page.scrollHeight,fragmentCount:page.querySelectorAll('[data-v2-fragment-of]').length,visible:!wasHidden};
   page.hidden=wasHidden;
   return evidence;
  });
  return {
   pageCount:pages.length,
   fragmentCount:fragments.length,
   pages:pageGeometry,
   ordering,
   visiblePages:pages.filter(page=>!page.hidden).length
  };
 });
 assert.ok(browserEvidence.pageCount>=2);
 assert.ok(browserEvidence.fragmentCount>0);
 assert.ok(browserEvidence.pages.every(item=>Math.abs(item.width-794)<=2), JSON.stringify(browserEvidence.pages));
 assert.ok(browserEvidence.pages.every(item=>item.height<=1125));
 assert.ok(browserEvidence.pages.every(item=>item.scrollHeight<=item.height+2));
 assert.ok(browserEvidence.ordering.length>0);
 assert.ok(browserEvidence.ordering.every(item=>item.ordered));

 const navigationEvidence=[];
 for(let pageNumber=1;pageNumber<=browserEvidence.pageCount;pageNumber++){
  const state=await page.evaluate((n)=>window.setFragmentPage(n),pageNumber);
  const visible=await page.evaluate(()=>[...document.querySelectorAll('#preview [data-v2-preview-page]')].map((el,index)=>({page:index+1,hidden:el.hidden})));
  assert.equal(state.currentPage,pageNumber);
  assert.equal(visible.filter(item=>!item.hidden).length,1);
  assert.equal(visible.find(item=>!item.hidden)?.page,pageNumber);
  navigationEvidence.push({requestedPage:pageNumber,state,visible});
 }
 const finalNavigation=await page.evaluate(()=>window.setFragmentPage(1));
 assert.equal(finalNavigation.currentPage,1);

 await page.screenshot({path:path.join(evidenceDir,'fragmentation-after.png'),fullPage:true});

 const evidence={
  schemaVersion:'1.0.0',
  test:'M208-M217 integrated browser fragmentation',
  template:{id:'t01-modern-minimalist-cv-design_modern',...templateEvidence},
  nativeTemplatePagination:nativeTemplatePaginationEvidence,
  columnPlacement:columnPlacementEvidence,
  fragmentation:browserEvidence,
  navigation:navigationEvidence,
  complete:Boolean(
   templateEvidence.rendered &&
   columnPlacementEvidence.leftTag==='ASIDE' &&
   columnPlacementEvidence.rightTag==='MAIN' &&
   browserEvidence.pageCount>1 &&
   browserEvidence.fragmentCount>0 &&
   browserEvidence.pages.every(item=>Math.abs(item.width-794)<=2 && item.height<=1125 && item.scrollHeight<=item.height+2) &&
   browserEvidence.ordering.every(item=>item.ordered) &&
   navigationEvidence.length===browserEvidence.pageCount
  )
 };
 await writeFile(path.join(evidenceDir,'browser-fragmentation-evidence.json'),JSON.stringify(evidence,null,2));
 assert.equal(evidence.complete,true);
}finally{
 await browser.close();
 server.close();
}

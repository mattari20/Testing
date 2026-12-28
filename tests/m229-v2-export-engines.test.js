import test from 'node:test';
import assert from 'node:assert/strict';
import { generateV2MobilePdf } from '../../src/export/v2-mobile-pdf-engine.js';
import { printV2Desktop } from '../../src/export/v2-desktop-print-engine.js';

function view(consumer='pdf', count=2) {
  const pages = Array.from({length:count},(_,index)=>({index,element:{cloneNode(){return {setAttribute(){},querySelectorAll(){return []},style:{},outerHTML:'<section></section>',remove(){}};}}}));
  return {consumer,pageCount:count,model:{pageCount:count,pages:pages.map(({index})=>({index})),candidateName:'Test Candidate'},pages};
}

test('mobile PDF rejects an incomplete semantic page sequence before touching dependencies',async()=>{
  await assert.rejects(()=>generateV2MobilePdf({...view(),pages:[view().pages[0]]}),/incomplete/);
});
test('mobile PDF keeps its own dependency boundary',async()=>{
  await assert.rejects(()=>generateV2MobilePdf(view(),{document:{body:{}}}),/dependencies are unavailable/);
});
test('desktop print rejects wrong consumer and incomplete page order',async()=>{
  await assert.rejects(()=>printV2Desktop(view('pdf')),/incomplete/);
  const invalid=view('print'); invalid.pages[1].index=4;
  await assert.rejects(()=>printV2Desktop(invalid),/page order is invalid/);
});

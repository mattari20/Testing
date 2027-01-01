import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { generateV2MobilePdf } from '../src/export/v2-mobile-pdf-engine.js';
import { printV2Desktop } from '../src/export/v2-desktop-print-engine.js';

function view(consumer='pdf', count=2) {
  const pages = Array.from({length:count},(_,index)=>({index:index+1,element:{cloneNode(){return {setAttribute(){},querySelectorAll(){return []},style:{},outerHTML:'<section></section>',remove(){}};}}}));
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


test('builder routes mobile PDF and desktop print directly to their dedicated V2 engines', async () => {
  const builder = await readFile(new URL('../builder.html', import.meta.url), 'utf8');
  assert.match(builder, /import\s*\{\s*generateV2MobilePdf\s*\}\s*from\s*['"]\.\/src\/export\/v2-mobile-pdf-engine\.js(?:\?[^'"]*)?['"]/);
  assert.match(builder, /import\s*\{\s*printV2Desktop\s*\}\s*from\s*['"]\.\/src\/export\/v2-desktop-print-engine\.js(?:\?[^'"]*)?['"]/);
  assert.match(builder, /await\s+generateV2MobilePdf\(view,\s*\{\s*signal:\s*runtime\.signal\s*\}\)/);
  assert.match(builder, /await\s+printV2Desktop\(view,\s*\{\s*signal:\s*runtime\.signal\s*\}\)/);
  assert.doesNotMatch(builder, /from\s*['"][^'"]*pdf-print-adapter\.js['"]/);
});

test('dedicated V2 engines remain independent of the older generic PDF/print adapter', async () => {
  const mobile = await readFile(new URL('../src/export/v2-mobile-pdf-engine.js', import.meta.url), 'utf8');
  const desktop = await readFile(new URL('../src/export/v2-desktop-print-engine.js', import.meta.url), 'utf8');
  assert.match(mobile, /html2canvas/);
  assert.match(mobile, /jsPDF/);
  assert.match(mobile, /pdf\.save\(filename\)/);
  assert.match(desktop, /createElement\(['"]iframe['"]\)/);
  assert.match(desktop, /printWindow\.print\(\)/);
  assert.doesNotMatch(mobile + desktop, /pdf-print-adapter\.js|pdf-print-runtime\.js/);
});

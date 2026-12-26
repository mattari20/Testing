export const CV_EDITOR_PREVIEW_NAVIGATION_VERSION='2.0.0';
export function createCVEditorPreviewNavigation(options={}) {
 const document=options.document,preview=options.previewContainer;
 if(!document||!preview)throw new Error('Preview navigation requires document and preview container.');
 let page=1,destroyed=false;
 function pages(){return [...(preview.querySelectorAll?.('[data-page-number]')||[])];}
 function show(n){
  const list=pages();
  page=list.length?Math.min(Math.max(Number(n)||1,1),list.length):0;
  list.forEach((p,index)=>{
   const active=index+1===page;
   p.hidden=false;
   p.setAttribute('data-page-active',String(active));
  });
  const target=list[page-1];
  if(target){
   const top=target.getBoundingClientRect().top+(document.defaultView?.scrollY||0)-24;
   document.defaultView?.scrollTo?.({top:Math.max(0,top),behavior:'smooth'});
  }
  return page;
 }
 const prev=document.createElement('button');prev.textContent='Previous page';prev.setAttribute('data-preview-action','previous');prev.addEventListener('click',()=>!destroyed&&show(page-1));
 const next=document.createElement('button');next.textContent='Next page';next.setAttribute('data-preview-action','next');next.addEventListener('click',()=>!destroyed&&show(page+1));
 const controls=document.createElement('nav');controls.setAttribute('data-preview-navigation','');controls.appendChild(prev);controls.appendChild(next);
 return Object.freeze({version:CV_EDITOR_PREVIEW_NAVIGATION_VERSION,controls,show,getCurrentPage:()=>page,destroy(){destroyed=true;}});
}

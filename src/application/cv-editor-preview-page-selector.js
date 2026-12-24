export const CV_EDITOR_PREVIEW_PAGE_SELECTOR_VERSION='2.0.0';
export function createCVEditorPreviewPageSelector(options={}){
 const container=options.container;
 if(!container)throw new Error('Page selector requires container.');
 let page=1;
 function select(n){
  const pages=[...(container.querySelectorAll?.('[data-page-number]')||[])];
  page=pages.length?Math.min(Math.max(Number(n)||1,1),pages.length):0;
  pages.forEach((element,index)=>{
   const active=index+1===page;
   element.hidden=!active;
   element.setAttribute('data-page-active',String(active));
  });
  return page;
 }
 return Object.freeze({version:CV_EDITOR_PREVIEW_PAGE_SELECTOR_VERSION,select,get:()=>page,destroy(){}});
}

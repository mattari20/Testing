import { createEditorCommand } from '../application/editor-command-contract.js';
import { getSkillsLanguagesPresentationContract, getAllowedProficiencyForListStyle } from '../templates/skills-languages-presentation-contract.js';

export const EDITOR_DOM_VERSION = '1.32.0';

function parseJson(value, fallback={}) {
  if (!value) return fallback;
  const raw = String(value);
  // Current renderer emits URI-encoded JSON so quotes and backslashes cannot
  // be transformed by HTML parsing or attribute escaping.
  try {
    const decoded = decodeURIComponent(raw);
    if (decoded !== raw) return JSON.parse(decoded);
  } catch {}
  try { return JSON.parse(raw); }
  catch {
    // Backward compatibility for previously rendered double-escaped attributes.
    try {
      const normalized = raw.replace(/\\\\+"/g, '"');
      return JSON.parse(normalized);
    } catch { return fallback; }
  }
}
function formatMonthValue(value){
  const raw=String(value||'').trim();
  if(!/^\d{4}-\d{2}$/.test(raw))return raw;
  const [year,month]=raw.split('-').map(Number);
  if(!year||month<1||month>12)return raw;
  return new Intl.DateTimeFormat('en-US',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(Date.UTC(year,month-1,1)));
}
function formatLongDate(value){
  const raw=String(value||'').trim();
  if(!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  const [year,month,day]=raw.split('-').map(Number);
  if(!year||!month||!day)return raw;
  const date=new Date(Date.UTC(year,month-1,day));
  const mod100=day%100;
  const suffix=mod100>=11&&mod100<=13?'th':({1:'st',2:'nd',3:'rd'}[day%10]||'th');
  return day+suffix+' '+new Intl.DateTimeFormat('en-US',{month:'long',timeZone:'UTC'}).format(date)+', '+year;
}
function parseUserMonth(value){
  const raw=String(value||'').trim();
  if(/^\d{4}-\d{2}$/.test(raw))return raw;
  const cleaned=raw.replace(/,/g,' ').replace(/\s+/g,' ').trim();
  const match=cleaned.match(/^([A-Za-z]+)\s+(\d{4})$/)||cleaned.match(/^(\d{4})\s+([A-Za-z]+)$/);
  if(!match)return '';
  const monthName=Number.isNaN(Number(match[1]))?match[1]:match[2];
  const year=Number.isNaN(Number(match[1]))?Number(match[2]):Number(match[1]);
  const months=['january','february','march','april','may','june','july','august','september','october','november','december'];
  const month=months.indexOf(String(monthName).toLowerCase())+1;
  if(!month||year<1900||year>2100)return '';
  return String(year)+'-'+String(month).padStart(2,'0');
}
function parseUserDate(value){
  const raw=String(value||'').trim();
  if(!raw)return '';
  if(/^\d{4}-\d{2}-\d{2}$/.test(raw))return raw;
  const cleaned=raw.replace(/(\d{1,2})(st|nd|rd|th)\b/ig,'$1').replace(/,/g,' ').replace(/\s+/g,' ').trim();
  const match=cleaned.match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/)||cleaned.match(/^([A-Za-z]+)\s+(\d{1,2})\s+(\d{4})$/);
  if(!match)return '';
  const first=match[1],second=match[2],year=Number(match[3]);
  const day=Number.isNaN(Number(first))?Number(second):Number(first);
  const monthName=Number.isNaN(Number(first))?first:second;
  const monthNames=['january','february','march','april','may','june','july','august','september','october','november','december'];
  const month=monthNames.indexOf(String(monthName).toLowerCase())+1;
  if(!month||!day||day<1||day>31||year<1900||year>2100)return '';
  const date=new Date(Date.UTC(year,month-1,day));
  if(date.getUTCFullYear()!==year||date.getUTCMonth()!==month-1||date.getUTCDate()!==day)return '';
  return String(year).padStart(4,'0')+'-'+String(month).padStart(2,'0')+'-'+String(day).padStart(2,'0');
}



function createPhotoCropper(root, surface, asset) {
  const documentRef=root.ownerDocument;
  const source=String(asset?.url||asset?.src||'');
  if(!source)return null;
  const modal=documentRef.createElement('div');
  modal.className='editor-crop-modal';
  modal.innerHTML='<div class="editor-crop-dialog" role="dialog" aria-modal="true" aria-label="Adjust profile photo">'+
    '<div class="editor-crop-head"><div><span class="editor-eyebrow">PHOTO</span><h3>Adjust Photo Crop</h3><p>Position, zoom and rotate your photo. The template shape is preserved.</p></div><button type="button" class="editor-crop-close" data-crop-cancel aria-label="Close">×</button></div>'+
    '<div class="editor-crop-preview" data-crop-preview><canvas data-crop-canvas></canvas></div>'+
    '<div class="editor-crop-controls">'+
      '<div class="editor-crop-control-group"><span>Rotate</span><div class="editor-crop-rotate-actions"><button type="button" data-crop-rotate-left>↶ Left</button><button type="button" data-crop-rotate-right>↷ Right</button><button type="button" data-crop-rotate-reset>Reset</button></div></div>'+
      '<label><span>Zoom</span><input type="range" min="1" max="3" step="0.01" value="1" data-crop-zoom></label>'+
      '<label><span>Horizontal</span><input type="range" min="-1" max="1" step="0.01" value="0" data-crop-x></label>'+
      '<label><span>Vertical</span><input type="range" min="-1" max="1" step="0.01" value="0" data-crop-y></label>'+
    '</div>'+
    '<div class="editor-crop-actions"><button type="button" class="editor-crop-secondary" data-crop-cancel>Cancel</button><button type="button" class="editor-crop-primary" data-crop-apply>Apply Crop</button></div>'+
    '</div>';
  documentRef.body.appendChild(modal);
  const previousOverflow=documentRef.body.style.overflow;
  documentRef.body.style.overflow='hidden';
  const canvas=modal.querySelector('[data-crop-canvas]');
  const zoom=modal.querySelector('[data-crop-zoom]');
  const xInput=modal.querySelector('[data-crop-x]');
  const yInput=modal.querySelector('[data-crop-y]');
  const img=new Image();
  let loaded=false, rotation=0;
  const shape=String(root.closest('[data-v2-editor-root]')?.getAttribute('data-v2-photo-shape')||'circle');
  const ratio=shape==='portrait'?0.78:shape==='landscape'?1.35:1;
  const outputW=720, outputH=Math.round(outputW/ratio);
  canvas.width=outputW; canvas.height=outputH; canvas.setAttribute('data-crop-shape',shape);
  const draw=()=>{
    if(!loaded)return;
    const ctx=canvas.getContext('2d'); ctx.clearRect(0,0,outputW,outputH);
    const scale=Math.max(outputW/img.naturalWidth,outputH/img.naturalHeight)*Number(zoom.value);
    const w=img.naturalWidth*scale,h=img.naturalHeight*scale;
    const maxX=Math.max(0,(w-outputW)/2),maxY=Math.max(0,(h-outputH)/2);
    const dx=(outputW-w)/2+Number(xInput.value)*maxX,dy=(outputH-h)/2+Number(yInput.value)*maxY;
    ctx.save();ctx.translate(outputW/2,outputH/2);ctx.rotate(rotation*Math.PI/180);ctx.drawImage(img,dx-outputW/2,dy-outputH/2,w,h);ctx.restore();
  };
  img.onload=()=>{loaded=true;draw();}; img.src=source;
  [zoom,xInput,yInput].forEach(input=>input.addEventListener('input',draw));
  modal.querySelector('[data-crop-rotate-left]').addEventListener('click',()=>{rotation=(rotation+270)%360;draw();});
  modal.querySelector('[data-crop-rotate-right]').addEventListener('click',()=>{rotation=(rotation+90)%360;draw();});
  modal.querySelector('[data-crop-rotate-reset]').addEventListener('click',()=>{rotation=0;draw();});
  const close=()=>{modal.remove();documentRef.body.style.overflow=previousOverflow;};
  modal.querySelectorAll('[data-crop-cancel]').forEach(button=>button.addEventListener('click',close));
  modal.querySelector('[data-crop-apply]').addEventListener('click',()=>{
    if(!loaded)return;
    canvas.toBlob(blob=>{
      if(!blob)return;
      const reader=new FileReader();
      reader.onload=()=>{
        surface.dispatch(createEditorCommand({type:'upload-asset',target:{assetId:'profile-photo'},payload:{id:'profile-photo',key:'profile-photo',type:'image/png',url:String(reader.result||''),name:asset.name||'profile-photo-cropped.png',size:blob.size,metadata:{crop:{shape,zoom:Number(zoom.value),x:Number(xInput.value),y:Number(yInput.value),rotation}}}}));
        close();
      };
      reader.readAsDataURL(blob);
    },'image/png',0.92);
  });
  return Object.freeze({destroy:close});
}

export function bindEditorFields(root, surface, options = {}) {
  if (!root || !surface) throw new Error('Editor root and surface are required.');
  const listeners = [];
  root.querySelectorAll(options.selector || '[data-v2-editor-field]').forEach(input => {
    const handler = () => {
      const [sectionId, fieldId] = String(input.dataset.v2EditorField || '').split(':');
      if (!sectionId || !fieldId) return;
      surface.dispatch(createEditorCommand({type:'set-field',target:{sectionId,fieldId},payload:{value:input.value}}));
    };
    input.addEventListener('input', handler);
    listeners.push(() => input.removeEventListener('input', handler));
  });
  root.querySelectorAll('[data-v2-editor-identity-date-display]').forEach(input => {
    const handler = () => {
      const key=String(input.dataset.v2EditorIdentityDateDisplay||'dateOfBirth');
      const parsed=parseUserDate(input.value);
      if(!parsed){
        const stateValue=String(surface.getState()?.session?.application?.masterProfile?.careerData?.identity?.[key]||'');
        input.value=formatLongDate(stateValue);
        return;
      }
      surface.dispatch(createEditorCommand({type:'set-identity',target:{key},payload:{value:parsed}}));
      input.value=formatLongDate(parsed);
    };
    input.addEventListener('change', handler);
    listeners.push(() => input.removeEventListener('change', handler));
  });
  root.querySelectorAll('[data-v2-editor-open-date]').forEach(button => {
    const handler = event => {
      event?.preventDefault?.();
      const picker=button.closest('.editor-identity-date-wrap')?.querySelector('.editor-identity-date-picker');
      if(!picker)return;
      if(typeof picker.showPicker==='function'){ try { picker.showPicker(); return; } catch {} }
      picker.click();
    };
    button.addEventListener('click', handler);
    listeners.push(() => button.removeEventListener('click', handler));
  });
  root.querySelectorAll('[data-v2-editor-identity-field]').forEach(input => {
    const handler = () => {
      const key=String(input.dataset.v2EditorIdentityField||'');
      const value=input.value;
      surface.dispatch(createEditorCommand({type:'set-identity',target:{key},payload:{value}}));
      if(key==='dateOfBirth'){
        const display=input.closest('.editor-identity-date-wrap')?.querySelector('.editor-identity-date-display');
        if(display) display.value=formatLongDate(value);
      }
    };
    const eventType=input.type==='date'?'change':'input';
    input.addEventListener(eventType, handler);
    listeners.push(() => input.removeEventListener(eventType, handler));
  });
  root.querySelectorAll('[data-v2-open-month-picker]').forEach(button => {
    const handler = event => {
      event.preventDefault();
      event.stopPropagation();
      const picker = button.closest('.editor-month-input-wrap')?.querySelector('[data-v2-month-picker]');
      if(!picker) return;
      try {
        if(typeof picker.showPicker === 'function'){
          picker.showPicker();
        }else{
          picker.focus();
          picker.click();
        }
      }catch(error){
        try{
          picker.focus();
          picker.click();
        }catch(_error){}
      }
    };
    button.addEventListener('click', handler);
    listeners.push(() => button.removeEventListener('click', handler));
  });
  root.querySelectorAll('[data-v2-month-picker]').forEach(picker => {
    const handler = () => {
      const targetInput=picker.closest('.editor-month-input-wrap')?.querySelector('[data-v2-editor-entry-field]');
      const target=targetInput?parseJson(targetInput.dataset.v2EntryTarget):null;
      const key=String(targetInput?.dataset.v2EntryKey||picker.dataset.v2MonthPicker||'');
      const value=parseUserMonth(picker.value);
      if(!target?.sectionId||!target?.entryId||!key||!value)return;
      surface.dispatch(createEditorCommand({type:'update-entry',target,payload:{values:{[key]:value}}}));
      if(targetInput) targetInput.value=formatMonthValue(value);
    };
    picker.addEventListener('change', handler);
    listeners.push(() => picker.removeEventListener('change', handler));
  });
  root.querySelectorAll('[data-v2-editor-entry-field]').forEach(input => {
    const handler = () => {
      const target = parseJson(input.dataset.v2EntryTarget);
      const key = String(input.dataset.v2EntryKey || '');
      if (!target.sectionId || !target.entryId || !key) return;
      const value = input.dataset.v2EntryDate === 'month' ? parseUserMonth(input.value) : input.value;
      if(input.dataset.v2EntryDate === 'month' && !value){
        const state=surface.getState();
        const current=String(state?.session?.application?.masterProfile?.careerData?.sections?.find(s=>String(s?.id)===String(target.sectionId))?.entries?.find(e=>String(e?.id)===String(target.entryId))?.values?.[key]||'');
        input.value=current?formatMonthValue(current):'';
        return;
      }
      surface.dispatch(createEditorCommand({type:'update-entry',target,payload:{values:{[key]:value}}}));
    };
    const eventType = ['startDate','endDate','dates'].includes(String(input.dataset.v2EntryKey||'')) ? 'change' : 'input';
    input.addEventListener(eventType, handler);
    listeners.push(() => input.removeEventListener(eventType, handler));
  });
  root.querySelectorAll('[data-v2-editor-photo-input]').forEach(input => {
    const handler = () => {
      const file = input.files?.[0];
      if (!file) return;
      if (!String(file.type || '').startsWith('image/')) { input.value=''; return; }
      if (file.size > 2 * 1024 * 1024) { input.value=''; return; }
      const reader = new FileReader();
      reader.onload = () => {
        surface.dispatch(createEditorCommand({
          type:'upload-asset',
          target:{assetId:'profile-photo'},
          payload:{id:'profile-photo',key:'profile-photo',type:file.type,url:String(reader.result || ''),name:file.name,size:file.size}
        }));
      };
      reader.readAsDataURL(file);
    };
    input.addEventListener('change', handler);
    listeners.push(() => input.removeEventListener('change', handler));
  });
  root.querySelectorAll('[data-v2-editor-photo-crop]').forEach(button => {
    const handler = event => {
      event?.preventDefault?.();
      event?.stopPropagation?.();
      const state = surface.getState();
      const assets = state?.session?.application?.masterProfile?.careerData?.assets || [];
      const key=String(button.dataset.v2EditorPhotoCrop||'profile-photo');
      const asset = assets.find(item => String(item?.key || item?.id || '') === key);
      const previewSrc=button.closest('.editor-photo-card')?.querySelector('.editor-photo-preview')?.getAttribute('src')||'';
      const resolvedAsset=asset||{key,id:key,url:previewSrc,name:'profile-photo.png'};
      if(!String(resolvedAsset?.url||resolvedAsset?.src||'')) return;
      createPhotoCropper(root, surface, resolvedAsset);
    };
    button.addEventListener('click', handler);
    listeners.push(() => button.removeEventListener('click', handler));
  });
  root.querySelectorAll('[data-v2-editor-photo-remove]').forEach(button => {
    const handler = () => surface.dispatch(createEditorCommand({
      type:'remove-asset',
      target:{assetId:button.getAttribute('data-v2-editor-photo-remove')}
    }));
    button.addEventListener('click', handler);
    listeners.push(() => button.removeEventListener('click', handler));
  });
  root.querySelectorAll('[data-v2-editor-entry-sort]').forEach(input => {
    const handler = () => surface.dispatch(createEditorCommand({
      type:'set-entry-sort',
      target:{sectionType:input.dataset.v2EditorEntrySort},
      payload:{sectionType:input.dataset.v2EditorEntrySort,direction:input.value}
    }));
    input.addEventListener('change', handler);
    listeners.push(() => input.removeEventListener('change', handler));
  });
  root.querySelectorAll('[data-v2-editor-identity-add]').forEach(input => {
    const handler = () => {
      const key=String(input.value||'').trim();
      if(!key)return;
      if(key==='custom'){
        const view=root.ownerDocument?.defaultView;
        const label=view?.prompt?.('Field name (for example: CNIC Number)')||'';
        const normalized=String(label).trim().toLowerCase().replace(/[^a-z0-9]+(.)/g,(_,ch)=>String(ch).toUpperCase()).replace(/[^a-zA-Z0-9]/g,'');
        if(!normalized)return;
        surface.dispatch(createEditorCommand({type:'add-identity-field',payload:{key:normalized}}));
      }else{
        surface.dispatch(createEditorCommand({type:'add-identity-field',payload:{key}}));
      }
      input.value='';
    };
    input.addEventListener('change', handler);
    listeners.push(() => input.removeEventListener('change', handler));
  });
  root.querySelectorAll('[data-v2-summary-suggest]').forEach(button => {
    const handler = () => {
      const state=surface.getState();
      const profile=state?.session?.application?.masterProfile;
      const identity=profile?.careerData?.identity||{};
      const sections=profile?.careerData?.sections||[];
      const skillsSection=sections.find(s=>String(s.type)==='skills');
      const skillEntries=(skillsSection?.entries||[]).filter(entry=>entry?.visibility!==false);
      const skillText=skillEntries.map(entry=>String(entry?.values?.skill||'').trim()).filter(Boolean).slice(0,6);
      const title=String(identity.jobTitle||'Professional').trim();
      const lower=title.toLowerCase();
      const skillPhrase=skillText.length?' Key strengths include '+skillText.join(', ')+'.':'';
      let focus='delivering practical results, maintaining high standards, and contributing effectively to team goals';
      if(/civil|structural|construction|site|architect|quantity survey|surveying|geotechnical/.test(lower)) focus='delivering safe, practical and cost-effective project outcomes, coordinating technical work, and maintaining quality and schedule standards';
      else if(/software|developer|engineer|programmer|web|mobile|devops|data|cyber|it/.test(lower)) focus='building reliable solutions, improving performance, and delivering measurable technical results';
      else if(/account|finance|bank|audit/.test(lower)) focus='maintaining accuracy, improving financial processes, and supporting sound business decisions';
      else if(/teacher|lecturer|professor|education|trainer/.test(lower)) focus='supporting effective learning, communicating clearly, and helping learners achieve measurable progress';
      else if(/marketing|sales|business development|hr|human resources/.test(lower)) focus='building strong professional relationships, improving business outcomes, and supporting sustainable growth';
      else if(/doctor|nurse|medical|health|pharmac/.test(lower)) focus='delivering high-quality professional service, maintaining safety standards, and supporting positive outcomes';
      const suggestions=[
        title+' focused on '+focus+'.'+skillPhrase,
        'Results-driven '+title+' with a strong commitment to '+focus+' and continuous professional improvement.'+skillPhrase,
        'Motivated '+title+' experienced in '+focus+'.'+skillPhrase
      ];
      const current=sections.find(s=>String(s.type)==='summary');
      const field=current?.fields?.find(f=>f.visibility!==false);
      if(!field)return;
      const next=suggestions.find(v=>v!==String(field.value||''))||suggestions[0];
      surface.dispatch(createEditorCommand({type:'set-field',target:{sectionId:current.id,fieldId:field.id},payload:{value:next}}));
    };
    button.addEventListener('click',handler);
    listeners.push(()=>button.removeEventListener('click',handler));
  });
  root.querySelectorAll('[data-v2-editor-rating-style]').forEach(input => {
    const handler=()=>surface.dispatch(createEditorCommand({type:'set-rating-style',target:{sectionType:input.dataset.v2EditorRatingStyle},payload:{sectionType:input.dataset.v2EditorRatingStyle,style:input.value}}));
    input.addEventListener('change',handler); listeners.push(()=>input.removeEventListener('change',handler));
  });
  root.querySelectorAll('[data-v2-editor-entry-rating]').forEach(input => {
    const handler=()=>surface.dispatch(createEditorCommand({
      type:'set-item-rating',
      target:{sectionType:input.dataset.v2RatingSection,entryId:input.dataset.v2RatingEntry},
      payload:{sectionType:input.dataset.v2RatingSection,entryId:input.dataset.v2RatingEntry,rating:Number(input.value)}
    }));
    input.addEventListener('change',handler);
    listeners.push(()=>input.removeEventListener('change',handler));
  });
  root.querySelectorAll('[data-v2-editor-list-style]').forEach(input => {
    const handler = () => {
      const sectionType = String(input.dataset.v2EditorListStyle || '');
      const style = String(input.value || '');
      surface.dispatch(createEditorCommand({
        type:'set-list-style',
        target:{sectionType},
        payload:{sectionType,style}
      }));

      const state=surface.getState?.()||{};
      const templateId=String(
        state?.session?.application?.targetedCV?.configuration?.template?.id
        || state?.session?.application?.masterProfile?.configuration?.template?.id
        || ''
      );
      if(['skills','languages'].includes(sectionType)){
        const contract=getSkillsLanguagesPresentationContract(templateId)[sectionType];
        const allowed=new Set(getAllowedProficiencyForListStyle(contract,style));
        const current=String(
          state?.session?.application?.targetedCV?.configuration?.presentation?.ratings?.[sectionType]?.style
          || state?.session?.application?.masterProfile?.configuration?.presentation?.ratings?.[sectionType]?.style
          || 'off'
        );
        if(!allowed.has(current)){
          surface.dispatch(createEditorCommand({
            type:'set-rating-style',
            target:{sectionType},
            payload:{sectionType,style:'off'}
          }));
        }
      }
    };
    input.addEventListener('change', handler);
    listeners.push(() => input.removeEventListener('change', handler));
  });
  root.querySelectorAll('[data-v2-editor-section-placement]').forEach(input => {
    const handler = () => surface.dispatch(createEditorCommand({
      type:'set-section-placement',
      target:{sectionId:input.dataset.v2EditorSectionPlacement},
      payload:{placement:input.value}
    }));
    input.addEventListener('change',handler);
    listeners.push(()=>input.removeEventListener('change',handler));
  });
  root.querySelectorAll('[data-v2-editor-section-title]').forEach(input => {
    const handler = () => surface.dispatch(createEditorCommand({type:'set-section-title',target:{sectionId:input.dataset.v2EditorSectionTitle},payload:{title:input.value}}));
    input.addEventListener('change', handler);
    listeners.push(() => input.removeEventListener('change', handler));
  });
  root.querySelectorAll('[data-v2-editor-field-label]').forEach(input => {
    const [sectionId, fieldId] = String(input.dataset.v2EditorFieldLabel || '').split(':');
    if (!sectionId || !fieldId) return;
    const handler = () => surface.dispatch(createEditorCommand({type:'set-field-definition',target:{sectionId,fieldId},payload:{label:input.value}}));
    input.addEventListener('change', handler);
    listeners.push(() => input.removeEventListener('change', handler));
  });
  root.querySelectorAll('[data-v2-editor-field-type]').forEach(input => {
    const [sectionId, fieldId] = String(input.dataset.v2EditorFieldType || '').split(':');
    if (!sectionId || !fieldId) return;
    const handler = () => surface.dispatch(createEditorCommand({type:'set-field-definition',target:{sectionId,fieldId},payload:{type:input.value}}));
    input.addEventListener('change', handler);
    listeners.push(() => input.removeEventListener('change', handler));
  });
  return Object.freeze({version:EDITOR_DOM_VERSION,destroy:()=>listeners.forEach(fn=>fn())});
}

export function bindEditorActions(root, surface, options = {}) {
  if (!root || !surface) throw new Error('Editor root and surface are required.');

  const onBeforeDispatch = typeof options.onBeforeDispatch === 'function' ? options.onBeforeDispatch : null;

  const findNewContent = (type, target) => {
    if (type === 'add-section') {
      return [...root.querySelectorAll('.editor-section-card[data-v2-item-id]')].at(-1) || null;
    }
    const sectionId = String(target?.sectionId || '');
    if (!sectionId) return null;
    const section = [...root.querySelectorAll('.editor-section-card[data-v2-item-id]')]
      .find(node => String(node.dataset.v2ItemId || '') === sectionId);
    if (!section) return null;
    if (type === 'add-entry') {
      return [...section.querySelectorAll('[data-v2-editor-entry]')].at(-1) || null;
    }
    if (type === 'add-field') {
      return [...section.querySelectorAll('[data-v2-editor-field-wrapper]')].at(-1) ||
        [...section.querySelectorAll('[data-v2-editor-field]')].at(-1) || null;
    }
    return null;
  };

  const handler = event => {
    // Temporary, explicit event-pipeline diagnostics: distinguish an event
    // not reaching the root from selector resolution and command dispatch.
    if (root.dataset) {
      root.dataset.v2ActionClickSeen = String(Number(root.dataset.v2ActionClickSeen || 0) + 1);
      root.dataset.v2ActionMatched = 'false';
      root.dataset.v2ActionDispatch = 'not-started';
    }
    const path = typeof event.composedPath === 'function' ? event.composedPath() : [];
    const pathCandidate = path.find(node => node?.matches?.('[data-v2-editor-command]')) || null;
    const targetCandidate = event.target?.closest?.('[data-v2-editor-command]') || null;
    // Older/alternate renderer markup can retain the semantic action class
    // without the command data attributes. Resolve those known add controls
    // from their nearest section rather than silently dropping the action.
    const legacyCandidate = event.target?.closest?.('.editor-add-entry, .editor-add-field, .editor-add-section') || null;
    const element = pathCandidate || targetCandidate || legacyCandidate;
    const contained = Boolean(element && root.contains(element));
    if (root.dataset) {
      root.dataset.v2ActionPathLength = String(path.length);
      root.dataset.v2ActionPathCandidate = pathCandidate ? pathCandidate.tagName + '.' + String(pathCandidate.className || '') : 'none';
      root.dataset.v2ActionTargetCandidate = targetCandidate ? targetCandidate.tagName + '.' + String(targetCandidate.className || '') : 'none';
      root.dataset.v2ActionLegacyCandidate = legacyCandidate ? legacyCandidate.tagName + '.' + String(legacyCandidate.className || '') : 'none';
      root.dataset.v2ActionContained = String(contained);
      root.dataset.v2ActionTarget = event.target?.nodeName || 'unknown';
      root.dataset.v2ActionPathNodes = path.map(node => node?.nodeType === 1 ? node.tagName + (node.id ? '#' + node.id : '') + (typeof node.className === 'string' && node.className ? '.' + node.className.trim().replace(/\\s+/g,'.') : '') : String(node?.nodeName || node)).join(' > ');
      root.dataset.v2ActionTargetMarkup = event.target?.outerHTML?.slice(0,500) || '';
      root.dataset.v2ActionCoordinates = String(event.clientX) + ',' + String(event.clientY);
    }
    if (!element || !contained) {
      if (root.dataset) root.dataset.v2ActionResolution = !element ? 'no-command-candidate' : 'candidate-outside-bound-root';
      return;
    }
    const inferredType = element.classList?.contains('editor-add-entry') ? 'add-entry'
      : element.classList?.contains('editor-add-field') ? 'add-field'
      : element.classList?.contains('editor-add-section') ? 'add-section' : '';
    const section = element.closest?.('[data-v2-editor-section]');
    const type = element.dataset.v2EditorCommand || inferredType;
    const target = element.dataset.v2Target ? parseJson(element.dataset.v2Target)
      : (section ? {sectionId:section.dataset.v2EditorSection} : {});
    const payload = element.dataset.v2Payload ? parseJson(element.dataset.v2Payload)
      : (type === 'add-entry' ? {values:{}} : type === 'add-field' ? {type:'text',label:'New Field',value:''} : {title:'New Section',type:'custom',repeatable:false});
    if (!type) return;
    if (root.dataset) {
      root.dataset.v2ActionMatched = 'true';
      root.dataset.v2ActionResolution = type + (element.dataset.v2EditorCommand ? ':data-command' : ':semantic-fallback');
    }
    onBeforeDispatch?.({element,type,target,payload});
    const diagnosticRoot = root.matches?.('[data-v2-editor-form]')
      ? root
      : root.querySelector?.('[data-v2-editor-form]');
    try {
      const nextState = surface.dispatch({type,target,payload});
      if (root.dataset) root.dataset.v2ActionDispatch = 'completed:' + type;
      if (diagnosticRoot?.dataset) {
        diagnosticRoot.dataset.v2LastEditorAction = JSON.stringify({
          type,
          target,
          payload,
          sectionCounts: (nextState?.session?.application?.masterProfile?.careerData?.sections || [])
            .map(section => ({id:section.id, entries:Array.isArray(section.entries) ? section.entries.length : 0, fields:Array.isArray(section.fields) ? section.fields.length : 0}))
        });
        delete diagnosticRoot.dataset.v2LastEditorActionError;
      }
    } catch (error) {
      if (root.dataset) root.dataset.v2ActionDispatch = 'error:' + String(error?.message || error);
      if (diagnosticRoot?.dataset) {
        diagnosticRoot.dataset.v2LastEditorActionError = String(error?.stack || error?.message || error);
        diagnosticRoot.dataset.v2LastEditorAction = JSON.stringify({type,target,payload});
      }
      throw error;
    }
  };
  // Capture commands at the stable editor root. This guarantees the
  // listener is on the same DOM tree as the controls and runs before any
  // descendant handler can stop propagation. The form may be re-rendered,
  // but the editor root remains mounted.
  root.addEventListener('click', handler, true);
  return Object.freeze({destroy:()=>root.removeEventListener('click', handler, true)});
}

export function bindEditorLifecycle(root, lifecycle) {
  if (!root || !lifecycle) throw new Error('Editor root and lifecycle controller are required.');
  const listeners = [];
  if (typeof root.querySelectorAll !== 'function') return Object.freeze({destroy(){}});
  const update = state => {
    root.querySelectorAll('[data-v2-editor-save-status]').forEach(element => {
      element.textContent = String(state.status || '');
      element.dataset.v2EditorLifecycleStatus = String(state.status || '');
      if ('ariaBusy' in element) element.ariaBusy = state.status === 'saving' ? 'true' : 'false';
    });
    root.querySelectorAll('[data-v2-editor-autosave-status]').forEach(element => {
      element.textContent = String(state.autosaveStatus || 'idle');
      element.dataset.v2EditorAutosaveStatus = String(state.autosaveStatus || 'idle');
    });
    root.querySelectorAll('[data-v2-editor-autosave-error]').forEach(element => {
      element.textContent = String(state.lastAutosaveError || '');
      element.dataset.v2EditorAutosaveError = String(state.lastAutosaveError || '');
    });
    root.querySelectorAll('[data-v2-editor-last-autosaved]').forEach(element => {
      element.textContent = String(state.lastAutosavedAt || '');
      element.dataset.v2EditorLastAutosaved = String(state.lastAutosavedAt || '');
    });
    root.querySelectorAll('[data-v2-editor-recovery-status]').forEach(element => {
      element.textContent = String(state.recoveryStatus || 'missing');
      element.dataset.v2EditorRecoveryStatus = String(state.recoveryStatus || 'missing');
    });
    root.querySelectorAll('[data-v2-editor-recovery-error]').forEach(element => {
      element.textContent = String(state.recoveryError || '');
      element.dataset.v2EditorRecoveryError = String(state.recoveryError || '');
    });
    root.querySelectorAll('[data-v2-editor-autosave-retry]').forEach(element => {
      element.textContent = String(state.retryCount || 0);
      element.dataset.v2EditorAutosaveRetry = String(state.retryCount || 0);
      element.dataset.v2EditorAutosaveMaxRetries = String(state.maxRetries ?? 0);
    });
    root.querySelectorAll('[data-v2-editor-save]').forEach(element => {
      element.disabled = state.status === 'saved' || state.status === 'saving';
      element.dataset.v2EditorDirty = String(Boolean(state.dirty));
    });
    root.querySelectorAll('[data-v2-editor-recover]').forEach(element => {
      element.disabled = !state.recoveryAvailable;
      element.dataset.v2EditorRecoveryAvailable = String(Boolean(state.recoveryAvailable));
    });
    root.querySelectorAll('[data-v2-editor-clear-recovery]').forEach(element => {
      element.disabled = !state.recoveryAvailable;
      element.dataset.v2EditorRecoveryAvailable = String(Boolean(state.recoveryAvailable));
    });
  };

  root.querySelectorAll('[data-v2-editor-save]').forEach(element => {
    const handler = event => {
      event?.preventDefault?.();
      try { lifecycle.save(); } catch (error) {
        element.dataset.v2EditorLifecycleError = String(error?.message || error);
      }
    };
    element.addEventListener('click', handler);
    listeners.push(() => element.removeEventListener('click', handler));
  });

  root.querySelectorAll('[data-v2-editor-recover]').forEach(element => {
    const handler = event => {
      event?.preventDefault?.();
      try { lifecycle.recover(); } catch (error) {
        element.dataset.v2EditorLifecycleError = String(error?.message || error);
      }
    };
    element.addEventListener('click', handler);
    listeners.push(() => element.removeEventListener('click', handler));
  });

  root.querySelectorAll('[data-v2-editor-clear-recovery]').forEach(element => {
    const handler = event => {
      event?.preventDefault?.();
      lifecycle.clearRecovery();
    };
    element.addEventListener('click', handler);
    listeners.push(() => element.removeEventListener('click', handler));
  });

  const unsubscribe = lifecycle.subscribe(update);
  return Object.freeze({
    destroy() {
      unsubscribe();
      listeners.forEach(fn => fn());
    }
  });
}

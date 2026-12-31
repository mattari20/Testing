import { mountEditorPage } from './editor-page-controller.js?v=20261006.2';
import { bindEditorFields, bindEditorActions, bindEditorLifecycle } from './editor-dom-controller.js?v=20261222.5';
import { renderEditorForm } from './editor-form-renderer.js?v=20261222.4';
import { bindEditorReorder } from './editor-reorder-controller.js?v=20261006.2';
import { createEditorLivePreviewRuntime } from './editor-live-preview-runtime.js?v=20261230.2';
import { createEditorPersistenceAdapter, createEditorRecoveryController } from '../storage/editor-persistence.js';
import { createEditorLifecycleController } from '../application/editor-lifecycle-controller.js';
import { createEditorCommand } from '../application/editor-command-contract.js';
import { createEditorSessionGuard } from './editor-session-guard.js';

export const EDITOR_RUNTIME_VERSION = '1.19.0';

// A DOM editor root has exactly one owning V2 runtime. Weak ownership avoids
// retaining detached roots while preventing duplicate listeners and preview workers.
const runtimeByRoot = new WeakMap();

export function mountV2EditorRuntime(root, input = {}) {
  if (!root) throw new Error('Editor root is required.');
  const existingRuntime = runtimeByRoot.get(root);
  if (existingRuntime) {
    throw new Error('A CV Builder V2 runtime is already mounted or still tearing down on this editor root. Destroy it completely before mounting another.');
  }
  const mounted = mountEditorPage(root, { ...input, bindDom:false });
  let fieldBinding = null;
  let actionBinding = null;
  let reorderBinding = null;
  let lifecycleBinding = null;
  let destroyed = false;
  const lifecycleAbortController = typeof AbortController === 'function' ? new AbortController() : null;
  const previewRoot = input.preview === true ? root.querySelector('[data-v2-editor-preview-root]') : null;
  const previewRuntime = previewRoot
    ? createEditorLivePreviewRuntime(mounted.surface, previewRoot, input.previewOptions || {})
    : null;

  const persistenceOptions = input.persistence || null;
  const persistenceAdapter = persistenceOptions?.adapter
    || (persistenceOptions?.storage
      ? createEditorPersistenceAdapter(persistenceOptions.storage, persistenceOptions.key)
      : null);
  const recoveryController = persistenceAdapter
    ? createEditorRecoveryController(mounted.surface, persistenceAdapter, persistenceOptions.controller || {})
    : null;
  const confirmRecovery = persistenceOptions?.confirmRecovery || ((state) => {
    if (!state?.dirty) return true;
    const view = root.ownerDocument?.defaultView;
    if (typeof view?.confirm !== 'function') return false;
    return view.confirm('You have unsaved CV changes. Recovering will replace them. Continue?');
  });
  // Replacing the editor form on each structural action can trigger browser scroll anchoring.
  // Disable anchoring for this editor's lifetime so inserted fields extend downward without
  // the browser shifting the document to compensate for removed/recreated DOM nodes.
  const documentElement = root.ownerDocument?.documentElement;
  const previousOverflowAnchor = documentElement?.style?.overflowAnchor ?? '';
  const previousRootOverflowAnchor = root.style?.overflowAnchor ?? '';
  const editorForm = root.querySelector('[data-v2-editor-form]');
  const previousFormOverflowAnchor = editorForm?.style?.overflowAnchor ?? '';
  // Disable scroll anchoring on the editor subtree as well as the document.
  // Structural Skills/Languages updates insert content above their Add buttons;
  // browser anchoring must not counteract the runtime's explicit viewport restore.
  if (documentElement?.style) documentElement.style.overflowAnchor = 'none';
  if (root.style) root.style.overflowAnchor = 'none';
  if (editorForm?.style) editorForm.style.overflowAnchor = 'none';

  const lifecycleController = createEditorLifecycleController(mounted.surface, recoveryController, { confirmRecovery });
  const sessionGuard = createEditorSessionGuard(
    lifecycleController,
    input.sessionGuard?.target || root.ownerDocument?.defaultView || null,
    input.sessionGuard || {}
  );

  let pendingViewportAnchor = null;
  const viewportEventTrace = [];
  const recordViewportEvent = (phase, event = null) => {
    const target = event?.target?.closest?.('[data-v2-editor-command]') || null;
    const rect = target?.getBoundingClientRect?.();
    viewportEventTrace.push({
      phase,
      eventType:event?.type || null,
      command:target?.dataset?.v2EditorCommand || null,
      target:target?.dataset?.v2Target || null,
      top:rect ? Number(rect.top.toFixed(2)) : null,
      scrollY:root.ownerDocument?.defaultView?.scrollY ?? null,
      time:Math.round(root.ownerDocument?.defaultView?.performance?.now?.() || 0)
    });
    if (viewportEventTrace.length > 30) viewportEventTrace.shift();
    root.dataset.v2ViewportEvents = JSON.stringify(viewportEventTrace);
  };
  const tracePointerDown = event => recordViewportEvent('pointerdown-capture', event);
  const tracePointerUp = event => recordViewportEvent('pointerup-capture', event);
  const traceClick = event => recordViewportEvent('click-capture', event);
  const traceScroll = () => recordViewportEvent('window-scroll');
  root.addEventListener('pointerdown', tracePointerDown, true);
  root.addEventListener('pointerup', tracePointerUp, true);
  root.addEventListener('click', traceClick, true);
  root.ownerDocument?.defaultView?.addEventListener('scroll', traceScroll, {passive:true});
  // Capture the action's viewport geometry at pointer-down, before focus and
  // click default behaviour can cause the browser to adjust the document.
  // The command dispatcher runs later in the click event; measuring there can
  // record an already-shifted position and make restoration preserve the wrong
  // viewport location.
  const captureViewportPointerDown = event => {
    const element = event.target?.closest?.('[data-v2-editor-command]');
    if (!element || !root.contains(element)) return;
    const rect = element.getBoundingClientRect();
    pendingViewportAnchor = {
      element, top:rect.top, left:rect.left, id:element.id || '',
      command:String(element.dataset.v2EditorCommand || ''),
      target:String(element.dataset.v2Target || ''),
      payload:String(element.dataset.v2Payload || '')
    };
    root.dataset.v2ViewportAnchor = JSON.stringify({
      phase:'pointerdown-captured',command:pendingViewportAnchor.command,
      connected:element.isConnected,top:rect.top,
      scrollY:root.ownerDocument?.defaultView?.scrollY ?? null
    });
  };
  root.addEventListener('pointerdown', captureViewportPointerDown, true);
  const bindForm = form => {
    fieldBinding?.destroy(); reorderBinding?.destroy();
    fieldBinding = bindEditorFields(form, mounted.surface);
    reorderBinding = bindEditorReorder(form, mounted.surface);
  };
  // Keep command delegation on the stable editor shell. The form's inner
  // regions are replaced during structural renders, so binding to the form
  // can lose the active click path while a command is being dispatched.
  actionBinding = bindEditorActions(root, mounted.surface, {
    onBeforeDispatch: ({element,type,target,payload}) => {
      const rect = element.getBoundingClientRect();
      const pointerAnchor = pendingViewportAnchor?.element === element
        && pendingViewportAnchor.command === String(type || '')
        ? pendingViewportAnchor
        : null;
      pendingViewportAnchor = pointerAnchor || {
        element, top:rect.top, left:rect.left, id:element.id || '',
        command:String(type || ''), target:JSON.stringify(target || {}),
        payload:JSON.stringify(payload || {})
      };
      root.dataset.v2ViewportAnchor = JSON.stringify({
        phase:pointerAnchor ? 'pointerdown-anchor-dispatched' : 'dispatch-anchor-captured',
        command:String(type || ''),connected:element.isConnected,
        top:pendingViewportAnchor.top,dispatchTop:rect.top,
        scrollY:root.ownerDocument?.defaultView?.scrollY ?? null
      });
    }
  });
  const render = (command = null) => {
    const view = root.ownerDocument?.defaultView;
    const anchor = pendingViewportAnchor; pendingViewportAnchor = null;
    const state = mounted.surface.getState();
    const profile = state.session.application.masterProfile;
    const form = root.querySelector('[data-v2-editor-form]');
    if (form) {
      recordViewportEvent('render-before-dom-update');
      const holder = root.ownerDocument.createElement('div');
      holder.innerHTML = renderEditorForm(mounted.surface, profile, { photoShape: input.photoShape || root.getAttribute('data-v2-photo-shape') || 'circle' }).html;
      const sectionId = String(command?.target?.sectionId || '');
      const currentSection = sectionId ? [...form.querySelectorAll('[data-v2-editor-section]')].find(node => node.dataset.v2EditorSection === sectionId) : null;
      const nextSection = sectionId ? [...holder.querySelectorAll('[data-v2-editor-section]')].find(node => node.dataset.v2EditorSection === sectionId) : null;
      if (currentSection && nextSection) {
        // Structural editor actions must preserve the exact clicked control.
        // Add Skill/Language buttons are siblings of the entries/fields region,
        // not children of it; replacing only that region disconnects the
        // viewport anchor and leaves browser scroll anchoring to move the page.
        const active = anchor?.element?.isConnected && currentSection.contains(anchor.element) ? anchor.element : null;
        if (active) {
          const nextAction = [...nextSection.querySelectorAll('[data-v2-editor-command]')].find(node =>
            node.dataset.v2EditorCommand === active.dataset.v2EditorCommand
            && node.dataset.v2Target === active.dataset.v2Target
            && node.dataset.v2Payload === active.dataset.v2Payload
          );
          nextAction?.replaceWith(active);
        }
        currentSection.replaceWith(nextSection);
      } else if (command?.type === 'add-section') {
        const addButton = form.querySelector('.editor-add-section');
        const nextSections = [...holder.querySelectorAll('[data-v2-editor-section]')];
        const newSection = nextSections.find(node => ![...form.querySelectorAll('[data-v2-editor-section]')].some(existing => existing.dataset.v2EditorSection === node.dataset.v2EditorSection));
        if (newSection) form.insertBefore(newSection, addButton || null);
      } else if (command?.type === 'remove-section' && sectionId) {
        currentSection?.remove();
      } else {
        form.replaceChildren(...holder.childNodes);
      }
      bindForm(form);
      recordViewportEvent('render-after-dom-update');
    }
    if (anchor && view) view.requestAnimationFrame(() => view.requestAnimationFrame(() => {
      const connected = Boolean(anchor.element?.isConnected);
      const beforeRestore = connected ? anchor.element.getBoundingClientRect() : null;
      const scrollBefore = {x:view.scrollX,y:view.scrollY};
      if (destroyed || !connected) {
        root.dataset.v2ViewportAnchor = JSON.stringify({phase:'disconnected-before-restore',command:anchor.command,connected,scrollBefore});
        return;
      }
      const dy = beforeRestore.top - anchor.top, dx = beforeRestore.left - anchor.left;
      if (Math.abs(dy) > 1 || Math.abs(dx) > 1) view.scrollTo({top:view.scrollY + dy,left:view.scrollX + dx,behavior:'auto'});
      const afterRestore = anchor.element.getBoundingClientRect();
      root.dataset.v2ViewportAnchor = JSON.stringify({phase:'restored',command:anchor.command,connected,topBefore:anchor.top,topAtRestore:beforeRestore.top,topAfter:afterRestore.top,deltaY:dy,scrollBefore,scrollAfter:{x:view.scrollX,y:view.scrollY}});
    }));
    return state;
  };

  if (recoveryController && persistenceOptions.autoRecover === true && recoveryController.hasRecovery()
      && !mounted.surface.getState().session.dirty) {
    const initialSession = mounted.surface.getState().session;
    try {
      recoveryController.recover();
    } catch (error) {
      console.warn('[CV Builder V2] automatic recovery was skipped:', error);
      try {
        mounted.surface.restorePersistedState({
          version: '1.0.0',
          savedAt: initialSession.savedAt || null,
          application: initialSession.application,
          session: initialSession.session
        });
      } catch (restoreError) {
        console.warn('[CV Builder V2] initial editor state restore failed:', restoreError);
      }
    }
  }

  const repairProfessionalSummary=()=>{
    const profile=mounted.surface.getState()?.session?.application?.masterProfile;
    const sections=profile?.careerData?.sections||[];
    let summary=sections.find(s=>String(s.type)==='summary');
    if(!summary){
      mounted.surface.dispatch(createEditorCommand({type:'add-section',payload:{id:'summary',type:'summary',title:'Professional Summary',visibility:true,repeatable:false,fields:[{id:'summaryText',type:'textarea',label:'Summary',value:"Software Engineer with 4+ years of experience building reliable web applications, improving user experiences, and delivering measurable product improvements. Strong in JavaScript, API integration, debugging, and cross-functional collaboration.",visibility:true}]}}));
      return true;
    }
    if(!Array.isArray(summary.fields)||summary.fields.length===0){
      mounted.surface.dispatch(createEditorCommand({type:'add-field',target:{sectionId:summary.id},payload:{id:'summaryText',type:'textarea',label:'Summary',value:"Software Engineer with 4+ years of experience building reliable web applications, improving user experiences, and delivering measurable product improvements. Strong in JavaScript, API integration, debugging, and cross-functional collaboration.",visibility:true}}));
      return true;
    }
    return false;
  };
  repairProfessionalSummary();
  const repairIdentityLocation=()=>{
    const profile=mounted.surface.getState()?.session?.application?.masterProfile;
    const identity=profile?.careerData?.identity;
    if(!identity)return;
    let location=String(identity.location||'').trim();
    const address=String(identity.address||'').trim();
    const cleanRepeated=(value)=>{
      const text=String(value||'').trim().replace(/\s+/g,' ');
      const words=text.split(' ');
      for(let i=Math.ceil(words.length/2);i<words.length;i++){
        const a=words.slice(0,i).join(' ').replace(/[,:;-]+$/,'').toLowerCase();
        const b=words.slice(i).join(' ').replace(/^[,:;-]+/,'').toLowerCase();
        if(a&&b&&a===b)return words.slice(0,i).join(' ');
      }
      return text;
    };
    if(address && !location){
      location=address;
    }else if(address && location.toLowerCase().endsWith(address.toLowerCase()) && location.toLowerCase()!==address.toLowerCase()){
      location=location.slice(0,location.length-address.length).trim().replace(/[,:;-]+$/,'').trim();
    }
    const cleaned=cleanRepeated(location);
    if(cleaned && cleaned!==String(identity.location||'')) mounted.surface.dispatch(createEditorCommand({type:'set-identity',target:{key:'location'},payload:{value:cleaned}}));
    if(address) mounted.surface.dispatch(createEditorCommand({type:'remove-identity-field',target:{key:'address'}}));
  };
  repairIdentityLocation();
  render();
  lifecycleBinding = bindEditorLifecycle(root, lifecycleController);
  // The live preview runtime owns all preview refreshes through its surface subscription.
  // Keep only this one initial build here; a second editor-runtime subscription
  // would launch competing revisions for the same command and invalidate exports.
  previewRuntime?.refresh().catch(error => { console.error('[CV Builder V2] preview refresh failed:', error); });

  const rerenderTypes = new Set([
    'add-section','remove-section','set-section-title','add-field','remove-field','set-field-definition','set-theme-color','set-section-placement','set-list-style','set-rating-style','set-item-rating','set-entry-sort','add-identity-field','remove-identity-field',
    'add-entry','remove-entry','duplicate-entry','set-visibility','reorder','set-template','set-variant',
    'upload-asset','remove-asset','undo','redo','restore'
  ]);
  const unsubscribe = mounted.surface.subscribe((state, command) => {
    const sortRelevantEntryUpdate = command?.type === 'update-entry'
      && Object.keys(command?.payload?.values || {}).some(key => ['startDate','endDate','dates'].includes(String(key)));
    if (rerenderTypes.has(command?.type) || sortRelevantEntryUpdate) {
      render(command);
    }
  });

  const runtime = Object.freeze({
    ...mounted,
    getState() {
      return mounted.surface.getState();
    },
    tools: {},
    previewRuntime,
    signal: lifecycleAbortController?.signal || null,
    persistence: recoveryController,
    lifecycle: lifecycleController,
    sessionGuard,
    save() {
      return lifecycleController.save();
    },
    recover() {
      return lifecycleController.recover();
    },
    clearRecovery() {
      return lifecycleController.clearRecovery();
    },
    render,
    isDestroyed() {
      return destroyed;
    },
    destroy() {
      if (destroyed) return;
      // Teardown is best-effort across every owned resource. In particular, a
      // failed final persistence flush must not prevent listener, observer,
      // subscription, preview, and mounted-surface cleanup.
      destroyed = true;
      const cleanupErrors = [];
      const attemptCleanup = cleanup => {
        try {
          cleanup();
        } catch (error) {
          cleanupErrors.push(error);
        }
      };
      attemptCleanup(() => lifecycleAbortController?.abort());
      attemptCleanup(() => recoveryController?.flush());
      attemptCleanup(() => sessionGuard.destroy());
      attemptCleanup(() => lifecycleController.destroy());
      attemptCleanup(() => recoveryController?.destroy());
      attemptCleanup(() => fieldBinding?.destroy());
      attemptCleanup(() => actionBinding?.destroy());
      attemptCleanup(() => root.removeEventListener('pointerdown', captureViewportPointerDown, true));
      attemptCleanup(() => root.removeEventListener('pointerdown', tracePointerDown, true));
      attemptCleanup(() => root.removeEventListener('pointerup', tracePointerUp, true));
      attemptCleanup(() => root.removeEventListener('click', traceClick, true));
      attemptCleanup(() => root.ownerDocument?.defaultView?.removeEventListener('scroll', traceScroll));
      attemptCleanup(() => reorderBinding?.destroy());
      attemptCleanup(() => lifecycleBinding?.destroy());
      attemptCleanup(() => previewRuntime?.destroy());
      attemptCleanup(() => {
        if (documentElement?.style) documentElement.style.overflowAnchor = previousOverflowAnchor;
        if (root.style) root.style.overflowAnchor = previousRootOverflowAnchor;
        if (editorForm?.style) editorForm.style.overflowAnchor = previousFormOverflowAnchor;
      });
      attemptCleanup(() => unsubscribe());
      attemptCleanup(() => mounted.destroy());
      // Keep root ownership until every teardown operation has been attempted;
      // a re-entrant mount during cleanup must not create a competing runtime.
      attemptCleanup(() => {
        if (runtimeByRoot.get(root) === runtime) runtimeByRoot.delete(root);
      });
      if (cleanupErrors.length === 1) throw cleanupErrors[0];
      if (cleanupErrors.length > 1) {
        throw new AggregateError(cleanupErrors, 'CV Builder V2 runtime teardown encountered multiple errors.');
      }
    }
  });
  runtimeByRoot.set(root, runtime);
  return runtime;
}

import { createApplicationSnapshot } from '../application/cv-application.js';
import { getNativeV2Template } from '../templates/v2-native-template-catalog.js?v=20261010.4';
import { loadNativeTemplateSource } from '../templates/native-template-source-loader.js?v=20261010.4';
import { renderNativeTemplateSource, createNativeRenderDefinition } from '../render/native-v2-template-renderer.js?v=20261010.4';
import { bindPreviewInlineEditing } from './editor-preview-inline-controller.js';
import { measureNativePreviewSemanticModel } from '../layout/native-preview-semantic-integration.js';
import { createNativePreviewPageSequence } from '../layout/native-preview-page-sequence.js';
import { createA4DocumentPagination, mountA4DocumentPages } from './a4-document-pagination.js?v=20261226.10';

export const EDITOR_LIVE_PREVIEW_RUNTIME_VERSION = '1.7.0';

const PREVIEW_COMMANDS = new Set([
  'set-identity','set-field','update-entry','add-entry','remove-entry','duplicate-entry',
  'add-section','remove-section','set-section-title','add-field','remove-field',
  'set-field-definition','set-section-placement','set-visibility','reorder','set-template','set-variant',
  'upload-asset','remove-asset','add-identity-field','remove-identity-field','set-theme-color','set-list-style','set-rating-style','set-item-rating','set-entry-sort','undo','redo'
]);

export function fitPreviewPage(stage, page, root) {
    if (!stage || !page || stage.isConnected === false) return false;
    // A hidden mobile panel reports a zero-width stage. Never turn that
    // transient measurement into a 1px scale: wait for visibility/resize
    // observers to schedule a fresh fit after the panel is laid out.
    const availableWidth = Number(stage.clientWidth) || 0;
    if (availableWidth <= 1 || (stage.getClientRects && !stage.getClientRects().length)) {
      return false;
    }

    // Measure the untransformed page in layout coordinates. Bounding client
    // rectangles include transforms and can feed a previous scale back into
    // the next calculation, especially during mobile panel transitions.
    const fitTarget = page;
    const naturalWidth = Math.max(Number(fitTarget.offsetWidth) || 0, Number(fitTarget.scrollWidth) || 0);
    const naturalHeight = Math.max(Number(fitTarget.offsetHeight) || 0, Number(fitTarget.scrollHeight) || 0);
    if (naturalWidth <= 1 || naturalHeight <= 1) return false;

    const zoom = Math.min(2, Math.max(0.5,
      Number(root.getAttribute?.('data-preview-zoom')) ||
      Number(stage.dataset.previewZoom) || 1
    ));
    const effectiveScale = Math.min(zoom, availableWidth / naturalWidth, 1);
    fitTarget.style.transformOrigin = 'top center';
    fitTarget.style.transform = `scale(${effectiveScale})`;
    fitTarget.style.flex = '0 0 auto';
    stage.style.height = `${Math.ceil(naturalHeight * effectiveScale)}px`;
    stage.dataset.previewScale = effectiveScale.toFixed(4);
    stage.dataset.previewZoom = String(zoom);
    stage.dataset.previewNaturalWidth = String(Math.round(naturalWidth));
    stage.dataset.previewNaturalHeight = String(Math.round(naturalHeight));
    stage.dataset.previewAvailableWidth = String(Math.round(availableWidth));
    return true;
}

export function createEditorLivePreviewRuntime(surface, root, options = {}) {
  if (!surface || typeof surface.getState !== 'function' || typeof surface.subscribe !== 'function') {
    throw new Error('A valid editor surface is required.');
  }
  if (!root) throw new Error('Preview root is required.');
  const fetcher = options.fetcher || globalThis.fetch;
  if (typeof fetcher !== 'function') throw new Error('A fetch implementation is required.');

  let revision = 0;
  let inlineBinding = null;
  let resizeObserver = null;
  let resizeTarget = null;
  let resizeHandler = null;
  let visibilityObserver = null;
  let mutationObserver = null;
  let visibilityChangeHandler = null;
  let fitScheduled = false;
  let fitRequestedAgain = false;
  let stagesForFit = null;
  let latestSemanticOutputContract = null;
  let latestPreviewOutput = null;
  let destroyed = false;

  function scheduleFit() {
    if (destroyed) return;
    // A resize/visibility event can arrive while a previous two-frame fit is
    // pending. Do not lose that newer request: the pending pass may have been
    // queued against the previous responsive layout. Run one follow-up pass
    // after it so the final measurement always reflects the latest geometry.
    if (fitScheduled) {
      fitRequestedAgain = true;
      return;
    }
    fitScheduled = true;
    const view = root.ownerDocument?.defaultView;
    const requestFrame = view?.requestAnimationFrame?.bind(view) || globalThis.requestAnimationFrame;
    if (typeof requestFrame !== 'function') {
      fitScheduled = false;
      fitRequestedAgain = false;
      return;
    }
    // Two frames allow responsive CSS and the mobile view switch to settle
    // before the first measurement is taken.
    requestFrame(() => requestFrame(() => {
      fitScheduled = false;
      if (!destroyed) stagesForFit?.();
      if (!destroyed && fitRequestedAgain) {
        fitRequestedAgain = false;
        scheduleFit();
      }
    }));
  }

  function createPreviewStage(page) {
    const stage = root.ownerDocument.createElement('div');
    stage.className = 'v2-preview-stage';
    stage.setAttribute('data-v2-preview-stage', 'true');
    stage.appendChild(page);
    return stage;
  }

  async function refresh() {
    const token = ++revision;
    // Never let an export consume a contract from an earlier document revision.
    latestSemanticOutputContract = null;
    latestPreviewOutput = null;
    const session = surface.getState().session;
    const targetedCV = session?.application?.targetedCV;
    const templateId = options.templateId || targetedCV?.configuration?.template?.id;
    if (!templateId) throw new Error('A template must be selected before preview.');
    const template = getNativeV2Template(templateId);
    if (!template) throw new Error('Native V2 template not found: ' + templateId);

    const descriptor = await loadNativeTemplateSource(templateId, { fetcher });
    if (destroyed || token !== revision) return { stale: true };
    const snapshot = createApplicationSnapshot(session.application);
    const definition = createNativeRenderDefinition({
      id: descriptor.id,
      sourceHtml: descriptor.sourceHtml,
      templateVersion: descriptor.version,
      metadata: template
    });
    const rendered = renderNativeTemplateSource(definition, snapshot, root.ownerDocument);
    root.closest('[data-v2-editor-root]')?.setAttribute('data-v2-photo-shape', String(template?.photo?.shape || 'circle'));
    if (destroyed || token !== revision) return { stale: true };

    inlineBinding?.destroy();
    inlineBinding = null;
    resizeObserver?.disconnect();
    resizeObserver = null;
    visibilityObserver?.disconnect();
    visibilityObserver = null;
    mutationObserver?.disconnect();
    mutationObserver = null;
    const previousDocument = root.ownerDocument;
    if (visibilityChangeHandler && previousDocument) {
      previousDocument.removeEventListener('cv-v2:preview-visibility-change', visibilityChangeHandler);
    }
    visibilityChangeHandler = null;
    const previousView = root.ownerDocument?.defaultView;
    if (resizeHandler) {
      previousView?.removeEventListener?.('resize', resizeHandler);
      previousView?.document?.removeEventListener?.('visibilitychange', resizeHandler);
    }
    resizeHandler = null;
    stagesForFit = null;
    fitScheduled = false;
    fitRequestedAgain = false;

    let semanticPageModel = null;
    let semanticMeasurementDiagnostic = null;
    try {
      semanticPageModel = await measureNativePreviewSemanticModel({
        root: rendered.root, document: root.ownerDocument, template,
        page: options.semanticPageGeometry || { width: 793.7008, height: 1122.5197, margins: 48 },
        capabilities: template.pageDecorations || {}
      });
    } catch (error) {
      semanticMeasurementDiagnostic = Object.freeze({
        code: 'NATIVE_SEMANTIC_MEASUREMENT_FAILED',
        severity: 'warning',
        message: String(error?.message || error)
      });
    }
    if (destroyed || token !== revision) return { stale: true };

    const semanticPreviewSequence = createNativePreviewPageSequence({
      model: semanticPageModel, renderedRoot: rendered.root, document: root.ownerDocument
    });
    const previewConsumerView = semanticPreviewSequence.view;
    latestSemanticOutputContract = previewConsumerView ? semanticPreviewSequence.contract : null;
    const pagination = previewConsumerView
      ? null
      : createA4DocumentPagination(root.ownerDocument, rendered.root);
    const mountedPages = previewConsumerView
      ? { pages: previewConsumerView.pages.map(page => page.element), pageCount: previewConsumerView.pageCount, measuredHeight: 0 }
      : mountA4DocumentPages(root, pagination, 1);

    const stages = mountedPages.pages.map(page => {
      const stage = createPreviewStage(page);
      root.appendChild(stage);
      return stage;
    });
    const fit = () => stages.forEach((stage, index) => fitPreviewPage(stage, mountedPages.pages[index], root));
    // scheduleFit is declared above; keep its callback bound to the current
    // refresh's page collection rather than retaining stale page elements.
    stagesForFit = fit;
    scheduleFit();
    if (typeof ResizeObserver === 'function') {
      resizeObserver = new ResizeObserver(scheduleFit);
      stages.forEach(stage => resizeObserver.observe(stage));
      resizeTarget = root;
      if (resizeTarget) resizeObserver.observe(resizeTarget);
      if (root.parentElement) resizeObserver.observe(root.parentElement);
      const editorRoot = root.closest('[data-v2-editor-root]');
      if (editorRoot) resizeObserver.observe(editorRoot);
    } else resizeObserver = null;

    const view = root.ownerDocument?.defaultView;
    resizeHandler = scheduleFit;
    view?.addEventListener?.('resize', resizeHandler, { passive: true });
    view?.document?.addEventListener?.('visibilitychange', scheduleFit);
    // Explicit activation signal from the mobile workspace controller. This
    // avoids relying on observer delivery order when a display:none panel is
    // revealed and guarantees a fresh measurement for every Edit/Preview cycle.
    const previewDocument = root.ownerDocument;
    visibilityChangeHandler = event => {
      if (event?.detail?.view === 'preview' && root.isConnected) scheduleFit();
    };
    // The mobile controller dispatches from #v2-editor, which can be an
    // ancestor of the preview runtime root. Listen at document level so the
    // bubbling activation event is observed regardless of wrapper structure.
    previewDocument?.addEventListener('cv-v2:preview-visibility-change', visibilityChangeHandler);

    // Mobile view switches can change ancestor display/class state without a
    // dependable size notification on the page stage. Observe those state
    // changes explicitly and refit once the preview becomes visible.
    const MutationObserverCtor = view?.MutationObserver || globalThis.MutationObserver;
    if (typeof MutationObserverCtor === 'function') {
      mutationObserver = new MutationObserverCtor(scheduleFit);
      let ancestor = root;
      const editorRoot = root.closest('[data-v2-editor-root]');
      while (ancestor) {
        mutationObserver.observe(ancestor, {
          attributes: true,
          attributeFilter: ['class', 'style', 'hidden', 'data-mobile-view']
        });
        if (ancestor === editorRoot) break;
        ancestor = ancestor.parentElement;
      }
    }
    const IntersectionObserverCtor = view?.IntersectionObserver || globalThis.IntersectionObserver;
    if (typeof IntersectionObserverCtor === 'function') {
      visibilityObserver = new IntersectionObserverCtor(scheduleFit);
      visibilityObserver.observe(root);
    }

    inlineBinding = bindPreviewInlineEditing(root, surface);
    latestPreviewOutput = Object.freeze({
      templateId,
      templateVersion: template.version,
      pageCount: mountedPages.pageCount ?? pagination?.pageCount ?? 0,
      pageSequenceSource: previewConsumerView ? 'canonical-semantic-page-model' : 'legacy-a4-fallback',
      semanticOutputContractStatus: semanticPreviewSequence.status
    });
    return Object.freeze({
      version: EDITOR_LIVE_PREVIEW_RUNTIME_VERSION,
      stale: false,
      templateId,
      templateVersion: template.version,
      pagination: Object.freeze({
        pageCount: mountedPages.pageCount ?? pagination?.pageCount ?? 0,
        measuredHeight: mountedPages.measuredHeight ?? pagination?.measuredHeight ?? 0
      }),
      previewPaginationSource: previewConsumerView ? 'canonical-semantic-page-model' : 'legacy-a4-fallback',
      semanticOutputContractStatus: semanticPreviewSequence.status,
      semanticPageModel,
      semanticMeasurementDiagnostic,
      rendered
    });
  }

  const unsubscribe = surface.subscribe((state, command) => {
    if (!command || PREVIEW_COMMANDS.has(command.type)) refresh().catch(() => {});
  });

  return Object.freeze({
    version: EDITOR_LIVE_PREVIEW_RUNTIME_VERSION,
    refresh,
    getSemanticOutputContract() {
      return destroyed ? null : latestSemanticOutputContract;
    },
    getOutputState() {
      return destroyed ? null : latestPreviewOutput;
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      revision += 1;
      inlineBinding?.destroy();
      inlineBinding = null;
      resizeObserver?.disconnect();
      resizeObserver = null;
      visibilityObserver?.disconnect();
      visibilityObserver = null;
      mutationObserver?.disconnect();
      mutationObserver = null;
      const previewDocument = root.ownerDocument;
      if (visibilityChangeHandler && previewDocument) {
        previewDocument.removeEventListener('cv-v2:preview-visibility-change', visibilityChangeHandler);
      }
      visibilityChangeHandler = null;
      const view = root.ownerDocument?.defaultView;
      if (resizeHandler) view?.removeEventListener?.('resize', resizeHandler);
      if (resizeHandler) view?.document?.removeEventListener?.('visibilitychange', resizeHandler);
      resizeHandler = null;
      resizeTarget = null;
      fitRequestedAgain = false;
      unsubscribe();
    }
  });
}

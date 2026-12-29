/**
 * CV Builder V2 — single preview workspace geometry and zoom authority.
 * Owns visible-width measurement, fit scale, manual zoom and stage height.
 * Semantic page construction and export pipelines remain outside this module.
 */
export const V2_PREVIEW_WORKSPACE_ENGINE_VERSION = '1.0.0';

const engines = new WeakMap();

function clampZoom(value) {
  const number = Number(value);
  return Math.min(2, Math.max(0.5, Number.isFinite(number) && number > 0 ? number : 1));
}

export function getV2PreviewWorkspaceEngine(container) {
  if (!container) throw new Error('V2 preview workspace requires an editor container.');
  const owner = container.closest?.('[data-v2-editor-root]') || container;
  let engine = engines.get(owner);
  if (engine && !engine.destroyed) return engine;
  engine = createV2PreviewWorkspaceEngine({ owner });
  engines.set(owner, engine);
  return engine;
}

export function createV2PreviewWorkspaceEngine({ owner } = {}) {
  if (!owner) throw new Error('V2 preview workspace requires an owner element.');
  const doc = owner.ownerDocument;
  const view = doc?.defaultView;
  let pages = [];
  let observedRoot = null;
  let zoom = 1;
  let frameOne = 0;
  let frameTwo = 0;
  let generation = 0;
  let destroyed = false;
  let resizeObserver = null;
  let mutationObserver = null;
  let visibilityObserver = null;

  function apply() {
    if (destroyed) return false;
    let measured = false;
    for (const item of pages) {
      const { stage, page } = item;
      if (!stage?.isConnected || !page?.isConnected || !stage.getClientRects?.().length) continue;
      const availableWidth = Number(stage.clientWidth) || 0;
      const naturalWidth = Math.max(Number(page.offsetWidth) || 0, Number(page.scrollWidth) || 0);
      const naturalHeight = Math.max(Number(page.offsetHeight) || 0, Number(page.scrollHeight) || 0);
      if (availableWidth <= 1 || naturalWidth <= 1 || naturalHeight <= 1) continue;
      const fitScale = Math.min(1, availableWidth / naturalWidth);
      const scale = fitScale * zoom;
      page.style.transformOrigin = 'top center';
      page.style.transform = `scale(${scale})`;
      page.style.flex = '0 0 auto';
      stage.style.height = `${Math.ceil(naturalHeight * scale)}px`;
      stage.dataset.previewFitScale = fitScale.toFixed(5);
      stage.dataset.previewScale = scale.toFixed(5);
      stage.dataset.previewZoom = String(zoom);
      stage.dataset.previewNaturalWidth = String(Math.round(naturalWidth));
      stage.dataset.previewNaturalHeight = String(Math.round(naturalHeight));
      stage.dataset.previewAvailableWidth = String(Math.round(availableWidth));
      stage.dataset.previewMeasurementGeneration = String(generation);
      measured = true;
    }
    return measured;
  }

  function scheduleFit() {
    if (destroyed) return;
    generation += 1;
    if (frameOne) view?.cancelAnimationFrame?.(frameOne);
    if (frameTwo) view?.cancelAnimationFrame?.(frameTwo);
    const request = view?.requestAnimationFrame?.bind(view);
    if (!request) { apply(); return; }
    const requestedGeneration = generation;
    frameOne = request(() => {
      frameOne = 0;
      frameTwo = request(() => {
        frameTwo = 0;
        if (!destroyed && requestedGeneration === generation) apply();
      });
    });
  }

  function setPages(stages, pageElements, previewRoot) {
    const nextPages = (stages || []).map((stage, index) => ({ stage, page: pageElements?.[index] })).filter(x => x.stage && x.page);
    const nextRoot = previewRoot || nextPages[0]?.stage?.parentElement || owner;
    const changed = nextRoot !== observedRoot || nextPages.length !== pages.length || nextPages.some((item, index) => item.stage !== pages[index]?.stage || item.page !== pages[index]?.page);
    pages = nextPages;
    if (changed) { observedRoot = nextRoot; observe(nextRoot); }
    scheduleFit();
  }

  function observe(previewRoot) {
    resizeObserver?.disconnect();
    mutationObserver?.disconnect();
    visibilityObserver?.disconnect();
    if (typeof view?.ResizeObserver === 'function') {
      resizeObserver = new view.ResizeObserver(scheduleFit);
      const targets = new Set([owner, previewRoot, previewRoot?.parentElement, ...pages.map(x => x.stage)]);
      for (const target of targets) if (target) resizeObserver.observe(target);
    }
    if (typeof view?.MutationObserver === 'function') {
      mutationObserver = new view.MutationObserver(scheduleFit);
      let node = previewRoot;
      while (node) {
        mutationObserver.observe(node, { attributes: true, attributeFilter: ['class','style','hidden','data-mobile-view'] });
        if (node === owner) break;
        node = node.parentElement;
      }
    }
    if (typeof view?.IntersectionObserver === 'function' && previewRoot) {
      visibilityObserver = new view.IntersectionObserver(scheduleFit);
      visibilityObserver.observe(previewRoot);
    }
  }

  function fitImmediately() {
    if (destroyed) return false;
    generation += 1;
    if (frameOne) view?.cancelAnimationFrame?.(frameOne);
    if (frameTwo) view?.cancelAnimationFrame?.(frameTwo);
    frameOne = 0;
    frameTwo = 0;
    return apply();
  }

  function onVisibility(event) {
    // The workspace controller dispatches this after its two-frame layout
    // settle. Measure the now-visible stage synchronously: relying on observer
    // delivery here can leave the previous desktop fit in place on mobile.
    if (event?.detail?.view === 'preview') fitImmediately();
  }
  function onResize() { scheduleFit(); }
  doc?.addEventListener('cv-v2:preview-visibility-change', onVisibility);
  view?.addEventListener('resize', onResize, { passive: true });
  doc?.addEventListener('visibilitychange', onResize);

  const api = {
    version: V2_PREVIEW_WORKSPACE_ENGINE_VERSION,
    setPages,
    fitPage(stage, page, previewRoot) {
      if (!stage || !page || stage.isConnected === false || page.isConnected === false) return false;
      const availableWidth = Number(stage.clientWidth) || 0;
      if (availableWidth <= 1 || (stage.getClientRects && !stage.getClientRects().length)) return false;
      pages = [{ stage, page }];
      if (previewRoot) observedRoot = previewRoot;
      const naturalWidth = Math.max(Number(page.offsetWidth) || 0, Number(page.scrollWidth) || 0);
      const naturalHeight = Math.max(Number(page.offsetHeight) || 0, Number(page.scrollHeight) || 0);
      if (naturalWidth <= 1 || naturalHeight <= 1) return false;
      const fitScale = Math.min(1, availableWidth / naturalWidth);
      const scale = fitScale * zoom;
      page.style.transformOrigin = 'top center';
      page.style.transform = `scale(${scale})`;
      page.style.flex = '0 0 auto';
      stage.style.height = `${Math.ceil(naturalHeight * scale)}px`;
      stage.dataset.previewFitScale = fitScale.toFixed(5);
      stage.dataset.previewScale = scale.toFixed(5);
      stage.dataset.previewZoom = String(zoom);
      stage.dataset.previewNaturalWidth = String(Math.round(naturalWidth));
      stage.dataset.previewNaturalHeight = String(Math.round(naturalHeight));
      stage.dataset.previewAvailableWidth = String(Math.round(availableWidth));
      stage.dataset.previewMeasurementGeneration = String(generation);
      return true;
    },
    requestFit: scheduleFit,
    fitImmediately,
    setZoom(value) { zoom = clampZoom(value); owner.setAttribute('data-preview-zoom', String(zoom)); scheduleFit(); return zoom; },
    getZoom() { return zoom; },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      if (frameOne) view?.cancelAnimationFrame?.(frameOne);
      if (frameTwo) view?.cancelAnimationFrame?.(frameTwo);
      resizeObserver?.disconnect();
      mutationObserver?.disconnect();
      visibilityObserver?.disconnect();
      doc?.removeEventListener('cv-v2:preview-visibility-change', onVisibility);
      doc?.removeEventListener('visibilitychange', onResize);
      view?.removeEventListener('resize', onResize);
      pages = [];
      engines.delete(owner);
    }
  };
  Object.defineProperty(api, 'destroyed', { get: () => destroyed });
  return Object.freeze(api);
}

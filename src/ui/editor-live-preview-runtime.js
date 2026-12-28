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
  let destroyed = false;

  function fitPreviewPage(stage, page) {
    if (!stage || !page) return;
    const pageRect = page.getBoundingClientRect();
    // Native templates can intentionally extend beyond the physical page shell.
    // Fit the full rendered content bounds, not only the shell's offsetWidth,
    // otherwise a mobile preview can still overflow while the shell appears fitted.
    const contentRects = [page, ...page.querySelectorAll('[data-v2-template-root], [data-v2-template-id]')]
      .map(node => node.getBoundingClientRect());
    const contentLeft = Math.min(pageRect.left, ...contentRects.map(rect => rect.left));
    const contentRight = Math.max(pageRect.right, ...contentRects.map(rect => rect.right));
    const contentBottom = Math.max(pageRect.bottom, ...contentRects.map(rect => rect.bottom));
    const naturalWidth = Math.max(page.offsetWidth || 0, page.scrollWidth || 0, contentRight - contentLeft) || 794;
    const naturalHeight = Math.max(page.offsetHeight || 0, page.scrollHeight || 0, contentBottom - pageRect.top) || 1123;
    const availableWidth = Math.max(1, stage.clientWidth);
    const zoom = Math.min(2, Math.max(0.5, Number(root.getAttribute?.('data-preview-zoom')) || Number(stage.dataset.previewZoom) || 1));
    // Keep the requested zoom when it fits, but constrain the effective scale
    // to the stage width on narrow viewports.
    const scale = Math.min(1, availableWidth / (naturalWidth * zoom));
    const effectiveScale = scale * zoom;
    page.style.transformOrigin = 'top center';
    page.style.transform = `scale(${effectiveScale})`;
    // Verify the actual transformed border box. Native template overflow and
    // browser sub-pixel rounding can make measured content bounds differ from
    // the page shell width; apply a final correction against the visible box.
    const renderedWidth = page.getBoundingClientRect().width;
    const correctedScale = renderedWidth > availableWidth
      ? effectiveScale * (availableWidth / renderedWidth)
      : effectiveScale;
    if (correctedScale !== effectiveScale) {
      page.style.transform = `scale(${correctedScale})`;
    }
    stage.style.height = `${Math.ceil(naturalHeight * correctedScale)}px`;
    stage.dataset.previewScale = correctedScale.toFixed(4);
    stage.dataset.previewZoom = String(zoom);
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
    resizeObserver?.disconnect();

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
    const fit = () => stages.forEach((stage, index) => fitPreviewPage(stage, mountedPages.pages[index]));
    requestAnimationFrame(fit);
    if (typeof ResizeObserver === 'function') {
      resizeObserver = new ResizeObserver(fit);
      stages.forEach(stage => resizeObserver.observe(stage));
    } else resizeObserver = null;

    inlineBinding = bindPreviewInlineEditing(root, surface);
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
    destroy() {
      if (destroyed) return;
      destroyed = true;
      revision += 1;
      inlineBinding?.destroy();
      inlineBinding = null;
      resizeObserver?.disconnect();
      resizeObserver = null;
      unsubscribe();
    }
  });
}

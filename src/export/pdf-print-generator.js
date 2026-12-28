/**
 * LEGACY / DEPRECATED — CV BUILDER V2
 *
 * Generic PDF/print planning and manifest layer retained for historical
 * contract/release tests. It is not the live V2 output implementation.
 * New V2 production work must use the dedicated semantic-page consumers:
 * v2-mobile-pdf-engine.js and v2-desktop-print-engine.js.
 *
 * Do not remove until the legacy test and release references are migrated
 * and the dedicated engines pass the full verification gate.
 * See docs/LEGACY_PDF_PRINT_ENGINE_DEPRECATION.md.
 */
import { EXPORT_TYPE } from './export-engine.js';
import { assertProductionExportReady } from './production-export.js';

export const PDF_PRINT_GENERATOR_VERSION = '1.0.0';

export const GENERATION_MODE = Object.freeze({
  PDF: EXPORT_TYPE.PDF,
  PRINT: EXPORT_TYPE.PRINT
});

function clone(value) { return value == null ? value : JSON.parse(JSON.stringify(value)); }

function validateMode(mode) {
  if (!Object.values(GENERATION_MODE).includes(mode)) {
    throw new Error('Unsupported PDF/print generation mode: ' + mode);
  }
}

export function createPdfPrintGenerationPlan(input = {}) {
  const mode = input.outputType || GENERATION_MODE.PDF;
  validateMode(mode);
  const semanticContract = input.semanticOutputContract || null;
  let semanticView = null;
  if (semanticContract) {
    if (semanticContract.status !== 'ready' || typeof semanticContract.createConsumerView !== 'function') {
      throw new Error('Export is blocked: the canonical semantic page contract is not ready.');
    }
    if (typeof semanticContract.supports === 'function' && !semanticContract.supports(mode)) {
      throw new Error('Export is blocked: the semantic page contract does not support ' + mode + '.');
    }
    semanticView = semanticContract.createConsumerView(mode);
    if (!semanticView || semanticView.pageCount !== semanticContract.model?.pageCount ||
        semanticView.pages?.length !== semanticView.pageCount) {
      throw new Error('Export is blocked: semantic page sequence is incomplete.');
    }
  }

  const effectiveLayout = semanticView
    ? { ...(input.layoutResult || {}), pages: semanticView.pages.map(page => ({ index: page.index, sourceBlockIds: page.sourceBlockIds })) }
    : input.layoutResult;
  if (!Array.isArray(effectiveLayout?.pages) || effectiveLayout.pages.length < 1) {
    throw new Error('Export is blocked: a completed layout result with at least one page is required.');
  }

  const ready = assertProductionExportReady({
    ...input,
    layoutResult: effectiveLayout,
    outputType: mode
  });

  return Object.freeze({
    generatorVersion: PDF_PRINT_GENERATOR_VERSION,
    mode,
    status: 'ready',
    request: ready.request,
    documentSnapshot: clone(input.documentSnapshot),
    layoutResult: clone(effectiveLayout),
    semanticPageModel: semanticView ? semanticContract.model : null,
    semanticPages: semanticView ? semanticView.pages : null,
    template: clone(input.template),
    generation: {
      pageCount: effectiveLayout.pages.length,
      pageSequenceSource: semanticView ? 'canonical-semantic-model' : 'legacy-layout-fallback',
      semanticPaginationRequired: true,
      providerBoundary: true
    }
  });
}

export function createPdfArtifactManifest(input = {}) {
  const plan = createPdfPrintGenerationPlan({ ...input, outputType: GENERATION_MODE.PDF });
  return Object.freeze({
    artifactType: EXPORT_TYPE.PDF,
    generatorVersion: PDF_PRINT_GENERATOR_VERSION,
    status: 'planned',
    pageCount: plan.generation.pageCount,
    templateId: plan.template?.id || null,
    templateVersion: plan.template?.version || null,
    sourceDocumentId: plan.documentSnapshot?.targetedCVId || null,
    binaryGeneration: 'provider-boundary',
    validation: { valid: true, errors: [] }
  });
}

export function createPrintArtifactManifest(input = {}) {
  const plan = createPdfPrintGenerationPlan({ ...input, outputType: GENERATION_MODE.PRINT });
  return Object.freeze({
    artifactType: EXPORT_TYPE.PRINT,
    generatorVersion: PDF_PRINT_GENERATOR_VERSION,
    status: 'planned',
    pageCount: plan.generation.pageCount,
    templateId: plan.template?.id || null,
    templateVersion: plan.template?.version || null,
    sourceDocumentId: plan.documentSnapshot?.targetedCVId || null,
    binaryGeneration: 'browser-print-boundary',
    validation: { valid: true, errors: [] }
  });
}

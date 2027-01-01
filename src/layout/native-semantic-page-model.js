import { extractNativeTemplateSemanticBlocks, waitForNativeTemplateAssets } from './native-template-semantic-adapter.js';
import { createTemplateAwareColumnLayout } from './template-page-decoration-contract.js';

export const NATIVE_SEMANTIC_PAGE_MODEL_VERSION = '1.0.0';

/**
 * Builds the canonical measured page model from an already-rendered native V2
 * template. Callers must render the real template first and pass its root.
 * No fallback content is fabricated when semantic markers are absent.
 */
export async function createNativeSemanticPageModel(input = {}) {
  const root = input.root;
  if (!root?.querySelectorAll || !root?.getBoundingClientRect) {
    throw new TypeError('A rendered native template root is required.');
  }
  if (!input.page || typeof input.page !== 'object') {
    throw new TypeError('Explicit physical page geometry is required.');
  }
  await waitForNativeTemplateAssets(root);
  const extraction = extractNativeTemplateSemanticBlocks(root, {
    templateId: input.template?.id || null,
    allowMeasuredChildSplits: input.allowMeasuredChildSplits !== false
  });
  if (!extraction.blockCount || !extraction.columns.length) {
    return Object.freeze({
      version: NATIVE_SEMANTIC_PAGE_MODEL_VERSION,
      status: 'fallback-required',
      templateId: extraction.templateId,
      pageCount: 0,
      pages: Object.freeze([]),
      diagnostics: extraction.diagnostics
    });
  }
  const layout = createTemplateAwareColumnLayout({
    columns: extraction.columns,
    page: input.page,
    capabilities: input.capabilities || input.template?.capabilities || {}
  });
  const sourceBlocks = new Map(extraction.columns.flatMap(column =>
    column.blocks.map(block => [block.id, block])));
  const pages = layout.pages.map(page => Object.freeze({
    ...page,
    columns: Object.freeze(page.columns.map(column => Object.freeze({
      ...column,
      fragments: Object.freeze(column.fragments.map(fragment => Object.freeze({
        ...fragment,
        source: sourceBlocks.get(fragment.blockId) || null
      })))
    })))
  }));
  const diagnostics = Object.freeze([
    ...extraction.diagnostics,
    ...layout.columnDiagnostics
  ]);
  return Object.freeze({
    version: NATIVE_SEMANTIC_PAGE_MODEL_VERSION,
    status: diagnostics.some(item => item.severity === 'error') ? 'error' :
      diagnostics.some(item => item.code === 'UNSPLITTABLE_BLOCK_EXCEEDS_PAGE' || item.code === 'NO_VALID_SPLIT_BOUNDARY' || item.code === 'NESTED_SEMANTIC_OWNERSHIP') ? 'fallback-required' : 'ready',
    templateId: extraction.templateId,
    pageCount: layout.pageCount,
    pages: Object.freeze(pages),
    decorations: layout.decorations,
    diagnostics,
    measurement: Object.freeze({
      blockCount: extraction.blockCount,
      columnCount: extraction.columns.length,
      pageWidth: input.page.width,
      pageHeight: input.page.height
    })
  });
}

/** Assert that downstream preview/print/PDF adapters share the same model. */
export function assertSharedSemanticPageModel(model) {
  if (!model || model.version !== NATIVE_SEMANTIC_PAGE_MODEL_VERSION ||
      model.status !== 'ready' || !Array.isArray(model.pages) ||
      model.pageCount !== model.pages.length || model.pageCount < 1) {
    throw new Error('A ready canonical semantic page model is required.');
  }
  return model;
}

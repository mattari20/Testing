import { assertSharedSemanticPageModel } from './native-semantic-page-model.js';
import { composeNativeSemanticPageFragments } from './native-semantic-fragment-renderer.js';

export const NATIVE_SEMANTIC_OUTPUT_CONTRACT_VERSION = '1.0.0';

const SUPPORTED_CONSUMERS = new Set(['preview', 'print', 'pdf']);

function freezeDiagnostic(code, message, severity = 'warning') {
  return Object.freeze({ code, message, severity });
}

/**
 * Prepare one immutable page sequence for every native V2 output consumer.
 * This contract deliberately does not activate a production renderer: callers
 * must explicitly opt in after template-specific visual parity is certified.
 */
export function createNativeSemanticOutputContract(input = {}) {
  const model = assertSharedSemanticPageModel(input.model);
  const renderedRoot = input.renderedRoot;
  const documentRef = input.document || renderedRoot?.ownerDocument;
  if (!renderedRoot?.cloneNode || !documentRef?.createElement) {
    throw new TypeError('A rendered native template root and browser document are required.');
  }

  const composition = composeNativeSemanticPageFragments(model, renderedRoot, documentRef);
  if (composition.status !== 'ready' || composition.pages.length !== model.pageCount) {
    return Object.freeze({
      version: NATIVE_SEMANTIC_OUTPUT_CONTRACT_VERSION,
      status: 'fallback-required',
      model,
      pageCount: 0,
      diagnostics: Object.freeze([
        ...composition.diagnostics,
        freezeDiagnostic('SEMANTIC_OUTPUT_COMPOSITION_INCOMPLETE',
          'Native page composition did not produce every canonical page; retain the established output path.')
      ])
    });
  }

  const pages = Object.freeze(composition.pages.map((page, index) => {
    const expected = model.pages[index];
    if (page.index !== expected.index) {
      throw new Error('Native semantic output page order does not match the canonical model.');
    }
    return Object.freeze({
      index: page.index,
      sourceBlockIds: page.sourceBlockIds,
      element: page.element
    });
  }));

  return Object.freeze({
    version: NATIVE_SEMANTIC_OUTPUT_CONTRACT_VERSION,
    status: 'ready',
    templateId: model.templateId,
    model,
    pageCount: model.pageCount,
    pages,
    diagnostics: Object.freeze([]),
    supports(consumer) {
      return SUPPORTED_CONSUMERS.has(String(consumer));
    },
    createConsumerView(consumer) {
      const key = String(consumer);
      if (!SUPPORTED_CONSUMERS.has(key)) {
        throw new Error('Unsupported semantic output consumer: ' + key);
      }
      // Every consumer receives DOM clones from the same canonical page
      // sequence. The immutable model itself is shared by identity.
      return Object.freeze({
        consumer: key,
        model,
        pageCount: model.pageCount,
        pages: Object.freeze(pages.map(page => Object.freeze({
          index: page.index,
          sourceBlockIds: page.sourceBlockIds,
          element: page.element.cloneNode(true)
        })))
      });
    }
  });
}

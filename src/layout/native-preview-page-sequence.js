import { createNativeSemanticOutputContract } from './native-semantic-output-contract.js';

export function createNativePreviewPageSequence(input = {}) {
  if (input.model?.status !== 'ready') {
    return Object.freeze({ status: 'fallback-required', contract: null, view: null,
      diagnostics: input.model?.diagnostics || Object.freeze([]) });
  }
  try {
    const contract = createNativeSemanticOutputContract({
      model: input.model,
      renderedRoot: input.renderedRoot,
      document: input.document
    });
    if (contract.status !== 'ready') {
      return Object.freeze({ status: 'fallback-required', contract, view: null,
        diagnostics: contract.diagnostics });
    }
    return Object.freeze({ status: 'ready', contract,
      view: contract.createConsumerView('preview'), diagnostics: contract.diagnostics });
  } catch (error) {
    return Object.freeze({ status: 'fallback-required', contract: null, view: null,
      diagnostics: Object.freeze([Object.freeze({
        code: 'SEMANTIC_PREVIEW_OUTPUT_FAILED', severity: 'warning',
        message: String(error?.message || error)
      })]) });
  }
}

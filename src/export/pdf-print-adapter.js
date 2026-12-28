/**
 * LEGACY / DEPRECATED — CV BUILDER V2
 *
 * This generic provider-boundary adapter is not part of the live V2 export
 * button path. The active V2 output paths are:
 *   - v2-mobile-pdf-engine.js
 *   - v2-desktop-print-engine.js
 *
 * Do not add new production integrations here. Retain temporarily because
 * historical contract tests and release checks still reference this layer.
 * Removal is deferred until those references are audited/migrated and the
 * dedicated V2 engines pass the full verification gate.
 *
 * See docs/LEGACY_PDF_PRINT_ENGINE_DEPRECATION.md.
 */
import { createPdfPrintRuntimeRequest, finalizePdfPrintRuntimeRequest } from './pdf-print-runtime.js';

export const PDF_PRINT_ADAPTER_VERSION = '1.0.0';

export function createPdfPrintAdapterRequest(input = {}) {
  const runtime = createPdfPrintRuntimeRequest(input);
  return Object.freeze({
    adapterVersion: PDF_PRINT_ADAPTER_VERSION,
    runtime,
    adapter: {
      kind: runtime.mode === 'pdf' ? 'pdf-binary' : 'print',
      provider: null,
      implementationRequired: true
    }
  });
}

export function attachPdfPrintArtifact(request, artifact, provider = null) {
  if (!artifact) throw new Error('PDF/Print artifact is required.');
  return finalizePdfPrintRuntimeRequest(request.runtime, { artifact, provider });
}

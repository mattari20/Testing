export const EDITOR_PREVIEW_LONG_CONTENT_EVIDENCE_VERSION='1.0.1';
export function createEditorPreviewLongContentEvidence(input={}) {
  const pages = Number(input.pages);
  const blocks = Number(input.blocks ?? 0);
  const fragments = Number(input.fragments);
  const validCounts = [pages, blocks, fragments].every(Number.isFinite)
    && [pages, blocks, fragments].every(Number.isInteger)
    && pages >= 1 && blocks >= 0 && fragments >= 0;
  const checks = {
    multiPage: validCounts && pages > 1,
    fragments: validCounts && fragments > blocks,
    continuity: input.continuity === 'passed'
  };
  return Object.freeze({
    version: EDITOR_PREVIEW_LONG_CONTENT_EVIDENCE_VERSION,
    status: Object.values(checks).every(Boolean) ? 'passed' : 'incomplete',
    checks
  });
}

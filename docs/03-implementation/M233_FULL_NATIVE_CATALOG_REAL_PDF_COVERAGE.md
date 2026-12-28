# M233 — Full Native V2 Catalog Real PDF Coverage

## Status

Implemented and registered in CV Workspace Validation. Acceptance is pending the exact-commit CI result.

## Scope

M233 expands real-browser native-template PDF coverage from the two representative templates in M232 to every HTML asset in the nine-entry native V2 catalog:

- T01 ATS
- T01 Simple
- T01 Modern
- T02 Professional
- T03 Professional
- T04 Modern Blue Corporate
- T05 Graphic/Web Designer
- T06 Graphic Designer
- T07 Store Manager/Incharge

Each test loads the actual native HTML/CSS asset in Chromium, verifies its declared template identity, waits for fonts, removes only unresolved demo image placeholders from the fixture, populates available native data-binding nodes, and submits the native root through the actual V2 mobile PDF adapter with pinned html2canvas and jsPDF.

## Assertions

For each catalog asset, the suite checks:

- Native template identity and A4 CSS page dimensions.
- Presence of native header/footer furniture.
- Real generated PDF status, MIME type, non-trivial bytes, and PDF signature.
- One actual PDF page object and one A4 MediaBox.
- Source native preview remains in place and temporary export staging is removed.

## Evidence boundary

M233 verifies one-page real PDF generation across all nine native HTML assets. It does not yet certify multi-page continuation behavior, per-template page-number/border capability combinations, desktop print parity, or pixel-level preview/PDF equivalence. Those remain open Phase 9 acceptance items.

## CI

Command: `npm run test:m233`

The suite is registered after M232 in the CV Workspace Validation workflow.

## Scope safety

No production template markup, semantic pagination authority, mobile PDF engine, desktop print engine, or legacy export files are changed by this test-only milestone. PR #191 remains unmerged.

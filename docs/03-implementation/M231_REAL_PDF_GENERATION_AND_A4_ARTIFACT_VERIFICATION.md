# M231 — CV Builder V2 Real PDF Generation and A4 Artifact Verification

## Status

Implementation and CI registration added. Acceptance remains **pending until the workflow passes on the exact commit and the generated-artifact assertions are reviewed**.

## Objective

Close the evidence gap left by M230: M230 exercises the V2 adapter in Chromium with a mocked PDF provider. M231 runs the same V2 mobile PDF adapter with the pinned browser distributions used by the builder:

- html2canvas 1.4.1
- jsPDF 2.5.1

The test does not replace either export engine and does not change semantic pagination ownership.

## Test design

File: `tests/m231-v2-real-pdf-generation.test.js`

The suite launches headless Chromium, loads the exact pinned package distributions from `node_modules`, injects the V2 mobile PDF adapter, builds decorated semantic-page fixtures, and invokes the actual export pipeline.

Two independent cases are exercised:

1. One semantic page produces one downloadable A4 PDF page.
2. Two semantic pages produce two downloadable A4 PDF pages in canonical order.

The test reads the downloaded PDF bytes and checks:

- PDF signature (`%PDF-`);
- non-trivial artifact size and PDF MIME metadata from the adapter;
- actual PDF page-object count, parsed from the generated PDF structure;
- one MediaBox per page;
- A4 dimensions in PDF points (approximately 595.28 × 841.89);
- semantic source preview remains intact;
- temporary export staging is removed.

The fixture includes template-style header, footer, border and page-number elements so the real rasterization path executes with page decorations present. The structural assertions do **not** claim pixel-perfect visual parity; screenshot comparison and template-catalog coverage remain separate acceptance work.

## CI

The CV Workspace Validation workflow installs Playwright plus exact html2canvas/jsPDF versions and runs:

- M230 — Chromium adapter/lifecycle integration with controlled provider stubs;
- M231 — real pinned browser libraries and generated PDF artifact inspection.

Command: `npm run test:m231`

## Acceptance boundaries

M231 is designed to prove real PDF generation and structural A4/page-count integrity. It does not by itself certify:

- pixel-level parity across every native template;
- every template's continuation header/footer behavior;
- all border/page-number capability combinations;
- cross-origin font/image availability in production hosting;
- desktop native print/PDF dialog output.

Those require representative-template visual evidence and parity checks before Phase 9 can be closed.

## Safety and scope

- V2 semantic pages remain the sole pagination authority.
- Mobile PDF remains html2canvas + jsPDF.
- Desktop print remains a separate browser-native iframe pipeline.
- No legacy export subsystem is deleted by this change.
- No CV Builder V1 implementation is changed.
- PR #191 remains open and must not be merged or deployed as part of this phase work.

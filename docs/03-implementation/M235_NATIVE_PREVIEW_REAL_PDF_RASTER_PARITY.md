# M235 — Native Preview to Real PDF Raster Visual Parity

## Status

Implemented and registered in CV Workspace Validation. Acceptance: **PASS** — all nine native template raster comparisons passed in full CV Workspace Validation run [#52281609086](https://github.com/mattari20/Testing/actions/runs/52281609086).

## Scope

M235 moves beyond PDF structure and page geometry to compare rendered pixels from the native template preview against the actual generated PDF.

For each of the nine native V2 template assets, the Chromium test:
1. Loads the real native template HTML and CSS.
2. Waits for browser fonts and populates deterministic identity/content fixtures.
3. Applies the same canonical A4 page surface dimensions used by the V2 mobile PDF adapter.
4. Captures the native preview page as PNG.
5. Generates a real PDF using html2canvas 1.4.1 and jsPDF 2.5.1.
6. Rasterizes the downloaded PDF with pinned pdfjs-dist 3.11.174.
7. Compares the preview and PDF raster dimensions, mean RGB absolute error, and ratio of pixels with large channel deviations.

Acceptance thresholds are:
- Identical raster dimensions.
- Mean RGB absolute error no greater than 16 (allowing for JPEG encoding and PDF rasterization).
- Pixels with a channel deviation above 32 no greater than 8%.

The test also checks real PDF signature/page count, source preview preservation, and staging cleanup.

## Fixture compatibility

The T01 Simple template contains CSS `color-mix()` values not supported by html2canvas 1.4.1. As in M233, only the affected fixture colors are overridden inline for browser export testing; production template markup and CSS are unchanged.

## Evidence boundary

M235 measures actual native-preview versus generated-PDF raster similarity for all nine templates. It does not claim browser-independent equivalence across every operating system, font installation, or cross-origin production asset. Desktop print receives structural and furniture parity coverage in M234; pixel-level desktop print/PDF comparison remains a separate acceptance item if the print browser can be captured reliably.

## CI

Command: `npm run test:m235`

## Scope safety

No template markup or production CSS is changed. No legacy export subsystem is removed. PR #191 remains unmerged.

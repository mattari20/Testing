# M234 — Multi-page Native Continuation and Page Decorations

## Status

Implemented and registered in CV Workspace Validation. Acceptance: **PASS** — all ten M234 tests passed in full CV Workspace Validation run [#52280754258](https://github.com/mattari20/Testing/actions/runs/52280754258).

## Scope

M234 exercises two-page native semantic composition for all nine native V2 template HTML assets. It extracts measured semantic blocks from each real native template, builds deterministic two-page fixtures without changing template markup, and composes each page using the native semantic fragment renderer.

For every template, the test sends the resulting page sequence through:
- The actual V2 mobile PDF adapter with pinned html2canvas 1.4.1 and jsPDF 2.5.1.
- The actual V2 desktop print adapter in Chromium with the print dialog intercepted for deterministic evidence.

Assertions verify two real PDF page objects and A4 MediaBoxes, both native template roots retained, template furniture preserved according to its native semantic placement (first-page-only furniture is not artificially repeated), source semantic blocks assigned once and in order, desktop print carries the same page furniture as the composed preview, and unsupported page numbers/borders are not injected.

## Decoration renderer

The native semantic fragment renderer now applies page-level decorations carried by each canonical page model:
- A border overlay is emitted only when the page declares `border.supported === true` and a positive width.
- A page number is emitted only when the page declares it visible, placement is valid, and the final page count exceeds one.
- Page numbers are placed in the declared header/footer region and expose an accessible “Page N of M” label.
- Template header/footer markup remains in the cloned native shell.
- Unsupported decoration descriptors produce no injected decoration nodes.

A focused browser test verifies supported border/page-number rendering on a multi-page model and suppresses page numbers for a single-page model.

## Evidence boundary

M234 verifies continuation composition and both export adapters using deterministic semantic fixtures derived from the native catalog. It does not claim pixel-level equivalence or prove that the current native catalog declares optional page-number/border support; undeclared capabilities remain disabled. Cross-origin production asset behavior and full screenshot/PDF raster comparison remain open.

## CI

Command: `npm run test:m234`

## Scope safety

No template markup or CSS assets are rewritten. No legacy export subsystem is removed. PR #191 remains unmerged.

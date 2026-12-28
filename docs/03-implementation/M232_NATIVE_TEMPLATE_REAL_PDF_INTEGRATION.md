# M232 — Native V2 Template Real PDF Integration

## Status

Added and registered in CV Workspace Validation. Acceptance is pending the exact-commit CI result.

## Scope

M232 extends M231 beyond synthetic page fixtures. It loads two actual native V2 template HTML assets in Chromium:

- T01 — Modern Minimalist CV Design
- T05 — Simple CV Graphic/Web Designer

For each template, the test:
1. Loads the native template HTML and its embedded template CSS in Chromium.
2. Verifies the expected native template root and template identity.
3. Waits for browser font readiness.
4. Removes only unbound profile-photo fixture placeholders so missing demo image URLs do not invalidate export.
5. Clones the real template root into a one-page canonical PDF consumer view.
6. Runs the actual V2 mobile PDF adapter with the real pinned html2canvas 1.4.1 and jsPDF 2.5.1 distributions.
7. Downloads and inspects the generated PDF bytes.

Assertions cover native A4 CSS geometry, visible template header content, actual PDF signature, one parsed PDF page object, one A4 MediaBox and staging cleanup.

## Evidence boundary

M232 verifies that real native template DOM/CSS can pass through the actual PDF pipeline and produce structurally valid A4 PDF output. It is not a full pixel-diff suite, does not test all nine native templates, and does not certify continuation-page furniture or every supported decoration capability. Those remain open.

## CI

Command: `npm run test:m232`

The suite is registered after M231 in `.github/workflows/cv-workspace-validation.yml`.

## Scope safety

No changes to the semantic pagination authority, desktop print engine, or legacy export files. No CV Builder V1 code is changed. PR #191 remains unmerged.

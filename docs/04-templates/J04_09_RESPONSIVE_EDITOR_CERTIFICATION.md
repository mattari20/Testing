# J04.09 — Responsive Editor Certification

**Date:** 2026-12-24  
**Target:** Production `builder.html` editor

## Scope
A dedicated Playwright suite validates the existing responsive editor without changing its layout or visual design.

## Browser coverage
The test opens the production builder page and checks these viewport widths:
- 360px and 390px — compact/mobile phone
- 760px — mobile breakpoint boundary
- 768px — just above mobile tab breakpoint
- 1000px — tablet/single-column boundary
- 1440px — desktop two-column layout

## Assertions
- No horizontal document overflow at the tested widths.
- Expected responsive editor column count at each breakpoint.
- Mobile Edit/Preview tabs appear only at and below the configured 760px breakpoint.
- Mobile Edit and Preview controls switch the visible panel correctly.
- Preview page fits within its stage on mobile.
- Existing CV edits survive resizing between mobile and desktop.
- Form and preview return to the desktop two-column presentation at 1440px.

## Evidence boundary
This is real-browser responsive interaction and geometry evidence for the tested breakpoints. It does not certify every browser/device combination, operating-system text scaling, or physical print output. No editor CSS, template HTML, or CV data schema is changed.

## Acceptance
Mark VERIFIED only after the complete CV Workspace Validation workflow passes on the exact PR head.

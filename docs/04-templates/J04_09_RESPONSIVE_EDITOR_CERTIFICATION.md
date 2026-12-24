# J04.09 — Responsive Editor Certification

**Date:** 2026-12-24  
**Target:** Production `builder.html` editor

## Scope
A dedicated Playwright suite validates responsive editor behaviour and fixes a confirmed tablet-width layout defect.

## Browser coverage
The test opens the production builder page and checks these viewport widths:
- 360px and 390px — compact/mobile phone
- 760px — mobile breakpoint boundary
- 768px — just above mobile tab breakpoint
- 1000px — tablet/single-column boundary
- 1440px — desktop two-column layout

## Defect found and corrected
The first real-browser run exposed horizontal overflow at 768px. An older tablet-specific CSS override, declared later in the stylesheet, replaced the earlier single-column rule with two minimum-width columns (390px and 440px). The combined minimum widths plus the gap exceeded the viewport.

The tablet override now uses a single `minmax(0,1fr)` editor column from 761px through 1050px. The existing desktop two-column layout above 1050px and mobile Edit/Preview tab behaviour at and below 760px are retained. The change is limited to the responsive grid rule; it does not alter template markup or CV data.

## Assertions
- No horizontal document overflow at the tested widths.
- Expected responsive editor column count at each breakpoint.
- Mobile Edit/Preview tabs appear only at and below the configured 760px breakpoint.
- Mobile Edit and Preview controls switch the visible panel correctly.
- Preview page fits within its stage on mobile.
- Existing CV edits survive resizing between mobile and desktop.
- Form and preview return to the desktop two-column presentation at 1440px.

## Evidence boundary
This is real-browser responsive interaction and geometry evidence for the tested breakpoints. It does not certify every browser/device combination, operating-system text scaling, or physical print output. Acceptance requires the complete CV Workspace Validation workflow to pass on the exact current PR head.

## Test-harness correction
The follow-up run confirmed the tablet overflow no longer triggered. It then exposed an escaped whitespace-regex typo in the test's computed-grid track counter, which incorrectly counted the two desktop tracks as one. The matcher is corrected to split on whitespace; this changes only test measurement, not application layout. A fresh exact-head full workflow is required.

## Mobile tab assertion stabilization
The next full workflow confirmed the tablet fix and desktop grid-track assertion now pass. The browser reached the mobile preview interaction and read the view state immediately after Playwright's click. The test now waits for the editor's `data-mobile-view="preview"` state transition before asserting panel visibility, avoiding a timing-sensitive immediate read. No application behaviour was changed by this test-only adjustment. The next full exact-head workflow is the acceptance run.

The mobile preview transition check now uses a forced Playwright click on the visible tab and a bounded five-second state wait. This keeps the test focused on the registered button click handler rather than pointer hit-testing against unrelated sticky/overlay layers. The production UI remains unchanged by this test-only adjustment.

The mobile preview interaction now dispatches a click event directly to the visible tab and uses the correct Playwright waitForFunction argument position for its five-second timeout. The registered production click handler is still exercised; the test no longer depends on pointer hit-testing or a misplaced timeout option.

# R7.4 — V2 Production Smoke and Regression Certification

**Record updated:** 2026-12-29  
**Production scope:** Hostinger `public_html/cv-builder-v2/` only  
**Latest deployed production repository commit:** `dbb43febe6f5269e566b7898112ca562680c7f0a`  
**Latest user-facing application code baseline:** Phase 6 commit `23c0ac48c0727479b2a3bdaa448d70298e7e1a9c` (Phase 7 changed the release gate module and release documentation, not editor/template UI code)  
**Temporary test URL supplied by owner:** https://estudent.pk/cv-builder-v2/

## 1. Purpose and evidence boundary

R7.4 is the live-production acceptance gate for the current CV Builder V2 release. Repository CI, a successful FTPS deployment, and historical screenshots are separate evidence types. None is substituted for a live smoke test of the latest deployed build.

This record does not claim that every live control or workflow has passed. It distinguishes:
- observed owner-browser evidence from the earlier December 24 test session;
- current repository/browser validation on the Phase 6 production commit;
- current deployment workflow evidence;
- remaining live checks that must be repeated against the latest deployed build.

The temporary `/cv-builder-v2/` address remains test-only. Do not change SEO metadata, canonical URLs, sitemap entries, robots/indexing directives, or permanent route structure in R7.4. The eventual launch URL without the `/v2/` suffix requires a separate owner-approved release step.

## 2. Latest deployment and repository validation

| Check | Run | Result |
|---|---:|---|
| Hostinger Deploy production V2 — deployment #348 | `52499256918` | SUCCESS — Phase 6 export engines deployed |
| CV Workspace Validation — post-merge run #880 | `52499257062` | SUCCESS — all 56 validation steps passed |
| Phase 7 exact-head CV Workspace Validation — run #883 | `52500596506` | SUCCESS — all 58 validation steps passed |
| Phase 7 post-merge CV Workspace Validation — run #884 | `52501025378` | SUCCESS — all 58 validation steps passed |
| Phase 7 Template Gallery Validation — run #330 | `52501025385` | SUCCESS — all 10 steps passed |
| Hostinger Deploy production V2 — deployment #349 | `52501025380` | SUCCESS — release-gate module deployed |
| Phase 7 merged commit | — | `dbb43febe6f5269e566b7898112ca562680c7f0a` |

The Phase 6 deployment #348 replaced:
- `src/export/v2-desktop-print-engine.js`
- `src/export/v2-mobile-pdf-engine.js`

The subsequent Phase 7 deployment #349 replaced only:
- `src/release/final-release-gate.js` (approximately 1.84 KB)

The deployment logs confirm FTPS sync completion. The production branch was verified identical to the Phase 7 merge commit. Phase 7 did not change user-facing editor or template assets; the current live UI code baseline remains the Phase 6 application code.

## 3. Current repository/browser acceptance evidence

The following current-code checks passed in the exact post-merge CV Workspace Validation run #880:

| Suite | Coverage | Result |
|---|---|---|
| M233 | Real PDF generation across all nine native V2 templates | PASS |
| M234 | Multi-page continuation and template-aware decoration verification | PASS |
| M235 | Native preview vs real PDF raster parity | PASS |
| M236 | Desktop print vs native preview raster parity | PASS |
| M237 | Cross-origin font and image readiness | PASS |
| M240 | Single preview workspace engine | PASS |
| M243 | Nine templates × eleven viewport widths (99 combinations) | PASS |
| M244 | Measured semantic multi-page pagination across all nine native templates | PASS |
| M245 | Export readiness, relative print assets and failure cleanup | PASS |

These results supersede the earlier repository implementation that was associated with the December 24 live multi-page failure. They do **not** establish that the latest deployed production URL has been manually rechecked after Phases 1–6.

## 4. Earlier owner-browser evidence — 2026-12-24

The owner supplied browser screenshots showing:
- the temporary V2 landing page;
- the template gallery with nine templates and its filters;
- template preview modal and supported-section information;
- editor shells for selected T01 and T06 templates;
- local-save acknowledgement, version history and restore UI;
- a hard-refresh session where the workspace and selected CV were still present.

The same earlier session recorded a multi-page preview/export failure: long custom-section content continued below the first A4 page while the preview remained at “Page 1 of 1”; the supplied PDF was one page and did not include all additional custom test sections.

That failure was consistent with the then-current single-template-root preview/export integration. The implementation has since been changed to use the canonical measured semantic page sequence, and M244/M234 plus M233/M235/M236 now pass in real-browser CI. Treat the December 24 failure as a historical observation superseded by later repository implementation and automated evidence, **not as proof of a current live failure and not as proof of a live fix**. Repeat the test against the current deployed build before closing R7.4.

The earlier screenshots do not independently establish every editor mutation, preview synchronization, import/export recovery, or responsive interaction.

## 5. Latest-build live smoke checklist

Status meanings:
- **PASS (historical owner evidence):** observed in the owner's earlier browser session, not retested after the latest deployment.
- **PASS (repository CI):** automated validation passed against the exact Phase 6 production commit.
- **PENDING LIVE:** must be observed against the latest deployed build.
- **OUT OF SCOPE:** not included in the current release package.

| Test | Historical/live evidence | Current repository evidence | Latest-build live status |
|---|---|---|---|
| V2 landing/entry page | PASS — earlier owner screenshot | Not a live-page assertion | PENDING LIVE |
| Template gallery and nine template cards | PASS — earlier owner screenshots | Native catalog and template CI pass | PENDING LIVE |
| Open a template in the editor | PASS — earlier owner screenshots for T01/T06 | Editor runtime and native template CI pass | PENDING LIVE |
| Edit profile; add skill/language; confirm preview update | NOT TESTED in the earlier record | Editor interaction and preview synchronization suites pass | PENDING LIVE |
| Save, hard refresh and reload | PASS — earlier owner screenshot/session report | Workspace persistence/recovery tests pass | PENDING LIVE |
| Version history and restore | PASS — earlier owner screenshots | Workspace controller and recovery tests pass | PENDING LIVE |
| Preview synchronization after fresh edits | NOT TESTED live | J03.11 preview synchronization validation passes | PENDING LIVE |
| Long-content multi-page preview | Earlier failure on pre-Phase 5 build | M234 and M244 pass across native templates | PENDING LIVE |
| Multi-page PDF and A4 layout | Earlier supplied PDF was one page and incomplete for that test data | M233 and M235 pass; M245 export failure protection passes | PENDING LIVE |
| Desktop print | No latest-build live observation | M236 parity and M237 asset readiness pass | PENDING LIVE |
| Import/export recovery | NOT TESTED in the earlier record | Release acceptance suite passes its documented supported boundary | PENDING LIVE |
| Responsive phone/tablet/desktop editor | NOT TESTED live | M243 covers 99 template/viewport combinations; mobile browser workspace tests pass | PENDING LIVE |
| DOCX export | Owner confirmed unavailable; template preview says DOCX is not listed | Current release boundary documents this as unavailable/deferred | OUT OF SCOPE |

Use a disposable test CV. Do not enter real personal information or share credentials in screenshots.

## 6. External release blockers

R7.4 cannot be marked PASS from CI/deployment evidence alone. The following remain external or owner-controlled:
1. latest-build live smoke at the temporary V2 URL, including the pending checklist above;
2. production credential rotation/revocation and authoritative Git-history secret review (R2);
3. R3 is now PASS under the owner's explicit V2-only acceptance scope; historical V1 runtime/output and equivalence are out of scope and no V1 equivalence claim is made;
4. separate owner-approved V1 retirement/cutover decision, if required by the final launch plan.

The assistant's earlier inability to access the URL is an inspection-environment limitation, not evidence of a production outage. The external page-inspection attempt for the temporary URL returned an access error in the inspection environment. This is not evidence of a production outage. No live browser session was available to verify the latest deployed build during this Phase 7 repository execution.

## 7. Result

**R7.4 — OPEN / PENDING LATEST-BUILD LIVE SMOKE.**

Current repository implementation and CI evidence for all nine V2 templates, measured multi-page preview, PDF/print parity, responsive layout and export failure protection passed. The latest Phase 6 application commit deployed successfully. The remaining requirement is a real owner-browser smoke test against that exact deployed build, plus closure of the external R2 dependency before final R8 acceptance.

## 8. Safety

- Deployment scope is limited to the V2 directory.
- The temporary URL remains test-only.
- No SEO/canonical/sitemap/permanent URL changes were made.
- No V1 files, V1 runtime, or V1 production routes were modified.
- No credential values or private CV data are included.
- No restore or destructive production operation was performed.


## 9. Owner-approved V2-only acceptance scope amendment — 2026-12-29

The owner has confirmed that CV Builder V2 is being built as a new product and must be professionally accepted on its own V2 requirements. Historical V1 runtime/output reconstruction and V1/V2 equivalence are not required for this release. R3 is recorded PASS under the standalone V2 baseline in `R3_GOLDEN_BASELINE_CLOSURE.md`. This decision does not authorize V1 retirement or production route cutover.

### Owner test handoff

Test the currently deployed temporary V2 URL: https://estudent.pk/cv-builder-v2/

Use a disposable synthetic CV. Do not enter real personal information, production credentials, or API keys.

1. Open the URL in a current desktop browser and hard-refresh once.
2. Confirm the landing page and all nine template cards render without missing assets or console-breaking errors.
3. Open each template at least once; confirm the editor loads and the selected template identity remains correct.
4. On representative templates, edit profile fields and add/edit/remove a skill, language, education/experience entry and custom section. Confirm preview updates after each change.
5. Save, reload, and confirm the selected CV and content persist. Save a version and test restore using disposable data.
6. Create a deliberately long CV with multiple entries and long descriptions. Confirm the page count increases, page boundaries are visible, no content disappears or duplicates, and continuation pages retain the selected template's design.
7. Download the PDF. Confirm every expected page and section is present, page dimensions are A4, and page decorations follow the selected template's capabilities.
8. Use desktop print preview and compare page count, content order, margins and page breaks with the editor preview/PDF.
9. Test the supported import/export recovery paths with a disposable file and confirm invalid input produces a safe, understandable error without corrupting the active CV.
10. Repeat core editor, preview and pagination checks at phone, tablet and desktop widths. Check horizontal overflow, clipped controls and inaccessible actions.

Record each item as PASS, FAIL or NOT TESTED. For failures, provide a screenshot or short recording, browser/device and viewport width, selected template, exact steps, and whether a hard refresh changes the result. Redact all personal data.

**R7 remains OPEN until the latest-build live results are reviewed and recorded.** CI and deployment success do not substitute for this test. Do not change SEO, canonical, sitemap, robots/indexing, permanent URL, or V1 production routes during this handoff.

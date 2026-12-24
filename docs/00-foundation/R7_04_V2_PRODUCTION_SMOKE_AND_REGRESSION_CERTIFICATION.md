# R7.4 — V2 Production Smoke and Regression Certification

**Date:** 2026-12-24  
**Target:** Hostinger `public_html/cv-builder-v2/` only  
**Temporary production test URL supplied by owner:** https://estudent.pk/cv-builder-v2/  
**URL policy:** This is a temporary testing address. Do not change SEO settings, canonical URLs, sitemap entries, indexing directives, or permanent URL structure as part of R7.4. The eventual launch URL without the `/v2/` suffix is a separate, owner-approved release task.  
**Release commit under verification:** `b49e49acf61d8dc8d69c5ded58c4f84474ce02a6`

## 1. Scope

This checkpoint verifies the deployed CV Builder V2 release at the production boundary. It is limited to V2 entry pages, template gallery, editor, save/load, preview, pagination/long content, print/PDF, DOCX export boundary, and import/export behaviour.

No application code or SEO configuration is changed by this documentation checkpoint.

## 2. Deployment evidence

The R7.3 documentation merge commit `b49e49acf61d8dc8d69c5ded58c4f84474ce02a6` triggered the existing V2 deployment workflow.

| Check | Run | Result |
|---|---:|---|
| Hostinger Deploy production V2 | `51560782835` | SUCCESS |
| CV Workspace Validation | `51560782780` | SUCCESS |
| Template Gallery Validation | `51560782744` | SUCCESS |

The deployment job completed successfully, including the FTPS deployment step. The documentation-only commit does not change V2 application assets; the deployment confirms the configured deployment workflow completed for this release commit.

## 3. Repository regression coverage

- CV Workspace Validation run `51560283600` — SUCCESS on PR #173 exact head.
- Post-merge CV Workspace Validation run `51560782780` — SUCCESS.
- Post-merge Template Gallery Validation run `51560782744` — SUCCESS.
- R7.4 documentation PR #174 was merged as commit `c078ed725dd0a08a3b917da790f7fd59e7a1a05a`; exact-head CV Workspace Validation run `51561017179` — SUCCESS.

## 4. Production browser access attempt

The owner supplied the temporary V2 URL: https://estudent.pk/cv-builder-v2/

An attempt to open that exact URL through the available browser retrieval failed with an internal access error. A direct HTTP request from the available execution environment also failed before an HTTP response was received because the environment could not resolve `estudent.pk` (DNS name-resolution failure). These are limitations of the test environment; they do not establish that the website itself is down or broken.

Public search results surfaced the separate `/cv-builder/` page. That page is not treated as a substitute for the supplied temporary `/cv-builder-v2/` URL, and no V2 behaviour is inferred from it.

## 5. Production smoke-test checklist

A browser session that can access the exact temporary V2 URL must be observed before assigning pass/fail results.

| Test | Expected result | Status |
|---|---|---|
| V2 landing/entry page loads | No server error, blank screen, or broken assets | BLOCKED — exact URL inaccessible from current test environment |
| Template gallery loads | Current template cards and previews render | NOT TESTED |
| Open a template in the editor | Editor initializes with the selected template | NOT TESTED |
| Edit profile and add a skill/language | Controls respond and content appears in preview | NOT TESTED |
| Save and reload | Saved CV remains available after reload | NOT TESTED |
| Preview synchronization | Preview reflects the latest editor changes | NOT TESTED |
| Long-content / multi-page CV | Content flows through pages without clipping or missing sections | NOT TESTED |
| Print / PDF export | A4 output is generated and page layout is usable | NOT TESTED |
| DOCX export | Export path behaves according to the documented runtime boundary | NOT TESTED |
| Import/export recovery | Supported export can be downloaded and re-imported without data loss | NOT TESTED |
| Responsive layout | Phone, tablet and desktop layouts remain usable | NOT TESTED |

Use a disposable test CV and avoid entering real personal information during smoke testing.

## 6. Evidence boundary and result

**R7.4 — PARTIAL / BLOCKED ON LIVE BROWSER OBSERVATION.**

The deployment and repository validation workflows passed for the recorded release. The supplied temporary URL is documented, but the available browser and HTTP execution environments could not access it. Consequently, no live production functionality is marked PASS or FAIL. The access-tool failure must not be misreported as a production outage.

To close R7.4, run the checklist in a browser session with access to the supplied URL and record the timestamp and observed result for each row, with screenshots for any failure or material observation.

## 7. Safety and URL governance

- Scope is limited to `public_html/cv-builder-v2/`.
- The supplied `/cv-builder-v2/` URL is temporary and test-only.
- Do not alter SEO metadata, canonical URLs, sitemap entries, robots/indexing directives, or permanent routes in this task.
- The future launch URL without `/v2/` requires a separate explicit release step and owner approval.
- No live application files were manually edited during this checkpoint.
- No restore or destructive operation was performed.
- No secrets or personal CV data are included.

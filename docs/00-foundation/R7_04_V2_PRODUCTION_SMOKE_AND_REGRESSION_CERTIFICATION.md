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

The assistant's browser retrieval and direct HTTP request failed in its own execution environment (internal access error and DNS name-resolution failure). These failures were environment-specific and did not establish a production outage.

The owner then supplied a browser screenshot showing the exact temporary URL in the address bar and the live V2 landing page rendered successfully. The screenshot visibly confirms the V2 page header, Browse Templates navigation, main hero content, Create My CV and Browse All Templates controls, feature cards, and How it works section. This is owner-provided visual evidence for the landing-page load only; it does not independently certify navigation actions or downstream editor functions.

## 5. Production smoke-test checklist

A browser session that can access the exact temporary V2 URL must be observed before assigning pass/fail results.

| Test | Expected result | Status |
|---|---|---|
| V2 landing/entry page loads | No server error, blank screen, or broken assets | PASS — owner-provided browser screenshot shows the exact temporary URL and rendered landing page |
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

**R7.4 — PARTIAL.**

The V2 landing/entry page is confirmed PASS from the owner's screenshot of the exact temporary URL. The assistant's earlier access failure was limited to its own execution environment and is not evidence of a production outage. The remaining gallery, editor, save/reload, preview, long-content, export/import, and responsive checks are still NOT TESTED in this evidence record.

To continue R7.4, observe the remaining checklist items in the owner's browser session and record their outcomes.

## 7. Safety and URL governance

- Scope is limited to `public_html/cv-builder-v2/`.
- The supplied `/cv-builder-v2/` URL is temporary and test-only.
- Do not alter SEO metadata, canonical URLs, sitemap entries, robots/indexing directives, or permanent routes in this task.
- The future launch URL without `/v2/` requires a separate explicit release step and owner approval.
- No live application files were manually edited during this checkpoint.
- No restore or destructive operation was performed.
- No secrets or personal CV data are included.

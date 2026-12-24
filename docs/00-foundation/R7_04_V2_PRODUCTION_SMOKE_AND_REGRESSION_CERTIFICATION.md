# R7.4 — V2 Production Smoke and Regression Certification

**Date:** 2026-12-24  
**Target:** Hostinger `public_html/cv-builder-v2/` only  
**Release commit under verification:** `b49e49acf61d8dc8d69c5ded58c4f84474ce02a6`

## 1. Scope

This checkpoint verifies the deployed CV Builder V2 release at the production boundary. It is limited to V2 entry pages, template gallery, editor, save/load, preview, pagination/long content, print/PDF, DOCX export boundary, and import/export behaviour.

No application code is changed by this documentation checkpoint.

## 2. Deployment evidence

The R7.3 documentation merge commit `b49e49acf61d8dc8d69c5ded58c4f84474ce02a6` triggered the existing V2 deployment workflow.

| Check | Run | Result |
|---|---:|---|
| Hostinger Deploy production V2 | `51560782835` | SUCCESS |
| CV Workspace Validation | `51560782780` | SUCCESS |
| Template Gallery Validation | `51560782744` | SUCCESS |

The deployment job completed successfully, including the FTPS deployment step. The documentation-only commit does not change V2 application assets; the deployment confirms the configured deployment workflow completed for this release commit.

## 3. Repository regression coverage

The preceding exact-head PR validation for the R7.3 evidence update passed:

- CV Workspace Validation run `51560283600` — SUCCESS on PR head `c22a6d32cb12ab376b58b2a7a71ba687d3e5e603`.

The post-merge CV Workspace Validation run `51560782780` and Template Gallery Validation run `51560782744` both completed SUCCESS on the release commit.

## 4. Production smoke-test checklist

A production browser session must be observed against the exact V2 public URL after the successful deployment. Record the exact URL and test timestamp, but do not include user credentials or private data.

| Test | Expected result | Status |
|---|---|---|
| V2 landing/entry page loads | No server error, blank screen, or broken assets | PENDING |
| Template gallery loads | Current template cards and previews render | PENDING |
| Open a template in the editor | Editor initializes with the selected template | PENDING |
| Edit profile and add a skill/language | Controls respond and content appears in preview | PENDING |
| Save and reload | Saved CV remains available after reload | PENDING |
| Preview synchronization | Preview reflects the latest editor changes | PENDING |
| Long-content / multi-page CV | Content flows through pages without clipping or missing sections | PENDING |
| Print / PDF export | A4 output is generated and page layout is usable | PENDING |
| DOCX export | Export path behaves according to the documented runtime boundary | PENDING |
| Import/export recovery | Supported export can be downloaded and re-imported without data loss | PENDING |
| Responsive layout | Phone, tablet and desktop layouts remain usable | PENDING |

Use a disposable test CV and avoid entering real personal information during smoke testing.

## 5. Evidence boundary and result

**R7.4 — PARTIAL.**

The V2 deployment workflow completed successfully for the recorded commit. Post-merge CV Workspace Validation and Template Gallery Validation both completed SUCCESS. The remaining R7.4 acceptance item is a live production browser smoke test against the deployed V2 URL.

A successful deployment workflow is not a substitute for a manual production browser smoke test. The production URL and observed test results have not yet been supplied or independently confirmed in this checkpoint. No claim is made that all live production behaviours have passed.

To close R7.4, record the production URL, timestamp, and pass/fail result for each checklist row, with screenshots or other evidence for any failure or material observation.

## 6. Safety

- Scope is limited to `public_html/cv-builder-v2/`.
- No live application files were manually edited during this checkpoint.
- No restore or destructive operation was performed.
- No secrets or personal CV data are included.

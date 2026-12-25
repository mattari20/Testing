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

The owner supplied browser screenshots showing the exact temporary URL and the V2 landing page rendered successfully. Further screenshots show `/templates.html` with 9 listed templates, search and career-level/industry/style filters, template cards and Preview/Build Online controls; a template preview modal with sample CV content and supported-section list; and `/builder.html?template=t01-modern-minimalist-cv-design_simple` and `/builder.html?template=t06-professional-cv-graphic-designer_modern` with the editor shell, workspace entries, version history, editor controls and live A4 preview. These screenshots establish that those pages and views rendered in the owner's browser. They do not independently prove that each control, persistence operation, export or responsive breakpoint functions correctly.

## 5. Production smoke-test checklist

A browser session that can access the exact temporary V2 URL must be observed before assigning pass/fail results.

| Test | Expected result | Status |
|---|---|---|
| V2 landing/entry page loads | No server error, blank screen, or broken assets | PASS — owner-provided browser screenshot shows the exact temporary URL and rendered landing page |
| Template gallery loads | Current template cards and previews render | PASS — owner screenshots show 9 templates, filters, cards and Preview/Build Online controls |
| Open a template in the editor | Editor initializes with the selected template | PASS — owner screenshots show T01 and T06 editor pages with the selected template and A4 preview |
| Template preview modal | Preview opens with sample content and supported-section information | PASS — owner screenshot shows the preview modal and section list |
| Edit profile and add a skill/language | Controls respond and content appears in preview | NOT TESTED |
| Save CV action | Editor reports a local save | PASS — owner screenshot shows “CV saved locally.” This confirms the local save acknowledgement, not persistence after a browser reload |
| Version history | Saved versions are listed and can be selected for restore | PASS — owner screenshot shows four timestamped versions and Restore controls |
| Restore confirmation and recovery safety | Restore warns that current editor state will be preserved as a recovery version | PASS — owner screenshot shows the confirmation prompt explicitly describing recovery preservation |
| Restore completion | Selected prior version is restored and prior editor state remains in history | PASS — owner screenshot shows “Previous CV version restored. Your previous editor state was preserved in history.” |
| Save and reload | Saved CV remains available after a full browser reload | PASS — owner reports performing a hard refresh; screenshot after reload shows the T06 template still selected, both workspace CV entries, version history count, populated editor/profile photo and rendered A4 preview. This confirms the saved workspace state was retained through the hard refresh in the same browser profile |
| Preview synchronization | Preview reflects the latest editor changes | NOT TESTED |
| Long-content / multi-page CV | Content flows through multiple A4 pages without clipping or missing sections | FAIL — owner supplied two screenshots after scrolling both editor and preview panes to their ends. Preview still reports “Page 1 of 1” while custom-section content continues below the first-page layout; no second page is generated or available in navigation |
| Print / PDF export | A4 output is generated and page layout is usable | PASS — owner supplied the exported PDF; the attachment opens and contains one rendered page with the selected template styling, profile photo, and CV sections (contact, personal information, skills, languages, objective, education and experience). The file is one page. Minor content/data presentation anomalies visible in the supplied CV (e.g. “NationalityPakistani”, “Gitub”, and a reversed-looking experience date range) are recorded as CV content/data quality observations, not attributed to PDF export without a separate editor-vs-PDF comparison |
| DOCX export | Export path behaves according to the documented runtime boundary | NOT AVAILABLE / OUT OF SCOPE — template preview explicitly says “DOCX: Not listed”; owner confirms DOCX export is not available yet. Do not treat this as a regression or failed test; retest when DOCX is implemented and included in scope |
| Import/export recovery | Supported export can be downloaded and re-imported without data loss | NOT TESTED |
| Responsive layout | Phone, tablet and desktop layouts remain usable | NOT TESTED |

Use a disposable test CV and avoid entering real personal information during smoke testing.

## 6. Multi-page preview failure and source diagnosis

### Live evidence

The owner supplied two screenshots after scrolling both the editor and preview panes fully to their ends. The preview remains labelled “Page 1 of 1”, while custom sections and their fields continue beyond the first A4 page content. No second page is present in the page selector. This confirms a live multi-page preview failure, not merely a scroll-position issue.

### Source-level diagnosis

Inspection of the release branch source shows the live editor preview path in `src/ui/editor-live-preview-runtime.js` calls `renderNativeTemplateSource(...)`, wraps the returned single `rendered.root` in one `.v2-preview-stage`, and replaces the preview root with that single stage. This path does not call the existing content extraction/pagination/multi-page mounting pipeline (including `editor-preview-content-runtime-v2.js` / `editor-preview-fragment-runtime.js`).

The page counter in `builder.html` counts elements carrying `[data-page-number]`; if none exist, it assigns page number 1 to the single `[data-v2-template-root]`. Therefore the observed “Page 1 of 1” is consistent with the current live integration rendering a single template root rather than generating multiple page elements.

This is a source-level diagnosis consistent with the live screenshots. A code repair and real-browser regression test are required; no source code was changed as part of this documentation update.

### Export-path confirmation

The `builder.html` Export PDF handler independently confirms the same defect boundary: it selects only the first `[data-v2-template-root]`, clones that one fixed-height root, copies its inline template styles, and opens a print window containing that single clone. It does not construct or export a multi-page layout result. The selected T06 template root itself declares `height:297mm` and `overflow:hidden`. Therefore the current export path can clip overflow content rather than reliably creating additional CV pages. The user-supplied exported PDF was inspected directly: it contains exactly one page (`1 / 1`). Its extracted content includes the original sample CV sections but does not include the additional custom test sections visible in the editor. This confirms the current PDF export is not preserving the complete edited document in the supplied test case. The PDF page image and text extraction are retained as conversation evidence (FileCite: `turn196file0`).

## 7. Evidence boundary and result

**R7.4 — PARTIAL.**

The V2 landing page, template gallery rendering, template preview modal, and editor page rendering are confirmed PASS from the owner's screenshots. The assistant's earlier access failure was limited to its own execution environment and is not evidence of a production outage. Local save acknowledgement, version-history listing, restore confirmation and restore completion are confirmed PASS from the owner's screenshots. Preview synchronization under new edits, long-content pagination, import/export recovery, and responsive checks remain NOT TESTED. The exported PDF file itself has now been supplied and inspected; its one-page output and core visual rendering are confirmed. DOCX is not currently available and is recorded as out of scope until implementation.

To continue R7.4, observe the remaining checklist items in the owner's browser session and record their outcomes.

## 7. Safety and URL governance

- Scope is limited to `public_html/cv-builder-v2/`.
- The supplied `/cv-builder-v2/` URL is temporary and test-only.
- Do not alter SEO metadata, canonical URLs, sitemap entries, robots/indexing directives, or permanent routes in this task.
- The future launch URL without `/v2/` requires a separate explicit release step and owner approval.
- No live application files were manually edited during this checkpoint.
- No restore or destructive operation was performed.
- No secrets or personal CV data are included.

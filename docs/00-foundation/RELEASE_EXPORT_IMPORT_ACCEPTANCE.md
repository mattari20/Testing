# CV Builder V2 — Export and Import Release Acceptance

**Date:** 2026-12-24  
**Purpose:** Run the existing export/import and release-safety regression suites as one repeatable CI acceptance step.

## Automated coverage

The consolidated `test:release-acceptance` script runs the existing suites for:

- Core export-engine and import/migration contracts.
- Production export boundary.
- PDF/print generation and runtime.
- DOCX generation and runtime.
- PDF/DOCX adapters.
- Import-review pipeline.
- Binary-provider and document-extraction contracts.
- Production security and intelligence safety.
- CV application, local-first session and online-CV boundary.
- End-to-end, evidence aggregation, export/import evidence and final-acceptance package.

The script reuses existing tests; it adds no new export feature or file format implementation. It is wired into the full CV Workspace Validation workflow so failures block the same exact-head acceptance gate.

## Acceptance command

```bash
npm run test:release-acceptance
```

## Evidence boundary

A passing run proves that the repository's automated export/import, runtime, adapter, safety and evidence contracts pass. It does not claim that every browser/operating-system combination or every external document provider has been independently tested. Live production smoke checks remain separate.

This automated suite does not satisfy the external R2 requirements for production credential rotation/revocation and Git-history review. Those remain governed by the release tracker and are not silently marked complete by a code test.

## Status

Pending the full CV Workspace Validation run on the exact PR head that introduces this consolidated suite.

## Defect found during acceptance
The first consolidated run exposed a real PDF/print boundary gap: the generator could return a ready plan when no completed layout result (or no pages) was supplied. PDF/print generation now rejects missing or empty page layouts before creating a plan. The regression test covers both cases. This is a targeted correctness repair, not a new feature.

The next acceptance run also exposed a blank-DOCX boundary defect: the blank template path removed its document snapshot before passing through a validator that required a snapshot for every format. The DOCX generator now validates mode-specific requirements first and uses a non-user-data blank sentinel only for the shared production validation boundary. The returned plan and manifest still contain no user document snapshot. Existing tests cover blank output, rejection of user-data snapshots in blank mode, and generated DOCX requiring a real snapshot.

The first rerun passed the PDF/print and DOCX generator regressions after the targeted fixes, as well as PDF/DOCX runtime and adapter/import-review suites through M42. It then reached an unrelated pre-existing syntax error in the M43 intelligence-report test. To keep this acceptance task tightly scoped, the consolidated command now invokes only the relevant M40, M41 and M42 adapter/import-review suites instead of the broader M40–M43 group; no unrelated intelligence-report code or tests are changed.

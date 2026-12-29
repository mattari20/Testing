# R3 — CV Builder V2 Standalone Acceptance Closure

**Owner-approved scope decision:** 2026-12-29  
**Scope:** CV Builder V2 as a newly built, independently accepted product  
**Status:** PASS — V2-native baseline and automated evidence accepted; live production smoke remains under R7.

## 1. Acceptance decision

The project owner has explicitly directed that the current release be assessed as a new CV Builder V2 product. Historical CV Builder V1 runtime output, V1/V2 visual equivalence, and reconstruction of unavailable V1 artifacts are not acceptance requirements for this V2 release.

This is a scope disposition, not a claim that V2 matches V1. No historical equivalence or V1 regression-free claim is made. V1 retirement, deletion, route cutover, or other V1 production changes are not authorized by this decision.

## 2. V2 acceptance baseline

The V2 baseline is defined by the current product requirements, nine native V2 templates, the sanitized synthetic fixture set, and the V2-native runtime/export contracts.

Fixture source:

`tests/fixtures/golden-baseline/synthetic-fixture-set.json`

The fixture covers:
- A — Minimal CV
- B — Complete CV
- C — Long CV
- D — Visibility Matrix
- E — Theme Matrix
- F — Template Matrix
- G — Mobile Preview
- H — Desktop Preview
- I — Export

The baseline contains synthetic data only; it must not include real personal CV data or production secrets.

## 3. V2 evidence accepted

The following repository/CI evidence establishes the current V2-native acceptance baseline:

- M233 — real PDF generation across all nine native V2 templates.
- M234 — multi-page continuation and template-aware page decorations.
- M235 — native preview versus real PDF raster parity.
- M236 — desktop print versus native preview raster parity.
- M237 — font and image readiness.
- M243 — nine templates across eleven viewport widths (99 combinations).
- M244 — measured semantic multi-page pagination across all nine native templates.
- M245 — export readiness, print asset resolution and failure cleanup.
- Phase 6 post-merge CV Workspace Validation #880 (run `52499257062`) passed all 56 steps.
- Phase 7 post-merge CV Workspace Validation #884 (run `52501025378`) passed all 58 steps.
- Phase 7 Template Gallery Validation #330 (run `52501025385`) passed all 10 steps.

These are automated repository/browser evidence, not a substitute for the owner-run latest-build live smoke required by R7.

## 4. Acceptance boundaries

Included:
- Nine current native V2 templates and their documented capabilities.
- V2 editor, workspace persistence, preview, semantic pagination, mobile PDF and desktop print.
- V2 supported import/export behaviour and responsive layouts.
- V2-only release and deployment scope.

Excluded from this release acceptance:
- Historical V1 runtime/output reconstruction.
- V1/V2 visual equivalence or paired historical comparison.
- Unavailable historical V1 T01 ATS/Simple source artifacts.
- V1 retirement, removal, route cutover, or destructive production changes.
- Downloadable Word-template binaries, which remain deferred.

## 5. Governance

A test definition alone is not evidence. The evidence listed above is tied to recorded completed CI runs. Latest-build live behaviour remains pending under R7 and must be recorded separately.

The owner-approved V2-only scope does not waive security, deployment integrity, live smoke, or final release governance.

## 6. R3 result

**V2-native acceptance scope: APPROVED.**

**V2 baseline and repository/CI evidence: PASS.**

**Historical V1 comparison: OUT OF SCOPE by explicit owner decision; no equivalence claim.**

**R3: PASS for the standalone V2 release scope.** R7 remains independently OPEN until the owner completes the latest-build live smoke test. R2 remains CONDITIONAL until security actions are evidenced.

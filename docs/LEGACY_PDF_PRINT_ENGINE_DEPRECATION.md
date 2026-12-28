# CV Builder V2 — Legacy PDF/Print Layer Deprecation Register

**Status:** DEPRECATED — RETAIN TEMPORARILY — REMOVE AFTER VERIFICATION  
**Scope:** CV Builder V2 only  
**Last updated:** 2026-12-28

## Purpose

This register prevents the historical generic PDF/Print provider-boundary layer from being mistaken for the active V2 export implementation. It is intentionally marked for future removal, but it must not be deleted before its remaining dependencies and release checks are safely migrated.

## Active production direction

The live V2 export button must continue to use the two dedicated semantic-page consumer engines directly:

- `src/export/v2-mobile-pdf-engine.js` — mobile PDF generation.
- `src/export/v2-desktop-print-engine.js` — desktop browser-native print.

These are separate output implementations and must remain separate. Do not route new work through the deprecated generic layer.

## Deprecated files

The following files are one historical generic provider-boundary subsystem and are flagged in their source headers:

- `src/export/pdf-print-generator.js`
- `src/export/pdf-print-runtime.js`
- `src/export/pdf-print-adapter.js`

They plan/describe an output request and provider boundary; they do not provide the live mobile PDF or desktop print implementation.

## Rules while deprecated

1. Do not add new production imports or integrations from the V2 builder into these files.
2. Do not use this subsystem as the basis for new V2 PDF/print features.
3. Do not delete or rename these files yet.
4. Existing tests and release scripts that reference them must remain intact until their purpose is reviewed and the coverage is migrated or deliberately retired.
5. New development should target the dedicated V2 engines and the canonical semantic page consumer contract.

## Known remaining references

The historical test suites include:

- `tests/m34/pdf-print-generator.test.js`
- `tests/m36/pdf-print-runtime.test.js`
- `tests/m40/pdf-print-adapter.test.js`

The package release acceptance script also invokes the corresponding historical test groups. Audit all imports, test references, scripts, and documentation before removal; the list above is known evidence, not a claim that it is exhaustive.

## Removal gate — all items required

The deprecated subsystem may be removed only after all of the following are verified:

- [ ] Search the full repository for imports, dynamic references, test references, package scripts, CI workflow references, and documentation references to all three deprecated files and their exported symbols.
- [ ] Confirm the production V2 builder has no dependency on the deprecated subsystem.
- [ ] Confirm both dedicated V2 engines consume the canonical semantic page sequence and preserve page count/order.
- [ ] Complete automated unit and integration tests for mobile PDF binary generation and desktop native print behavior.
- [ ] Complete real-browser verification across representative V2 templates, including single-page and multi-page CVs.
- [ ] Verify template-aware page numbers, supported borders, headers/footers, continuation behavior, and reserved page geometry remain consistent across preview, PDF, and print.
- [ ] Migrate or replace the useful assertions in the legacy test suites, then remove obsolete test/script references intentionally.
- [ ] Run the complete relevant CI/release validation successfully on the exact commit proposed for removal.
- [ ] Record the verification evidence and removal commit in this register.

Until every gate is satisfied, the subsystem remains **deprecated but retained**.

## Important distinction

“Deprecated” means do not use for new work. It does not mean the files have already been removed, that every historical test has been migrated, or that the replacement engines have completed all production verification.

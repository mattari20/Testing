# R7.1 — V1 Runtime and Dependency Inventory

**Status:** Repository inventory completed; production-host and exhaustive dependency verification remain pending.  
**Audit date:** 2026-12-24  
**Audited production-branch baseline:** `5847c1c084e5bf8eec56eccace111226fcc7ccc0`  
**Scope:** Read-only repository inspection. No application code, routes, assets, database records, or production settings were changed.

## 1. Executive result

The current repository's public entry pages and editor are Native V2:

- `index.html` is the V2 landing page and links to `builder.html` and `templates.html`.
- `templates.html` selects from the Native V2 template catalog.
- `builder.html` is the V2 editor shell. Its module entry imports `src/application/v2-production-entry.js`, `src/templates/v2-native-template-catalog.js`, and V2 workspace/editor modules.
- `compare.html` also imports the Native V2 template catalog.

**Important naming rule:** the root `builder.html` must not be classified or deleted as a legacy V1 file. It is the current V2 editor.

The repository still contains V1 source snapshots and V1 compatibility/browser-evidence infrastructure. Those are distinct from the active V2 entrypoint and must not be removed as one undifferentiated group.

## 2. Current user-facing V2 files

| Path | Observed role | Classification | Retirement decision |
|---|---|---|---|
| `index.html` | V2 landing page; create and browse links target V2 pages | Active V2 | Preserve |
| `templates.html` | Native V2 template gallery | Active V2 | Preserve |
| `builder.html` | V2 editor shell and V2 module bootstrap | Active V2 | Preserve |
| `compare.html` | Native V2 template comparison page | Active V2/supporting | Preserve unless separately deprecated by product decision |
| `src/application/v2-production-entry.js` | V2 editor production entry | Active V2 | Preserve |
| `src/templates/v2-native-template-catalog.js` | Native V2 template catalog | Active V2 | Preserve |
| `src/ui/**`, `src/application/**`, `src/templates/assets/v2/**` | V2 editor, UI, templates and runtime | Active V2 | Preserve |

The current editor entrypoint contains no direct import of the V1 production bridge or V1 browser validation runner.

## 3. V1-only or V1-oriented repository candidates

These paths are V1-specific by naming and inspected responsibility. They are candidates for later retirement only after their complete import/test/workflow dependency graph is verified.

| Path / group | Observed responsibility | Initial classification | Safe action at R7.1 |
|---|---|---|---|
| `src/application/v1-production-bridge.js` | Models explicit V1/V2/blocked production handoff; defaults to V1 when no state is supplied | Legacy handoff model / possible fallback contract | Do not remove yet; trace all consumers and production routing |
| `src/templates/v1-template-catalog.js` | Defines nine historical V1 template IDs and V1 baseline compatibility state | V1 comparison catalog | Keep until comparison/evidence dependencies are dispositioned |
| `src/templates/v1-browser-template-adapter.js` | Builds adapters from recovered V1 source for browser evidence | V1 evidence adapter | Candidate for retirement after evidence is frozen |
| `src/templates/v1-template-normalizer.js` | Parses and compiles V1 token/loop/visibility syntax for comparison | V1 evidence compiler | Candidate for retirement after evidence is frozen |
| `src/templates/v1-template-source-registry.js` | Registry for seven recovered V1 HTML sources | V1 source registry | Preserve source provenance until approved archive/retirement decision |
| `src/templates/v1-asset-manifest.js` | Tracks historical V1 template source/preview/DOCX reconciliation | V1 asset inventory | Keep as provenance record or replace with immutable documentation before removal |
| `src/render/v1-browser-validation-runner.js` | Renders recovered V1 templates for browser evidence | V1 comparison/test runner | Candidate for retirement after evidence is frozen |
| `src/templates/assets/v1/**` | Seven recovered historical V1 HTML template sources | Historical source assets, not the Native V2 gallery | Preserve as read-only evidence until final disposition |
| `src/templates/template-compatibility-adapter.js` | V1-specific source-to-V2 concept adapter; imported by the V1 browser adapter | V1-oriented helper | Verify every repository consumer before removal |
| `tests/m13/**`, `tests/m27/**`, `tests/m268-m277/v1-production-bridge.test.js`, `tests/fixtures/representative-career-document-v1.js` | V1 asset, normalizer, adapter, browser and handoff regression coverage | Test/evidence infrastructure | Keep until evidence is archived and the retirement PR explicitly updates CI |

Seven recovered V1 template files are present under `src/templates/assets/v1/`. The historical T01 ATS and T01 Simple source gaps remain governed by R1; they are not to be recreated during retirement.

## 4. Shared V2 structures that must not be removed wholesale

| Path / concept | Why it is shared or still relevant | Required treatment |
|---|---|---|
| `src/templates/template-engine.js` | Provides the template registry, template status and capability model used by V2; it also contains a V1 compatibility-state constant | Preserve the V2 engine; remove or split only a proven-unused V1 constant in a separately tested change |
| `src/templates/v2-native-template-catalog.js` | Defines the current V2 gallery and carries `v1BaselineId` provenance for templates with historical predecessors | Preserve V2 catalog and provenance fields unless all evidence consumers are migrated |
| `src/templates/template-library.js` and onboarding modules | Current gallery/library behavior is based on Native V2 catalog | Preserve |
| V1 migration fixtures and storage-key references | Useful for proving import/migration behavior and avoiding data loss | Do not delete until R7.2 migration coverage is explicitly reconciled |

A V1 baseline identifier on a Native V2 template is provenance metadata; it does not by itself mean the V1 runtime is required.

## 5. Deployment-scope finding

The current Hostinger deployment workflow uses:

- `local-dir: ./`
- `server-dir: ./`

Its exclusions cover Git metadata, GitHub workflows, `node_modules`, `docs`, `tests`, and package-management files. It does **not** exclude `src/templates/assets/v1/**` or the V1-named source modules.

Therefore, the deployment package currently includes these V1 source/evidence assets under `src/**`, even though the V2 editor entrypoint inspected above does not directly import the V1 production bridge or V1 browser runner.

This is a package-scope observation, not proof that those modules are executed by users. R7.4 must use a verified dependency allowlist/exclusion or code-removal change, then run production regression checks. Do not change deployment exclusions in this inventory task.

## 6. Historical V1 production components not present in this repository tree

The existing V1 audit documents the historical production application as including:

- `index.php`, `bridge.php`;
- `builder.js`, `builder-mobile-engine.js`, `builder-desktop-engine.js`;
- `builder-ui-styles.css`;
- `api/track-event.php`, `api/report.php`, and `api/.htaccess`;
- legacy icon files, sitemap, template/DOCX assets and preview/demo assets.

Those historical paths are not present in the audited repository tree under those names. The repository tree contains the V2 `index.html`, `builder.html`, `templates.html`, V2 source modules, and recovered V1 template snapshots.

**Not established by repository inspection:** whether any of the historical PHP/JS/CSS/API files still exist on Hostinger, which public URLs still resolve to them, whether external links call them, or whether server-side jobs/analytics depend on them. GitHub contents cannot prove the state of the production filesystem or web server routes.

## 7. Dependency and evidence boundaries

Confirmed from inspected entrypoints and source:

1. The current V2 editor bootstrap imports V2 production entry and Native V2 catalog modules.
2. The V1 browser runner imports the V1 normalizer and V1 browser adapter.
3. The V1 browser adapter imports the V1-oriented template compatibility adapter.
4. The V1 production bridge has a dedicated test that documents the V1-default behavior and explicit V2/blocked states.
5. V2 Native template metadata includes historical baseline identifiers for comparison/provenance.

Not yet established:

- An exhaustive repository-wide import/reference graph for every V1-named symbol and asset.
- Whether CI workflows still require the V1 browser runner and fixtures after all evidence artifacts are frozen.
- Hostinger filesystem inventory, legacy public routes, redirect rules, API consumers and scheduled/background dependencies.
- Whether any production or external consumer requests a V1 source asset directly.

These are explicit follow-ups, not assumptions.

## 8. R7.1 classification and disposition

| Class | Current disposition |
|---|---|
| Active V2 entry pages and runtime | Preserve; out of V1 retirement scope |
| V1 source snapshots and baseline metadata | Preserve read-only until provenance/evidence retention decision |
| V1 browser adapters, normalizer and runner | Candidate for retirement after dependency and evidence review |
| V1 production bridge/default fallback model | High-priority candidate; trace consumers and actual routing before disabling |
| V1 tests and fixtures | Retain until their evidence is archived and CI removal is deliberate |
| Historical V1 PHP/JS/API production paths | Hostinger verification required; no deletion authorized |
| Shared template engine and Native V2 catalog | Preserve; isolate any V1-only metadata changes |

## 9. R7.1 result

**Repository-side inventory: completed.** The active V2 entrypoint has been distinguished from V1-only/evidence infrastructure, and the deployment workflow's inclusion of V1-named `src/**` assets is recorded.

**R7.1 overall: PARTIAL — do not mark PASS yet.** The production-host route/filesystem inventory and exhaustive dependency scan remain outstanding. No retirement or deletion is authorized by this report.

### Next required checks

1. Complete a repository-wide import/reference scan for all V1-specific modules, symbols and assets, including workflow/test references.
2. Perform a read-only Hostinger inventory of the actual deployed document root, legacy paths, public URLs, redirects, API endpoints and external dependencies.
3. Reconcile those findings with this inventory before starting R7.2 replacement certification.

## 10. Change safety

This task changed documentation only. No production route, application entrypoint, template, source asset, test, database record, Hostinger file or deployment configuration was changed.

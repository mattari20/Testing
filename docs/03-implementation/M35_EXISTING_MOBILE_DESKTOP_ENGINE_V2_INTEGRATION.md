# CV Builder V2 — Existing Mobile and Desktop Export Engine Integration

**Document type:** Engineering architecture and implementation decision record  
**Status:** V2 adapters implemented; Chromium engine integration tests added; CI and full artifact/visual verification pending  
**Scope:** CV Builder V2 only  
**Related work:** PR #191 — Semantic Page Engine  
**Baseline sources reviewed:** `builder-mobile-engine.js` (1,345 lines), `builder-desktop-engine.js` (552 lines)

---

## 1. Executive decision

CV Builder already has two separately designed export engines. V2 will preserve that separation and adapt each engine to consume the canonical V2 semantic page sequence.

The project will **not** introduce a third PDF engine, merge the mobile and desktop pipelines, or re-enable the legacy mobile preview-scaling subsystem inside V2.

The semantic page engine owns pagination and page order. The two export engines own their respective output mechanisms:

| Responsibility | Mobile PDF engine | Desktop Print/PDF engine |
|---|---|---|
| Output mechanism | html2canvas + jsPDF | Isolated browser iframe + native print |
| Export staging | Off-screen page clone | Isolated print document |
| Asset readiness | Fonts, images and layout waits | Print-document fonts/assets readiness |
| Pagination authority | V2 semantic page sequence | V2 semantic page sequence |
| Page rendering | Rasterized page images placed into A4 PDF pages | HTML/CSS pages printed by browser |
| Cleanup | Clone/canvas/resource cleanup | Iframe removal and state restoration |
| Must remain separate | Yes | Yes |

## 2. Source-code findings

### 2.1 Existing mobile engine

The inspected `builder-mobile-engine.js` contains two distinguishable subsystems:

1. Mobile preview adaptation: viewport detection, preview scaling, resize/orientation handling and preview-height synchronization.
2. Mobile PDF export: a dedicated `MobileEngine.PDF` pipeline.

The PDF subsystem exposes these responsibilities:

- `Config`: A4 dimensions and html2canvas capture options.
- `Context.prepareExportContext()`: captures preview/export context.
- `Context.generateFileName()`: creates a candidate-based file name.
- `Context.restoreExportContext()`: restores temporary state.
- `Context.isMobileExport()`: identifies the mobile export context.
- `Clone.createExportClone()` / `Clone.removeExportClone()`: stages and removes the off-screen clone.
- `Resources.waitForFonts()`, `waitForImages()`, `waitForLayout()`: export readiness.
- `Canvas.captureCloneCanvas()`, `validateCanvas()`, `optimizeCanvas()`, `canvasToImage()`: capture and image preparation.
- `Document.createPdfDocument()` and `calculatePdfPages()`: jsPDF creation and page calculations.
- `Export.generateMobilePDF()`: PDF generation and save.
- `Cleanup.cleanupExport()`: final resource cleanup.
- `download()`, `isReady()`, `getVersion()`: public entry points.

**V2 reuse decision:** retain the proven mobile PDF responsibilities and their independent jsPDF pipeline. Do not import or run the old preview scaling, resize or orientation handlers in V2. The old PDF context's assumption that the live `#preview-render` is the export source must be replaced with a V2 semantic-page export context.

**Pagination quality decision:** the legacy implementation captures a tall clone and distributes that image over PDF pages. For V2, each canonical semantic page should be staged and captured as an individual A4 page. This avoids re-slicing a tall raster image at boundaries already calculated by the semantic engine and reduces dependence on a single very tall canvas. The jsPDF pipeline remains the mobile PDF engine.

### 2.2 Existing desktop engine

The inspected `builder-desktop-engine.js` is an independent `DesktopEngine` module. Its current lifecycle is:

- `Context.prepare()`: reads preview markup, theme values and file name.
- `Context.freeze()`: pauses legacy preview scaling and temporarily removes the preview transform.
- `Styles.collect()`: collects accessible stylesheet rules and records cross-origin stylesheet imports when CSSOM access is blocked.
- `PDF.createFrame()`: creates an isolated iframe.
- `PDF.download()`: stages the document in the iframe and starts the print lifecycle.
- `PDF.print()`: focuses the iframe and invokes browser printing.
- `PDF.cleanup()`: removes the iframe and restores the original context.
- `PDF.isReady()` and `getVersion()`: readiness/version APIs.

**V2 reuse decision:** retain the isolated iframe/browser-print pipeline. Add an explicit V2 semantic export context so the engine does not depend on the old preview element or legacy `window.previewEngine`. The desktop path must not call the mobile canvas/jsPDF implementation.

### 2.3 Current V2 integration gap

At the reviewed PR #191 head:

- V2's semantic output contract can provide cloned page elements to `preview`, `print` and `pdf` consumers.
- The live preview runtime retains the latest semantic output contract and clears it at refresh start.
- The current builder print handler constructs a separate print window directly from semantic pages and fallback DOM selectors.
- The PDF/print runtime reports `provider-required`; no concrete mobile PDF provider is connected.
- The original engine source files are not loaded by the V2 builder.
- The existing V2 PDF runtime finalizer checks for a truthy artifact, not a validated PDF Blob/bytes and MIME type.

Therefore, the presence of a semantic contract is not yet proof that either original export engine has been integrated.

## 3. Target V2 architecture

```text
Approved V2 document snapshot
          |
          v
V2 template renderer + measured semantic layout
          |
          v
Canonical semantic page model
          |
          v
Native semantic output contract
          |
          +-------------------------------+
          |                               |
          v                               v
Mobile PDF consumer                  Desktop Print consumer
          |                               |
V2 mobile export context             V2 desktop export context
          |                               |
Off-screen A4 page staging           Isolated iframe staging
          |                               |
Fonts/images/layout readiness        Fonts/images/layout readiness
          |                               |
html2canvas per semantic page        Preserved HTML/CSS page sequence
          |                               |
jsPDF A4 page assembly               Browser print/PDF dialog
          |                               |
Mobile PDF validation                Print readiness validation
          |                               |
Cleanup                              Cleanup + restore
```

The two consumers share the semantic page model and its provenance. They do not share the output-generation implementation.

## 4. Integration contracts

### 4.1 Canonical input

Both consumers must receive a ready output contract and a consumer view created from that contract. The view must contain:

- the same immutable semantic model identity;
- the model's exact page count;
- page elements in canonical index order;
- stable source block identifiers;
- the selected template identity/version and page-decoration configuration.

An export must be blocked when the semantic contract is missing, pending, stale, fallback-only or incomplete. It must never silently export a prior document revision.

### 4.2 Mobile PDF adapter

The V2 mobile adapter must:

1. Accept only a ready `pdf` consumer view.
2. Verify page count, sequential page indices and one page element per model page.
3. Create an isolated staging wrapper without modifying the live editor preview.
4. Normalize each staged page to the V2 A4 physical page dimensions without changing its semantic content or template-owned decoration.
5. Wait for document fonts, image decoding and stable layout.
6. Capture each page independently with the existing html2canvas-based pipeline.
7. Add each captured page to the existing jsPDF document as exactly one A4 page.
8. Validate each canvas and the final PDF artifact before reporting success.
9. Release canvases, object URLs and staging nodes in a `finally` cleanup path.
10. Return explicit failure details if a page cannot be captured or the PDF cannot be generated.

The old mobile preview scaling subsystem is not part of this adapter.

### 4.3 Desktop Print adapter

The V2 desktop adapter must:

1. Accept only a ready `print` consumer view.
2. Verify page count and canonical page order.
3. Stage cloned semantic pages into the existing DesktopEngine iframe pipeline.
4. Copy the template styles and required accessible stylesheets into the print document.
5. Preserve page-specific template headers, footers, reserved space, borders and page numbering exactly as represented by the semantic page elements and template capability contract.
6. Apply A4 page sizing and explicit page-break rules without triggering a second content reflow.
7. Wait for fonts and images before invoking print.
8. Restore the live editor state and remove the iframe on completion, cancellation where observable, or failure.

The desktop path must not call html2canvas or jsPDF.

### 4.4 Template page decorations

Page decorations are template-aware, not global defaults:

- Page numbers appear only for multi-page CVs.
- Borders are available only when the selected template declares support.
- Designed headers and footers are retained, including continuation-page behavior.
- Reserved layout space must be taken from the template's page-decoration/layout contract.
- Preview, mobile PDF and desktop print must consume the same decorated semantic page sequence.

Export adapters must not invent, add, remove or restyle decorations independently.

## 5. Engineering changes required

| Area | Required change |
|---|---|
| Engine source ownership | Add V2-owned export adapters/modules with provenance comments referencing the two baseline source files. Keep V1 product files untouched. |
| Mobile context | Replace live-preview lookup with explicit semantic page input; keep jsPDF/html2canvas generation independent. |
| Mobile page capture | Capture one canonical page at a time and assemble one PDF page per semantic page. |
| Desktop context | Allow explicit semantic markup, styles and metadata; remove V1-only preview freeze dependency for V2 calls. |
| Builder routing | Route mobile PDF requests to the mobile engine and desktop print requests to the desktop engine. |
| Semantic runtime | Expose only a current, ready contract; fail closed when semantic output is unavailable. |
| Artifact validation | Validate PDF Blob/bytes, MIME type, non-zero size and page count before marking generated. |
| Tests | Cover independent engine routing, exact page order/count, stale contract rejection, template decorations, assets/fonts, failure cleanup and no cross-engine fallback. |
| Browser evidence | Validate actual mobile PDF and desktop print output in a real browser across supported V2 templates. |

## 6. Dependencies and delivery constraints

The original mobile engine uses global html2canvas and jsPDF references. Before V2 wiring, the integration must verify the exact dependency versions and loading provenance from the original application source/package. A dependency must not be added based only on a guessed version or an unverified CDN URL.

The desktop engine relies on browser-native iframe printing and therefore does not require the mobile PDF libraries.

The V2 implementation does not depend on V1 runtime globals such as `window.cv` or `window.previewEngine`. Candidate file naming is supplied through V2 export options/model context. The builder currently loads the baseline-pinned html2canvas 1.4.1 and jsPDF 2.5.1 browser distributions for the mobile pipeline.

## 7. Acceptance gates

The integration is not complete until all applicable gates pass:

1. **Contract gate:** exports reject missing, stale, incomplete or unsupported semantic output.
2. **Routing gate:** mobile PDF uses the mobile engine; desktop print uses the desktop engine.
3. **Pagination gate:** exported page count and order exactly match the semantic model.
4. **Decoration gate:** template-specific page decorations match the preview and declared capabilities.
5. **Asset gate:** fonts and images are ready before capture/print.
6. **Integrity gate:** generated PDF has valid bytes, PDF MIME type, non-zero size and expected page count.
7. **Cleanup gate:** staging nodes, canvases, iframe and temporary state are cleaned after success and failure.
8. **Regression gate:** no V2 editor/preview regression and no changes to CV Builder V1.
9. **Browser evidence gate:** real-browser evidence exists for mobile PDF and desktop print across representative templates.
10. **CI gate:** focused tests and the repository validation workflow pass on the final integration commit.

A green unit-test suite alone does not establish visual/export parity.

## 8. Explicit non-goals

- Building a third export engine.
- Combining mobile PDF and desktop print into one implementation.
- Reintroducing legacy mobile preview scaling into V2.
- Making desktop print use a rasterized PDF pipeline.
- Allowing export adapters to paginate or independently rearrange semantic content.
- Changing CV Builder V1.
- Declaring production readiness before browser and artifact-integrity evidence is available.

## 9. Implemented in the current V2 branch

The first integration slice now includes:

- `src/export/v2-mobile-pdf-engine.js`: V2 semantic-page mobile PDF adapter, preserving the baseline html2canvas/jsPDF mechanism and capturing one semantic page per A4 PDF page.
- `src/export/v2-desktop-print-engine.js`: V2 semantic-page desktop adapter using an isolated iframe and browser-native print.
- `builder.html`: export routing based on the mobile breakpoint, with fail-closed semantic contract checks. Mobile invokes the mobile PDF adapter; desktop invokes the desktop print adapter.
- Pinned browser dependencies: html2canvas 1.4.1 and jsPDF 2.5.1.
- `tests/m229-v2-export-engines.test.js`: focused consumer-boundary, incomplete-sequence and dependency-boundary tests.
- `package.json` and `.github/workflows/cv-workspace-validation.yml`: registered the focused test suite in CI.

## 10. Remaining acceptance work

The first implementation slice is not a release certification. Still required:

- Real-browser execution of mobile PDF generation and desktop print.
- Visual parity review across representative V2 templates and multi-page documents.
- Verification of PDF page count by parsing the generated PDF, rather than trusting the semantic count alone.
- Cross-origin font/image behavior and failure-path cleanup validation in Chromium.
- Candidate-name provenance from the live V2 document snapshot (the current adapter uses a safe generic filename unless candidate name is supplied in the semantic model).
- Full repository CI confirmation after these commits.

No CV Builder V1 code has been changed. The V2 adapters remain separate and consume the same canonical semantic page contract.


## 11. Chromium export-engine integration tests

A dedicated browser test suite has now been added at `tests/m230-v2-export-browser-engines.test.js` and registered in the CV Workspace Validation workflow.

The suite exercises the actual V2 adapter modules in Chromium with controlled output-provider stubs:

- Mobile PDF: two real DOM semantic pages are cloned and captured independently; the test verifies one A4 PDF page per semantic page, PDF MIME/size validation, save invocation, preservation of source preview nodes, and canvas/staging cleanup.
- Desktop print: two real DOM semantic pages are written to the isolated iframe; the test verifies canonical order, template CSS transfer, A4 print rules, print invocation and iframe cleanup after the simulated `afterprint` event.

**Evidence boundary:** these are real-browser adapter/lifecycle integration tests, but the mobile PDF provider is mocked. They do not replace a separate test using the actual pinned html2canvas/jsPDF browser libraries, parsed PDF page-count validation, or visual comparison against rendered production templates. The desktop test simulates the browser print event and does not certify a user's physical printer/PDF dialog output.

The new suite is registered as `npm run test:m230` and is run immediately after `test:m229` in CI. Its result must be checked on the exact resulting commit before this phase is marked verified.

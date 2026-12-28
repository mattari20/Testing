# CV Builder V2 — Semantic Page Engine

**Status:** Foundation implementation / integration pending; template-decoration contract defined  
**Module:** `src/layout/semantic-page-engine.js`

## Architecture boundary

The semantic page engine is a pure deterministic planner. It accepts measured semantic blocks and page geometry and returns an immutable page model. It must not query or mutate the DOM, render templates, scale preview pages, fetch assets, or generate PDFs.

The intended pipeline is:

`Canonical CV → Native template renderer → Semantic block extraction → Browser measurement → Semantic page engine → Shared page model → Page decoration → Preview / PDF / Print adapters`

The shared page model is the single source of truth for page boundaries and content placement. Preview, print, and PDF adapters must consume the same page model rather than independently re-paginating content.

## Block contract

Each measured block has a stable `id`, semantic `type`, measured `height`, optional `sectionId`, and layout policy:

- `keepTogether`: keep the block intact when it fits on a page.
- `keepWithNext`: keep a heading or lead-in with the following block when the pair fits.
- `splittable`: allow continuation only when explicit `splitPoints` are supplied.
- `metadata`: renderer-owned details passed through without interpretation.

The engine validates IDs and dimensions, preserves source order, and never silently drops oversized content. Unsupported/unsatisfiable constraints become structured diagnostics.

## Page model and geometry

The result includes physical dimensions, margins, content dimensions, ordered page fragments, source offsets, continuation flags, remaining space, overflow state, and diagnostics.

Page geometry must reserve space for template-owned repeated page furniture before content is measured and paginated. Header and footer heights are not decorative overlays: they reduce the usable content rectangle. Measurement must account for actual template CSS, loaded fonts, and intrinsic image dimensions before the page model is finalized.

## Page decoration and template capabilities

Page decorations are a separate, template-aware layer applied to the shared page model. They must not be implemented as ad-hoc pagination exceptions.

### Page numbering

- Page numbers are hidden when the document contains exactly one page.
- Page numbers are shown when the final page model contains more than one page.
- Numbering is based on the final page sequence, not on intermediate measurement or pagination passes.
- Position, typography, colour, and alignment come from the selected template's declared page-decoration tokens.
- Preview, print, and PDF must show identical numbering and must not reserve visible numbering space on a one-page CV unless the template explicitly requires it for layout.

### Page borders

- A border is supported only when the selected template declares that capability.
- Border style, width, colour, radius (if applicable), and inset/offset are template-owned design tokens.
- The border must be rendered inside the physical page boundary and must not reduce or overlap the content area unexpectedly.
- Templates without border support must not receive a generic border through fallback styling.
- If a user-facing border toggle is introduced, it must be exposed only for templates that declare the capability, and its default must preserve the template's intended design.

### Headers and footers

- Header and footer composition is owned by the selected template, not hardcoded globally by the page engine.
- Template definitions declare whether a header/footer is present, whether it repeats on continuation pages, its measured block/region, and its visual tokens.
- The layout adapter reserves the required top/bottom space on every applicable page.
- First-page and continuation-page variants may differ when the template defines them.
- Content must never flow underneath a header or footer.
- A template with no header/footer must not receive an invented generic one.

### Capability declaration

Each template should expose a normalized capability descriptor, for example:

```js
{
  pageDecorations: {
    pageNumbers: { supported: true, showOnlyWhenMultiplePages: true, placement: "footer-end" },
    border: { supported: false },
    header: { supported: true, repeatOnContinuation: true },
    footer: { supported: true, repeatOnContinuation: true }
  }
}
```

This is an illustrative contract, not a requirement to copy these exact property names before the adapter API is finalized. The production implementation must validate capability data and use explicit defaults. Missing capability data must not silently enable a decoration.

## Future-ready decoration model

Keep page decoration extensible so future template-approved features can be added without changing the pagination algorithm, including page backgrounds, watermarks, section labels, configurable margins, and first-page/continuation-page variants. Each feature must declare its effect on page geometry: content-affecting decorations reserve space; purely visual decorations must stay within their defined paint bounds.

## Deliberate non-goals in the first foundation slice

- DOM measurement and template-specific semantic extraction.
- Live preview integration and replacement of the current engine.
- PDF/print adapter integration.
- Font readiness and image intrinsic-size orchestration.
- Multi-column balancing and repeated page furniture implementation.

These are separate adapters/features and must not be hidden inside the pure core. The page-decoration requirements above are architectural contracts for the integration phases; they are not claims that those features are already implemented.

## Acceptance strategy

1. Unit tests for deterministic planning, heading association, keep-together behavior, approved splitting, overflow diagnostics, and invalid inputs.
2. Browser tests using actual V2 templates and production CSS.
3. Production boot-path tests proving the intended engine is loaded.
4. Header/footer reservation tests with first-page and continuation-page variants.
5. Page-number tests proving no number on a single-page CV and correct numbering on multi-page CVs.
6. Border capability tests proving supported templates can render their declared border and unsupported templates do not receive one.
7. Preview/print/PDF page-model and decoration parity checks.
8. Multi-template comparison and visual evidence before switching the production runtime.

The existing engine remains the production path until these integration gates pass.

## Phase 2 — Native template semantic extraction and browser measurement

**Status:** Adapter implementation and automated validation added; production integration remains intentionally deferred.

The browser adapter lives in `src/layout/native-template-semantic-adapter.js`. It reads the rendered native template's existing `data-v2-layout-block`, `data-v2-layout-block-id`, `data-v2-layout-kind`, `data-v2-section`, `data-v2-repeat`, and `data-v2-item` markers. It does not rewrite template markup or styles.

### Measurement contract

- Wait for `document.fonts.ready` and image completion/decode before capturing geometry.
- Measure visible marked blocks relative to the actual native template root.
- Emit repeated entries as separate semantic blocks rather than treating an entire Experience/Education section as one indivisible unit.
- Preserve stable marker IDs where supplied; otherwise derive deterministic IDs from section/repeat and entry identifiers.
- Preserve source indices while grouping blocks into independent spatial column flows and sorting within each column by measured vertical position.
- Keep block geometry and renderer metadata attached to each semantic block for later layout and diagnostic use.
- Do not infer missing section boundaries. A template without markers returns an explicit `NO_SEMANTIC_BLOCK_MARKERS` diagnostic.
- Child-boundary split points are opt-in only; the adapter does not invent text split points.

### Validation added

- `tests/m220-native-template-semantic-adapter.test.js`: extraction, repeated-entry semantics, independent two-column flows, missing-marker diagnostics, and font/image readiness contract.
- `tests/m221-native-template-semantic-browser.test.js`: real Chromium measurement against native T01 and T05 template source assets.
- CI runs both test suites after the Phase 1 foundation tests.

### Scope boundary

The adapter produces measured semantic columns; it does not yet decide how columns paginate, create continuation-page template variants, reserve header/footer space, or render page decorations. Those are Phase 3 responsibilities. The production preview still uses the legacy pagination path; switching it before the column and decoration contracts are completed and validated would be unsafe.

## Phase 3 — Template-aware page furniture and column layout contract

**Status:** Core contract, page-specific continuation geometry, final-page decoration descriptors, and regression tests implemented; CI verification in progress.

The implementation is in `src/layout/template-page-decoration-contract.js` and is intentionally separate from native template rendering and the pure page planner.

### Capability rules

- Missing declarations default to unsupported. A template does not receive page numbers, borders, headers, or footers merely because global CSS or a user preference exists.
- Page numbers require explicit template support and, by default, are shown only when the final page count is greater than one.
- Border width and style tokens are ignored unless the template explicitly declares border support.
- Header/footer space is reserved only when the template declares support and supplies a measured height.
- Continuation-page reservation follows the declared repeat/first-page-only behavior and is passed into the paginator as separate continuation geometry.
- Supported page numbers require an explicit valid placement; supported borders require a positive width; supported headers/footers require positive measured heights.
- Invalid geometry is rejected rather than allowing content to overlap page furniture.
- Each resulting page descriptor carries its own resolved geometry, page-number visibility/placement, border capability, and header/footer visibility. Page-number visibility is decided only after the final page count is known.

### Independent column pagination

`createTemplateAwareColumnLayout` invokes the shared semantic page planner separately for each measured spatial column. It aligns resulting column page fragments by page index, rather than forcing left and right columns through one shared vertical cursor. This prevents short sidebar content from controlling the main column's vertical flow. Duplicate column IDs are rejected. The paginator now accepts first-page and continuation-page margins independently, so a non-repeating first-page footer does not consume continuation-page content height.

### Validation

`tests/m222-template-page-decoration-contract.test.js` covers safe defaults, page-number visibility, border capability enforcement, first/continuation header/footer reservation, independent column page flow, invalid geometry, complete capability declarations, duplicate column IDs, and final per-page decoration descriptors. The suite is registered in the workspace CI workflow.

### Integration boundary

No native template is currently granted decoration capabilities without an audited declaration. This phase does not add generic page furniture to existing templates and does not replace the production preview paginator. Phase 4 remains responsible for connecting the shared page model to preview/print/PDF after browser acceptance.


## Phase 4 — Canonical native semantic page-model integration seam

**Status:** Integration bridge and focused contract tests added; production preview/print/PDF cutover remains gated.

`src/layout/native-semantic-page-model.js` composes the existing asset-readiness wait, native-template semantic extraction, and template-aware column paginator into one canonical immutable page model. It requires explicit physical page geometry and does not guess when template markers are absent. In that case it returns `fallback-required` with the extraction diagnostic so callers can retain the legacy path safely.

Each page fragment is associated with its measured source block, allowing downstream render adapters to resolve the native template content without reconstructing semantic identity. `assertSharedSemanticPageModel` is the validation boundary for consumers: a preview, print, or PDF adapter must receive the same ready model instance/value and must not paginate independently.

### Validation

- `tests/m223-native-semantic-page-model.test.js` covers ready-model construction, stable fragment/source association, missing-marker fallback, and required page geometry.
- CI runs `test:m223` after the Phase 3 contract suite.

### Production integration gate

This bridge is not yet wired into the active editor boot path. Existing `cv-editor-runtime` still creates its legacy pagination result, and current preview/export adapters consume that result. A production switch is intentionally blocked until the native V2 template renderer exposes a reliable rendered-root lifecycle and template-specific physical geometry/capabilities, and browser parity tests prove the same canonical model is consumed by preview, print, and PDF. No existing template is silently assigned decoration capabilities.


## Phase 5 — Live native preview measurement integration

**Status:** Live preview lifecycle now builds a semantic measurement snapshot from actual native V2 renderer output; the existing native A4 paginator remains the visible-output authority pending continuation rendering and parity certification.

The new module `src/layout/native-preview-semantic-integration.js` mounts the rendered native root in an off-screen A4-width measurement host, waits for fonts and images through the shared model builder, extracts measured semantic blocks, and always removes the temporary host. The live preview runtime exposes this model and a non-blocking diagnostic in its refresh result.

This is a non-destructive integration stage. Native template rendering and current A4 preview pagination remain unchanged. Semantic measurement failures are reported without breaking the current preview. Missing template decoration declarations remain unsupported. The semantic model is not yet used to render continuation-page fragments; native template-aware continuation composition and preview/print/PDF parity remain the next production gate.

`tests/m224-native-preview-semantic-integration.test.js` verifies actual-root measurement, measurement-host cleanup, and safe decoration defaults. CI runs `test:m224`.


## Phase 6 — Native semantic fragment composition

**Status:** A guarded native-template compositor and source-node mapping contract are implemented. It creates page-specific clones of the rendered native root, preserves native wrapper/style structure, and removes only semantic blocks not assigned to the page. The original template shell remains in place so template-owned headers and other native furniture follow the template's existing markup behavior.

The semantic extractor records a stable child-node path for each measured block. The compositor resolves those paths against a clone of the exact rendered root and maps each page fragment back to its original semantic block ID. It refuses partial source-block fragments with `PARTIAL_NATIVE_BLOCK_UNSUPPORTED` rather than clipping or fabricating text. Partial entry rendering still requires a template-specific split renderer.

`composeNativeSemanticPageFragments` is an isolated adapter, not the production preview/print/PDF authority. Native header/footer repetition follows the native root markup; no generic page number, border, header, or footer is injected. Browser parity and template-specific partial-entry rendering remain required before production cutover.


## Phase 7 — Shared native semantic output contract

**Status:** A guarded output-consumer contract and real-browser contract tests are implemented. Production preview/print/PDF cutover remains blocked pending template-specific visual parity.

`src/layout/native-semantic-output-contract.js` validates the ready canonical model, composes the native page sequence once, and exposes independent DOM-cloned consumer views for preview, print, and PDF. Every view retains the exact same canonical model object and page order/source-block identity. Consumer views cannot request a new pagination pass through this contract.

If any native fragment is incomplete, missing, or cannot be resolved, the contract returns `fallback-required` with structured diagnostics so the established output path remains available. It does not clip native content or silently claim parity.

### Validation

- `tests/m227-native-semantic-output-contract.test.js` uses Chromium to verify shared model identity, page order, source-block identity, independent DOM instances for the three consumers, and explicit fallback for unsupported partial fragments.
- CI runs `test:m227`.

### Production boundary

This phase establishes the shared output contract, not a production rendering cutover. The current preview still uses the existing A4 paginator, and the export pipeline still consumes its existing layout contract. The compositor currently preserves native source positions and shell markup; it has not yet proven correct continuation-page reflow, first/continuation header/footer variants, or print/PDF visual parity across the native template catalogue. Therefore the output contract must not be wired as the visible production authority until those browser and visual acceptance gates pass.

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

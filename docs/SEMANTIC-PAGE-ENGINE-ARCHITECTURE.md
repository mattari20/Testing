# CV Builder V2 — Semantic Page Engine

**Status:** Foundation implementation / integration pending  
**Module:** `src/layout/semantic-page-engine.js`

## Architecture boundary

The semantic page engine is a pure deterministic planner. It accepts measured semantic blocks and page geometry and returns an immutable page model. It must not query or mutate the DOM, render templates, scale preview pages, fetch assets, or generate PDFs.

The intended pipeline is:

`Canonical CV → Native template renderer → Semantic block extraction → Browser measurement → Semantic page engine → Shared page model → Preview / PDF / Print adapters`

## Block contract

Each measured block has a stable `id`, semantic `type`, measured `height`, optional `sectionId`, and layout policy:

- `keepTogether`: keep the block intact when it fits on a page.
- `keepWithNext`: keep a heading or lead-in with the following block when the pair fits.
- `splittable`: allow continuation only when explicit `splitPoints` are supplied.
- `metadata`: renderer-owned details passed through without interpretation.

The engine validates IDs and dimensions, preserves source order, and never silently drops oversized content. Unsupported/unsatisfiable constraints become structured diagnostics.

## Page model

The result includes physical dimensions, margins, content dimensions, ordered page fragments, source offsets, continuation flags, remaining space, overflow state, and diagnostics.

## Deliberate non-goals in the first foundation slice

- DOM measurement and template-specific semantic extraction.
- Live preview integration and replacement of the current engine.
- PDF/print adapter integration.
- Font readiness and image intrinsic-size orchestration.
- Multi-column balancing and repeated page furniture.

These are separate adapters/features and must not be hidden inside the pure core.

## Acceptance strategy

1. Unit tests for deterministic planning, heading association, keep-together behavior, approved splitting, overflow diagnostics, and invalid inputs.
2. Browser tests using actual V2 templates and production CSS.
3. Production boot-path tests proving the intended engine is loaded.
4. Preview/PDF page-model parity checks.
5. A/B comparison against the current engine before switching the production runtime.

The existing engine remains the production path until these integration gates pass.

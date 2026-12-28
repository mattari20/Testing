# M237 — Cross-origin Font and Image Readiness

## Status

Implemented and registered in CV Workspace Validation. Acceptance: **PASS** — both representative native templates passed cross-origin WOFF2 and image readiness through mobile PDF and desktop print in full CV Workspace Validation run [#52283392970](https://github.com/mattari20/Testing/actions/runs/52283392970).

## Scope

M237 creates a deterministic two-origin browser harness:
- The native template document is served from one local HTTP origin.
- A WOFF2 font and SVG image are served from a second local HTTP origin with explicit CORS headers.

For representative native V2 templates T01 Modern and T05 Creative, the test loads the cross-origin font and image, then runs both actual V2 export adapters:
- Mobile PDF: html2canvas 1.4.1 and jsPDF 2.5.1 generate a real downloadable PDF.
- Desktop print: the isolated print iframe must load the same cross-origin font and image before its print call is intercepted.

Assertions verify the font face reaches `loaded`, the image decodes with non-zero dimensions in both source preview and print iframe, the PDF has a valid signature and meaningful bytes, and export staging is cleaned.

## Evidence boundary

M237 verifies cross-origin CORS behavior in a deterministic local two-origin environment. It does not replace a live production-host smoke test against the actual eStudent deployment, CDN, Cloudflare cache, and production asset headers. That final environment-specific check requires deployment access and is intentionally not performed by this PR workflow.

## CI

Command: `npm run test:m237`

## Scope safety

No production template markup or external asset URLs are changed. No deployment is performed. PR #191 remains unmerged.

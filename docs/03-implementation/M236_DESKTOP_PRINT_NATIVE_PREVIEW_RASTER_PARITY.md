# M236 — Desktop Browser Print vs Native Preview Raster Parity

## Status

Implemented and registered in CV Workspace Validation. Acceptance: **PASS** — all nine native template desktop-print raster comparisons passed in full CV Workspace Validation run [#52282944314](https://github.com/mattari20/Testing/actions/runs/52282944314).

## Scope

M236 compares the actual V2 desktop print adapter's isolated iframe output with the native template preview in Chromium for all nine native V2 template assets.

The test:
1. Loads each real native template and waits for fonts.
2. Populates deterministic identity/content fixtures and fixes the canonical A4 page surface dimensions.
3. Captures the native preview as PNG.
4. Invokes the actual V2 desktop print adapter.
5. Intercepts the browser print dialog without replacing the adapter, expands the isolated print iframe to the same desktop viewport, and captures the actual print page DOM as PNG.
6. Compares raster dimensions, mean RGB absolute error, and the ratio of pixels with large deviations.

Acceptance thresholds:
- Identical raster dimensions.
- Mean RGB absolute error no greater than 5.
- Pixels with a channel deviation above 32 no greater than 4%.

The iframe print invocation is asserted, and the print adapter's afterprint cleanup is triggered after capture.

## Production defect identified and corrected

The first M236 raster run exposed a real desktop-print defect: the print iframe forced every native page root to `display:block!important`. Several templates intentionally use `display:flex!important` for their native two-column or structured layout, so the print override changed their visual composition. The forced display declaration has been removed; the adapter now preserves each template's own display mode while retaining A4 dimensions, overflow, positioning, and page-break rules.

## Evidence boundary

M236 measures desktop print iframe rendering against the native preview under the same Chromium engine, viewport, and loaded native CSS/font environment. It does not prove identical physical output across different printer drivers, operating systems, browsers, or remote production font/image origins. Production-host asset readiness and cross-origin behavior remain a separate environment verification item.

## CI

Command: `npm run test:m236`

## Scope safety

No template markup or production CSS is changed. The mobile PDF and desktop print engines remain separate. No legacy export subsystem is removed. PR #191 remains unmerged.

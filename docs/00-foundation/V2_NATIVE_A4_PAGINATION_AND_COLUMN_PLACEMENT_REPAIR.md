# V2 Native A4 Pagination and Column Placement Repair

Date: 2026-12-24
Base release commit: `9c2ac05006222a15345bff4d6f3afd9de66a7cc1`
Branch: `fix/v2-native-a4-pagination-column-placement-20261224`

## Reported symptoms

- The editor displayed one preview page while Chrome print preview produced two physical sheets.
- A custom section configured for the right column appeared in the left rail of the T01 Simple template.

## Source-level findings

### Pagination measurement

The shared pagination routine previously based its measurement on the rendered root's `scrollHeight` and bounding-box height. Those values can omit descendants that are positioned outside normal document flow. The screenshot demonstrated a mismatch between editor pagination and the browser's physical print result.

The measurement now also inspects descendant rendered bottom edges, excluding fixed-position elements. Page slices additionally declare paint containment and avoid fragmentation inside an A4 page in the print stylesheet.

### Column placement

The custom-section renderer previously treated `main` as the left column and `aside` as the right column. The T01 Simple native template uses `aside.simple-side` as the visual left rail and `main.simple-main` as the visual right content column. This tag-based assumption inverted the requested placement.

Column resolution now compares rendered horizontal geometry and maps the visual left/right positions accordingly. Stacked/single-column layouts retain the existing semantic fallback.

## Changes in this repair

- `src/ui/a4-document-pagination.js`: account for visible descendant overflow when measuring A4 document height; add page paint containment and fragmentation guards.
- `src/render/native-v2-template-renderer.js`: resolve native template columns by rendered horizontal position.
- `builder.html`: strengthen print page sizing, containment and break-inside rules.
- `tests/m218-multipage-a4-preview.test.js`: cover absolutely positioned content extending beyond the template root.
- `tests/m178-m187/real-integrated-fragment-browser.test.js`: cover T01-style aside-left/main-right column geometry.

## Validation status

Pending exact-head GitHub Actions validation. The change is not considered verified until the browser tests pass.

## Production verification still required

After merge and deployment, repeat the user's real T01 Simple template scenario and confirm:
1. Editor page count matches Chrome's physical PDF page count.
2. Page 2 contains the correct continuation and no blank/duplicate page.
3. Custom sections set to the visual right column appear in the visual right column.
4. Save/reload retains section placement.
5. One-page, two-page and long-content cases remain correct.

Do not mark the live regression resolved from source tests alone.

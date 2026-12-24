# J04.01 — CV Builder V2 Native Template Inventory

**Audit date:** 2026-12-24  
**Scope:** Current Native V2 catalog. This inventory is not visual, browser, pagination, or export certification.

| Template | Catalog ID suffix | Catalog version | Photo | Source asset |
|---|---|---:|---|---|
| T01 Modern Minimalist — ATS V2 | `t01-modern-minimalist-cv-design_ats` | 2.2.2 | No | `t01-modern-minimalist-cv-design_ats.html` |
| T01 Modern Minimalist — Simple V2 | `t01-modern-minimalist-cv-design_simple` | 2.1.0 | Yes | `t01-modern-minimalist-cv-design_simple.html` |
| T01 Modern Minimalist — Native V2 | `t01-modern-minimalist-cv-design_modern` | 2.0.0 | Yes | `t01-modern-minimalist-cv-design_modern.html` |
| T02 Professional CV — Native V2 | `t02-professional-cv-design_modern` | 2.0.0 | Yes | `t02-professional-cv-design_modern.html` |
| T03 Professional CV — Native V2 | `t03-professional-cv-design_modern` | 2.0.0 | Yes | `t03-professional-cv-design_modern.html` |
| T04 Modern Blue Corporate — Native V2 | `t04-modern-blue-corporate_modern` | 2.0.0 | Yes | `t04-modern-blue-corporate_modern.html` |
| T05 Simple CV Graphic/Web Designer — Native V2 | `t05-simple-cv-graphic-web-designer_modern` | 2.0.0 | Yes | `t05-simple-cv-graphic-web-designer_modern.html` |
| T06 Professional CV Graphic Designer — Native V2 | `t06-professional-cv-graphic-designer_modern` | 2.0.0 | Yes | `t06-professional-cv-graphic-designer_modern.html` |
| T07 Professional CV Store Manager/Incharge — Native V2 | `t07-professional-cv-store-manager-incharge_modern` | 2.0.0 | Yes | `t07-professional-cv-store-manager-incharge_modern.html` |

All source assets reside in `src/templates/assets/v2/`. The T01 ATS catalog source path includes a cache query suffix; the physical asset path is the same HTML filename.

## Capability and evidence handling

All nine entries declare Native V2 compatibility and supported-section metadata. Catalog output declarations describe configured capabilities; they are not proof of end-to-end output certification. The capability evidence fields `v1VisualEquivalence`, `browserMeasurement`, `paginationEvidence`, and `exportEvidence` remain explicit and must not be promoted from pending without corresponding evidence.

## Known follow-up

The T01 Simple catalog version is 2.1.0 while its HTML root declares 2.1.1. This is a metadata parity defect assigned to J04.02; the inventory records both source facts rather than hiding the discrepancy.

## Acceptance

- [x] Nine catalog entries identified.
- [x] Unique IDs, required metadata, explicit evidence fields, and source-asset existence covered by `test:j04-01`.
- [x] Pending visual/export evidence remains pending.
- [ ] T01 Simple catalog/HTML version parity — J04.02.

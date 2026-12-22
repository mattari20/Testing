# J04.01 — CV Builder V2 Template Inventory

**Audit basis:** `src/templates/v2-native-template-catalog.js`  
**Inventory date:** 2026-12-22  
**Scope:** Current Native V2 catalog only. This is an inventory and evidence register, not a visual or export certification.

## Catalog inventory

| Template | Catalog ID suffix | Version | Profile photo | Source asset |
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

All source assets are under `src/templates/assets/v2/`. The ATS T01 source path has a cache-version query suffix in the catalog; the physical asset is the same-named HTML file.

## Catalog-level capability notes

- The catalog declares web, PDF, print, DOCX, and online CV outputs in its common defaults, with explicit DOCX exclusions for the T01 ATS and T01 Simple variants.
- All nine entries declare Native V2 compatibility and searchable discovery metadata.
- T01 ATS declares an ATS-oriented profile and machine readability.
- T01 Simple and the T01 Native variant declare profile-photo support; T01 ATS does not.
- T02–T07 declare profile-photo support.
- Catalog declarations are not proof of end-to-end output certification.

## Evidence status requiring later certification

The catalog currently carries capability fields including `v1VisualEquivalence`, `browserMeasurement`, `paginationEvidence`, and `exportEvidence`. Several templates still declare visual equivalence and/or export evidence as pending. Those fields must remain pending until their corresponding evidence is produced and reviewed.

## J04.01 acceptance checks

- [x] All nine current Native V2 catalog entries identified.
- [x] Catalog IDs and versions recorded.
- [x] Source asset paths and photo support recorded.
- [x] Capability evidence fields identified without promoting pending statuses.
- [x] Automated integrity checks added for unique IDs, source asset existence, and required catalog metadata.

## Out of scope

No visual redesign, template conversion, template version bump, source asset modification, export certification, or release approval is included in this inventory job.

# R7.3 — V2 Backup and Rollback Readiness

**Date:** 2026-12-24  
**Target:** Hostinger `public_html/cv-builder-v2/` only  
**Repository baseline:** `fbfe6cc26da106b614acad24217e1b639d6ede53`

## 1. Scope and safety

This checkpoint covers only the deployed CV Builder V2 directory and its source-controlled release. The V1 directory is outside scope and must remain untouched.

No production files, folders, credentials, database records, or deployment settings were changed during this checkpoint.

## 2. Evidence inspected

### Source-control recovery

- The production application is maintained in GitHub repository `mattari20/Testing` on `release/cv-builder-v2-production`.
- The previous production branch baseline before this documentation checkpoint is recorded as `fb37cbfd1929c893a0051eef78255111779b5357`.
- PR #172 (R7.2 evidence) was merged; merge commit: `fbfe6cc26da106b614acad24217e1b639d6ede53`.
- Exact-head CV Workspace Validation for PR #172 passed in run `51556470455`.
- The V2 deployment workflow uses FTPS and GitHub Actions secrets for connection credentials.

Git history provides a recoverable source snapshot. It does not, by itself, prove that the currently deployed Hostinger directory has a restorable file backup.

### Deployment workflow inspection

The existing workflow `.github/workflows/deploy-cv-builder-v2.yml`:

- Deploys on pushes to `release/cv-builder-v2-production` and manual workflow dispatch.
- Uses FTPS (port 21) with GitHub Actions secrets.
- Uploads from the repository root to the configured server directory.
- Excludes Git metadata, workflows, dependencies, docs, tests and package-management files.
- Has no explicit pre-deployment Hostinger backup step, backup artifact creation, or automated rollback operation.

Therefore a successful deployment run is not proof that a pre-deployment backup exists or that rollback has been rehearsed.

### User-supplied V2 backup archive — 2026-12-24

The user supplied `cv-builder-v2 2026 12 24 1453.zip` as the current manual backup for this V2 target. The archive was inspected in an isolated local validation workspace; no live Hostinger files were changed.

- Archive size: 951,543 bytes (approximately 929 KiB).
- SHA-256: `93bfb39a6f52c127a6362286555df51c8cbe86238d0f721cfdd15e847ece0e79`.
- ZIP CRC/integrity test: PASS; no corrupt member was reported.
- Safe extraction test: PASS; all 1,024 files extracted successfully from 1,070 archive entries (46 directory entries).
- Archive scope: one top-level `cv-builder-v2/` directory; no V1 directory or sibling top-level directory was present.
- Required V2 entry files `index.html`, `builder.html`, and `README.md` are present.
- No `.sql`, `.db`, `.sqlite`, or `.sqlite3` database dump was included. This report does not assume a database is or is not required; database backup scope must be confirmed separately if V2 depends on an external database.

This verifies the archive's internal integrity and that it can be extracted. It does not independently verify the Hostinger source path, prove the archive is a complete mirror of the live directory, or demonstrate a successful restore into a safe test target.

## 3. Required V2 backup evidence

Before R7.3 can pass, establish one recoverable snapshot of the current production V2 directory:

1. In Hostinger, use the supported website backup facility to create or identify a backup point covering the V2 website files. If using File Manager archive/download instead, capture the complete `cv-builder-v2` directory only.
2. Record the backup timestamp, backup identifier or archive filename, and the exact target path `public_html/cv-builder-v2/`.
3. Confirm the backup is available for restoration or that the archive can be downloaded and opened. A screenshot of the successful backup record or archive listing is acceptable evidence.
4. Keep the backup outside the live V2 directory where possible, so deployment synchronization cannot overwrite it.
5. Do not include or expose FTP passwords, tokens, private keys, or other secrets in screenshots or documentation.

No backup should be created by modifying the live application files. Do not touch any other directory.

## 4. Controlled rollback procedure

If a future V2 deployment causes a critical regression:

1. Stop further deployments to the V2 target.
2. Record the affected deployment run, deployed commit SHA, time and observed failure.
3. Preserve the current failing V2 directory as evidence before restoration, if feasible.
4. Restore the recorded Hostinger backup to `public_html/cv-builder-v2/` using Hostinger's supported restore process. Confirm the restore target carefully before executing.
5. If the issue is a source-code regression and the previous source snapshot is required, use the recorded known-good Git commit. Do not force-push or rewrite production history. Prepare a reviewed revert/rollback PR or a controlled restoration commit on the production branch.
6. Run the CV Workspace Validation and Template Gallery Validation workflows for the rollback source.
7. Deploy the reviewed rollback commit through the existing V2 deployment workflow.
8. Verify the V2 entry page, editor, template gallery, save, preview and export paths in production.
9. Record the rollback outcome and keep the backup until the incident is closed.

A Git revert restores source history but does not automatically restore Hostinger files unless a deployment of that reverted source succeeds. A Hostinger backup restores files but does not automatically roll back Git history. Both recovery paths must remain documented.

## 5. R7.3 acceptance checklist

| Requirement | Current state | Evidence needed |
|---|---|---|
| Known-good V2 Git commit recorded | PASS | Production baseline and PR #172 merge SHA recorded above |
| V2-only backup target identified | PASS | `public_html/cv-builder-v2/` confirmed by user and Hostinger screenshot |
| Automated backup in deploy workflow | NOT PROVIDED | No automatic backup step exists |
| Hostinger V2 backup point/archive | PASS — user-supplied archive | User supplied `cv-builder-v2 2026 12 24 1453.zip` as the current V2 backup; Hostinger path/provenance not independently inspected |
| Backup archive integrity | PASS | ZIP CRC test and isolated extraction passed; SHA-256 recorded in Section 2 |
| Restore into a safe target | PENDING | No restore was attempted; verify only in a separate staging/restore target |
| Rollback procedure documented | PASS | Section 4 above |
| Rollback rehearsal | NOT PERFORMED | Do not rehearse against production; only a safe staging/restore target if available |
| V2 post-restore smoke test | PENDING | Production smoke evidence after a real restore, or safe staging restore test |

## 6. R7.3 result

**R7.3 — PARTIAL, not PASS.**

The Git source recovery reference and rollback procedure are documented. A user-supplied V2 archive has passed ZIP integrity and isolated extraction checks. However, Hostinger path/provenance has not been independently inspected, no restore into a safe target has been performed, and the deployment workflow has no explicit backup/rollback automation.

**R7.3 remains PARTIAL.** The archive evidence closes the missing-file-archive and archive-integrity items, but it does not prove a successful restore or post-restore smoke test. No production backup or restore was initiated by this task.

## 7. Scope confirmation

This task is V2-only. No inspection or modification of the separate V1 directory is required or authorized.

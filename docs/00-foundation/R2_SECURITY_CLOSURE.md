# R2 — Security Closure

## Purpose

Close the repository-side portion of the V1/V2 security release gate without claiming production actions that require external access.

## Verified current-main scan

The current `main` branch was checked for the previously identified secret indicators:

- `password`
- `DB_HOST`
- `DB_PASSWORD`
- `api_key`
- `secret`
- `BEGIN PRIVATE KEY`

No matches were found in the current repository content during the latest reconciliation.

## What this does not prove

A current-content scan cannot prove:

- historical Git history is free of the old V1 credentials;
- production credentials have been rotated/revoked;
- deployed configuration no longer contains the exposed credentials;
- third-party systems no longer accept the old credentials.

These remain external release gates.

## Required production action

The credentials previously exposed by the V1 tracking/reporting files must be rotated/revoked in the production environment.

The actual credential values are intentionally not recorded here.

## Required history verification

The repository history must be reviewed for the old credential-bearing V1 files and any other secret material. If historical exposure is confirmed, the production credentials must be considered compromised regardless of current-main cleanliness.

## V2 rule

No production secret may be placed in V2 source, fixtures, tests, documentation, or browser evidence.

## R2 result

**Repository-content security gate: PASS for the checked indicators.**

**Production credential rotation/revocation: OPEN.**

**Historical secret verification: OPEN.**

R2 therefore remains **CONDITIONAL** until the external production and history actions are evidenced.


## Owner-approved credential-rotation exception — 2026-12-31

The owner reviewed the existing Hostinger FTP account configuration and confirmed that the dedicated account is already restricted to:

`/public_html/cv-builder-v2`

The owner explicitly instructed that this existing account must not be rotated, changed, deleted, or recreated for this release. This is recorded as an owner-approved exception to the planned credential-rotation action. The existing account and its GitHub Actions secret values are to remain unchanged.

This exception is a documented risk-acceptance decision only. It does **not** establish that any previously exposed credential is safe, does not prove that old credentials have been revoked, and does not close the historical Git-history review.

The following R2 evidence remains required before R2 can be marked PASS:

1. Complete authoritative review of repository history for previously exposed credentials and other secret material.
2. If historical exposure of the currently active FTP credential is confirmed, stop deployment and return to the owner for a security decision. Do not silently rotate or replace the account against the owner's instruction.
3. Verify that the active GitHub Actions secrets correspond to the existing restricted V2 FTP account without revealing their values.

**R2 status remains CONDITIONAL.** The owner-approved exception removes the expectation that the existing FTP account will be changed, but it does not waive the unresolved historical secret review or establish R2 PASS.

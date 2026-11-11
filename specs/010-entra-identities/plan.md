# Implementation plan

Branch codex/010-entra-identities, 2026-11-11. See spec.md.

## Technical context

Use existing TypeScript, Fastify, Prisma 7, jose and React on Node 24.
Add nullable unique tenant/object UUID columns to AuthAccessUser. Bind sessions
to the verified pair, use account UUID actor keys for bound SSO users and retain
local/legacy compatibility. No dependencies or new public admin endpoints.

## Constitution check

Identity and migration logic lives in services using the singleton Prisma client.
Shared auth bootstrap carries actorKey. Preserve historical snapshots.
Regression tests and validate.ps1 all precede commit and deployment.
Research and design checks pass with no constitution deviations.

## Structure

Add entraIdentity and entraMigration services, a directory-verifying CLI, SQL
migration and regression tests. Wire existing auth/session/office context and
AuthGate. Fix fallback ordering to join vote identity to preferences.
Migration rewrites historical keys and trained model feature names atomically.

## Rollout

Verify Graph mappings, back up production, build app and migrate images before
service changes, deploy, migrate 24 SSO users, update bootstrap admin address and
verify original UUIDs, roles, offices, history counts and application health.
Keep the local test login by explicit user instruction.

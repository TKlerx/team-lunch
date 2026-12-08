# Stable Entra identities and tenant migration

Created 2026-11-11. Branch `codex/010-entra-identities`. Source BACKLOG-017.

## User scenarios and testing

### US1 — Retain account identity through SSO changes (P1)

An SSO user signs in with a validated tenant/object pair and keeps the same
application account, privileges and lunch data after their sign-in name changes.
An unrelated object using an existing email cannot inherit that account.

Acceptance scenarios cover missing or malformed object IDs, different tenants,
email collisions, new pending users, changed usernames, revoked sessions and
unchanged local authentication. Bound SSO activity uses the existing account UUID.

### US2 — Carry verified Paiqo accounts into the new tenant (P1)

An operator verifies exact new UPNs and immutable object IDs through Microsoft
Graph before applying an atomic migration. Existing account UUIDs, roles,
approval/block status and office memberships survive. Existing pending target
accounts are reconciled. Orders, votes, preferences and recommendation history
remain accessible. Historical name/email evidence remains intact.

The NAS inventory contains 25 old-domain accounts. Microsoft Graph verified 24
enabled Member objects in the configured destination tenant.
The user explicitly excluded local `tklerx-test@paiqo.com`, whose target has no
directory object. Preserve its login and password hash.

## Requirements

- FR-001 Store nullable tenant/object UUID columns with a unique paired constraint
  and an all-or-neither database check on the existing access account.
- FR-002 Only validated ID-token claims can establish a runtime SSO identity.
  Existing accounts require explicit verified linking. New users enter approval.
- FR-003 Bind protected sessions to the stored tenant/object pair. Retired tenant
  sessions cannot regain access after migration. Local login keeps working.
- FR-004 Resolve bound SSO activity through the stable account UUID in both client
  and server, including creator ownership and preference/history reads.
- FR-005 Migration verifies exact mappings and expected counts, fails atomically
  on ambiguous identities or conflicting unique history, supports dry-run and
  safe retry, records an audit event, and preserves historical display evidence.
- FR-006 Back up production before deployment/mutation, invalidate existing SSO
  sessions, verify accounts/memberships/history counts and application health.

## Success criteria

All 24 verified users retain their original account UUID, role, offices and
history. All three admins remain admins. The local test account remains usable.
Identity regression tests and project validation pass before deployment.

## Realtime

Deployment restarts the app and closes existing SSE connections. Sessions with
retired identities expire on reconnect. Auth bootstrap returns the stable actor
key so ownership controls use the same identity as server authorization.

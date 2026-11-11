# Verification

Run focused server identity, migration, callback and fallback tests, then
`pwsh -File ./validate.ps1 all`. Schema changes require Prisma migrate dev first.

The migration CLI performs directory verification before a dry-run transaction.
Apply only after a verified production backup. Restart/redeploy the app and
verify health, 24 bound identities, three retained admins, unchanged original
UUIDs/memberships and history counts, and the local test login.

Run the operator CLI against the target database with the Entra app credentials
and tenant ID set. The app registration needs permission to read the target users.

```sh
pnpm exec tsx scripts/migrate-entra-users.ts --from-domain paiqo.com \
  --to-domain paiqo.onmicrosoft.com --exclude tklerx-test@paiqo.com --count 24
```

The default run rolls back after validating all writes. Add `--apply` to commit.
Keep the app stopped between the final backup and commit so legacy sessions
cannot write email-keyed activity during the cutover. Update `AUTH_ADMIN_EMAIL`
to the verified new bootstrap address before restarting. Compare source account
UUIDs, access flags, office membership sets and history counts to the new rows.

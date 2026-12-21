# Tasks

## US1 and US2 implementation

- [x] T001 Implement schema, verified SSO identity/session resolution, stable
  actor keys, transactional directory-verified migration and identity-dependent
  fallback behavior in src/server, src/client, prisma, scripts and tests.
  Run focused tests and validate.ps1 all, then commit.

  Prisma migrate dev passed on the disposable database. Focused auth and ordering
  tests passed. The aggregate gate passed on 2026-11-11 with 99 files and 1,525
  tests, 86.30% line and 77.64% branch coverage. The optional live Graph mail
  smoke was disabled for the successful run.

## Production rollout

- [x] T002 Verify NAS mappings, back up production, deploy the validated change,
  migrate the 24 verified users, verify retained UUIDs/roles/offices/history and
  local test login, and record evidence here.

  Deployed `1f831c5` to the NAS on 2026-11-11. Verified the PostgreSQL archive at
  `/home/timo/docker/team-lunch/backups/postgres/entra-identity-20261111T092334Z/before.dump`
  with 24 table-data entries. The dry run and transactional apply succeeded.
  Microsoft Graph independently confirmed all 24 persisted tenant/object pairs
  after deployment. Before/after comparisons retained 24 original UUIDs, three
  admins, 24 office memberships, 185 orders, 204 votes and the linked preference
  and recommendation history. The two pending duplicate rows were merged.
  The local test credential fingerprint matched and the local fallback admin
  remained approved. The bootstrap admin is `tklerx@paiqo.onmicrosoft.com`.
  App and database health passed with zero app restarts. Live browser sign-in
  was not exercised during rollout.

Dependencies are T001 then T002. Implementation and mutation run sequentially.

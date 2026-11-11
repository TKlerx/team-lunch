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

- [ ] T002 Verify NAS mappings, back up production, deploy the validated change,
  migrate the 24 verified users, verify retained UUIDs/roles/offices/history and
  local test login, and record evidence here.

Dependencies are T001 then T002. Implementation and mutation run sequentially.

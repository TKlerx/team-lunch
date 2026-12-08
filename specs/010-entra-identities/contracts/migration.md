# Operator migration contract

Each mapping requires a successful Graph lookup with an exact target UPN, enabled
Member status and unique object UUID in the configured tenant. The default run
rolls back. `--apply` commits the batch atomically. Conflicting access, local
credentials or unique history abort the transaction. Retries preserve UUIDs.

Auth bootstrap includes optional `user.actorKey`. A bound SSO session must match
the stored tenant/object pair, configured tenant and account session version.

# Data model

AuthAccessUser gains nullable UUID entraTenantId and entraObjectId. The pair is
unique and must be wholly present or absent. Existing UUIDs remain unchanged.
Bound users use that UUID as their stable actor key. Legacy/local users keep
email keys. Sessions contain the verified pair and session version.

Migration retains the source account and reconciles a pending target duplicate.
All identity keys are rewritten to the retained UUID. Historical label/email
snapshots are preserved. Unique conflicts roll back the entire batch.

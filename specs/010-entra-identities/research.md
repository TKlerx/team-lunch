# Research

Use the existing access UUID and add a unique nullable Entra tenant/object pair.
Microsoft recommends the combined tid/oid identity. Runtime email collisions
require operator linking. Existing local/unbound activity remains compatible.

All protected session entrypoints were traced through authIdentity, auth routes
and officeContext. The client stores its actor key from auth bootstrap.
Historical keys include creator columns, preference keys and recommendation
model feature names. Fallback ordering currently joins nickname to preferences;
it must resolve the vote actor key when processing bound SSO accounts.

Graph lookups verified exact target UPN, enabled status and Member type for 24
accounts. The local test account is excluded by explicit user instruction.

Source https://learn.microsoft.com/en-us/entra/identity-platform/claims-validation

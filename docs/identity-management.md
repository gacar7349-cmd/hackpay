# Identity and access management

`src/security/identity.ts` implements the local IAM model. It stores identity
metadata and key versions, never raw passwords or API keys.

Supported identity kinds:

- player
- merchant
- service
- employee
- administrator

An identity has a zone, roles, direct permissions, an active flag and an
optional expiry. A session captures the current key version. Rotating a key
therefore invalidates every older session without needing to enumerate or
expose secrets.

Authorization checks all of the following:

1. session exists and is not revoked;
2. session has not expired;
3. identity is active and not expired;
4. session key version equals the current identity key version;
5. identity zone matches a requested zone, if one is required;
6. a direct or role permission matches the requested action/resource.

The public merchant API continues to use its existing API-key contract for
backwards compatibility. The IAM service is used by security administration,
service identities and future creator integration; it does not pretend that
the local API key is a multiplayer identity token.

Administrative endpoints:

```text
GET  /v1/security/identities
POST /v1/security/sessions/{id}/revoke
POST /v1/security/identities/{id}/rotate-key
POST /v1/security/services/{id}/rotate-key
```

All require the local admin header and return metadata only.

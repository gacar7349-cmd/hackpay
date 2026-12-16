# Application architecture

Phase 4 adds a small application ecosystem around the existing payment and
security core. The applications are views and controlled entry points into one
shared `EnterpriseRuntime`; they do not contain a second ledger or a second
authentication implementation.

```text
HackHub SDK lifecycle
        |
        +-- Websites: merchant, developer, intranet, identity, support,
        |              status, admin and checkout
        +-- Desktop apps: Sentinel, Network Manager, Financial Operations,
        |                  Forensics, Administration and Service Desk
        +-- Phone apps: Wallet, Authenticator and Security Mobile
        |
        +-- EnterpriseRuntime
                +-- PaymentService / OfflineBackend
                +-- ServiceMesh
                +-- SecurityControlPlane
                +-- employee, ticket and maintenance registry
                +-- virtual operations and payment sandbox
```

The shared runtime prevents a portal from inventing data that is not present in
the payment service. Merchant pages mask API keys, while the key itself is
never rendered into public HTML. Administrative views expose bounded local
diagnostics only.

The current applications are registered with the installed SDK decorators:
`RegisterWebsite`, `RegisterApp` and `RegisterPhoneApp`. Their HTML assets are
bundled by `scripts/build.mjs` and are served inside the SDK WebView sandbox.

No application claims to be an external website, an OS application or a
multiplayer authority. The runtime remains an offline simulation until a
creator-owned online adapter is supplied.

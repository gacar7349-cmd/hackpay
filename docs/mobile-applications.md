# Mobile applications

Three SDK `PhoneApp` registrations are included:

- HackPay Wallet: local buyer and checkout status.
- HackPay Authenticator: identity/session information and key-version state.
- HackPay Security Mobile: alerts and incident status for on-call play.

They use the SDK `PhoneApp` and `RegisterPhoneApp` surfaces with the existing
mobile HTML bridge. They are intentionally read-oriented. A future creator
integration can add signed approval flows, but client-side phone actions must
never directly move money or modify the authoritative ledger.

The SDK also exposes native phone messaging. HackPay does not send unsolicited
messages in Phase 4; notifications remain a later, rate-limited gameplay
adapter. This keeps local tests deterministic and avoids turning background
activity into fake security evidence.

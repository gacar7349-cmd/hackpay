# Known issues and boundaries

- Native in-game website, desktop, phone, DNS, HTTP, Wireshark, Borp Proxy,
  scheduler and Save/Reload checks are not executable from the local Node test
  runner and remain `NOT RUN` until manually checked in HackHub.
- The installed Content SDK is `@hotbunny/hackhub-content-sdk@0.27.0`; its
  community-mod surface does not provide an authoritative multiplayer ledger,
  player identity provider, or native Heat/Police/IDS/IPS API.
- `CreatorOnlineBackend` and its async contracts are integration contracts and
  local test mocks, not a live multiplayer service.
- `SaveStorage` is per-save persistence, not a transactional shared database.
  HackPay uses versioned snapshots and recovery checks but cannot claim remote
  atomic commits.
- Local load tests use synthetic identities and in-memory state. They are not
  evidence for thousands of simultaneous online players.
- The application templates are safe structured DOM views, but the SDK's
  actual WebView rendering must still be checked in-game.
- Phase-8.5 local load tests persist complete synthetic snapshots and measure
  scheduler work, but they still run in one cooperative Node.js process.
- A separate legal/privacy process, creator data controller, and authoritative
  online deletion/export contract are still required before online release.

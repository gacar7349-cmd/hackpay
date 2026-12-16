# HackPay — Creator Integration Summary

HackPay is an offline-compatible virtual payment infrastructure mod. Phase 7 adds explicit contracts for a future authoritative creator service: identity resolution, capability negotiation, asynchronous finance operations, versioned world state, deduplicated events and scheduler ownership.

The repository does not contain a multiplayer server, does not bypass HackHub restrictions and does not claim that local SaveStorage or the mock transport is authoritative. The creator must provide the server-side identity, ledger, persistence, concurrency, security and Online World integration.

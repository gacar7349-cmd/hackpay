# HackPay SDK compatibility matrix

This document records what HackPay can prove from the installed Content SDK
(`@hotbunny/hackhub-content-sdk@0.27.0`) and what remains an integration
contract or an unverified game feature.

The installed declaration file is the source of truth for this build. The
official SDK documentation describes the same public APIs at
https://docs.hotbunny.dev/hackhub/.

| Area                 | Actual SDK surface                                                              | HackPay use                                                                 | Boundary                                                                         |
| -------------------- | ------------------------------------------------------------------------------- | --------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Mod lifecycle        | `Bootstrap`, `RegisterModPackage`, `OnModPackageLoaded`, `OnModPackageUnloaded` | `src/index.ts`                                                              | Content-mod lifecycle only                                                       |
| HTTP server          | `Http.registerHost`, `Http.createServer`, `Http.json`, `Http.html`              | `hackpay.test`, `gateway.hackpay.test`, internal hosts and `shop-demo.test` | Simulated in-game HTTP server                                                    |
| Server HTTP client   | `Http.fetch`, `HttpContext.fetch`                                               | Shop-to-provider calls and webhooks                                         | Server-origin requests are not player-proxy requests                             |
| Network              | `Network.createSubnetNetwork`, `getSubnet`, `registerDomain`, `removeDomain`    | Host IPs, domains and HTTP ports                                            | A saved subnet can outlive a mod unload; this is not a real OS network           |
| Service mesh         | HackPay `ServiceMesh` over `Http.fetch`                                         | Identity, zones, retries, timeouts and bounded queues                       | Mod-owned enforcement; not a native firewall or authoritative server             |
| HTTP events          | `Http.Request`, `Http.Response`, `Http.Intercepted`                             | Security audit monitor                                                      | Event telemetry, not raw socket access                                           |
| Packet events        | `NetworkPacketTransfer`                                                         | Wireshark-related audit                                                     | Only packets emitted by the game simulation are visible                          |
| Wireshark events     | `Wireshark.Started`, `Wireshark.Stopped`                                        | Capture monitoring and alerts                                               | Does not provide a packet-capture API to the mod                                 |
| Bank events          | `Bank.Transfer`                                                                 | Settlement telemetry                                                        | HackPay's offline ledger remains separate from the native bank                   |
| Database events      | `Database.Connected`, `Database.DataUpdate`                                     | Database-change telemetry                                                   | No claim that HackPay controls every native database                             |
| Persistence          | `Storage`, `SaveStorage`, `Variables`, `SharedStorage`                          | Not yet used for authoritative ledger state                                 | Persistence is available to mods, but does not make the mod authoritative online |
| Scheduling           | `Scheduler.register`, `schedule`, `scheduleAt`, `cancel`                        | Reserved for future save-resilient jobs                                     | Requires explicit lifecycle registration on every load                           |
| Terminal             | Native RabbitOS commands such as `curl`, `nslookup`, `ping`                     | Used as a client of the HTTP/network simulation                             | HackPay does not register RabbitOS commands                                      |
| In-game scripting    | SDK TypeScript/JavaScript mod code                                              | Used for the mod implementation                                             | No proof that arbitrary player scripts can call this mod's private objects       |
| Multiplayer ledger   | No authoritative creator backend in the Content SDK                             | `CreatorOnlineBackend` defines an adapter contract                          | Not implemented and must not be presented as working multiplayer support         |
| Online World systems | Game features such as heat, police, IDS, crews and PvP                          | No direct calls currently made                                              | Native availability for community mods must be confirmed per API/event           |

## Important conclusions

- `Http` is a real simulated server surface: requests can come from the
  browser, terminal, proxy or another server, and the HTTP events are emitted
  for those exchanges.
- `HttpContext.fetch` is specifically a server-to-server request and is not
  visible as if the player personally issued it through the proxy.
- Wireshark visibility is therefore evidence of a simulated network exchange,
  not proof of real TCP/TLS sockets or an external internet connection.
- `CreatorOnlineBackend` is only an interface boundary. The current mod still
  boots `OfflineBackend` and reports `backend: offline`.
- The Phase 2 service mesh is deliberately reported as `native-simulated`: its
  transport uses the SDK HTTP client, while service identity, zones and
  capacity are enforced by HackPay.
- The official building guide states that mods do not run in multiplayer. A
  future creator-side adapter is required before shared-world financial state
  can be considered authoritative.

## Verification commands

```bash
npm ls @hotbunny/hackhub-content-sdk --depth=0
npm run typecheck
npm test
npm run build
```

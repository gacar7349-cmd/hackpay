# HackPay SDK compatibility matrix

This document records what HackPay can prove from the installed Content SDK
(`@hotbunny/hackhub-content-sdk@0.27.0`) and what remains an integration
contract or an unverified game feature.

The installed declaration file is the source of truth for this build. The
official SDK documentation describes the same public APIs at
https://docs.hotbunny.dev/hackhub/.

| Area                 | Actual SDK surface                                                                            | HackPay use                                                                 | Boundary                                                                          |
| -------------------- | --------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Mod lifecycle        | `Bootstrap`, `RegisterModPackage`, `OnModPackageLoaded`, `OnModPackageUnloaded`               | `src/index.ts`                                                              | Content-mod lifecycle only                                                        |
| HTTP server          | `Http.registerHost`, `Http.createServer`, `Http.json`, `Http.html`                            | `hackpay.test`, `gateway.hackpay.test`, internal hosts and `shop-demo.test` | Simulated in-game HTTP server                                                     |
| Server HTTP client   | `Http.fetch`, `HttpContext.fetch`                                                             | Shop-to-provider calls and webhooks                                         | Server-origin requests are not player-proxy requests                              |
| Network              | `Network.createSubnetNetwork`, `getSubnet`, `registerDomain`, `removeDomain`, `resolveDomain` | Host IPs, domains and HTTP ports                                            | A saved subnet can outlive a mod unload; this is not a real OS network            |
| Native firewall      | `Network.getFirewall`, `addFirewallRule`, `removeFirewallRule`, `isRequestBlocked`            | Public reachability inspection and safe allow rules                         | Real native surface when a firewall exists; logical segmentation remains separate |
| Service mesh         | HackPay `ServiceMesh` over `Http.fetch`                                                       | Identity, zones, retries, timeouts and bounded queues                       | Mod-owned enforcement; not a native firewall or authoritative server              |
| HTTP events          | `Http.Request`, `Http.Response`, `Http.Intercepted`                                           | Security audit monitor                                                      | Event telemetry, not raw socket access                                            |
| Packet events        | `NetworkPacketTransfer`                                                                       | Wireshark-related audit                                                     | Only packets emitted by the game simulation are visible                           |
| Wireshark events     | `Wireshark.Started`, `Wireshark.Stopped`                                                      | Capture monitoring and alerts                                               | Does not provide a packet-capture API to the mod                                  |
| Bank events          | `Bank.Transfer`                                                                               | Settlement telemetry                                                        | HackPay's offline ledger remains separate from the native bank                    |
| Database events      | `Database.Connected`, `Database.DataUpdate`                                                   | Database-change telemetry                                                   | No claim that HackPay controls every native database                              |
| Persistence          | `Storage`, `SaveStorage`, `Variables`, `SharedStorage`                                        | Not used for authoritative ledger state                                     | Persistence is available to mods, but does not make the mod authoritative online  |
| Phase 5 save state   | `SaveStorage.get/set/remove`                                                                  | Per-save enterprise, operation, job and reward snapshots                    | Native SDK persistence; schema validation and limits are mod-owned                |
| Scheduling           | `Scheduler.register`, `schedule`, `scheduleAt`, `cancel`                                      | Daily security lifecycle checks                                             | Save-resilient; handler is registered on every load                               |
| IAM / IDS / SIEM     | No native namespace in installed types                                                        | Mod-owned security control plane                                            | Explicit local simulation until creator APIs exist                                |
| Terminal             | Native RabbitOS commands such as `curl`, `nslookup`, `ping`                                   | Used as a client of the HTTP/network simulation                             | HackPay does not register RabbitOS commands                                       |
| In-game scripting    | SDK TypeScript/JavaScript mod code                                                            | Used for the mod implementation                                             | No proof that arbitrary player scripts can call this mod's private objects        |
| Multiplayer ledger   | No authoritative creator backend in the Content SDK                                           | `CreatorOnlineBackend` defines an adapter contract                          | Not implemented and must not be presented as working multiplayer support          |
| Online World systems | Game features such as heat, police, IDS, crews and PvP                                        | No direct calls currently made                                              | Native availability for community mods must be confirmed per API/event            |
| Websites             | `Website`, `RegisterWebsite`, `WebsitePageDefinition`, HTML assets and exports                | Eight HackPay corporate sites                                               | Native in-game WebView; not an external internet server                           |
| Desktop applications | `App`, `RegisterApp`, `DefaultSize`, `Store`/`Unlocked`                                       | Sentinel, Network Manager, Finance, Identity Manager, Forensics, Admin and Service Desk | Native app registration; data is supplied by the local enterprise runtime         |
| Phone applications   | `PhoneApp`, `RegisterPhoneApp` and mobile WebView                                             | Wallet, Authenticator and Security Mobile                                   | Native phone app registration; financial writes remain server-controlled          |
| Desktop widgets      | `Desktop.addWidget`                                                                           | Reserved for a future compact status widget                                 | Officially typed but not required by Phase 4                                      |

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
- Native firewall calls are real SDK calls, but only run when the target IP has
  a native firewall. The logical firewall is never mislabeled as the game's
  firewall.
- The official building guide states that mods do not run in multiplayer. A
  future creator-side adapter is required before shared-world financial state
  can be considered authoritative.
- The Phase 4 websites and applications use official SDK registration surfaces.
  Their business data comes from a mod-owned `EnterpriseRuntime`; this is not
  a native employee, CRM or multiplayer service.
- The installed declarations contain no native community-mod API for heat,
  police, IDS/IPS, attack records, rootkits, backdoors, crews or bug bounties.
  Phase 4 therefore keeps those as creator integration contracts.
- Phase 5 player tools are HTTP endpoints implemented by HackPay. They are not
  new RabbitOS commands and do not imply arbitrary code execution or filesystem
  access for player scripts.

## Verification commands

```bash
npm ls @hotbunny/hackhub-content-sdk --depth=0
npm run typecheck
npm test
npm run build
```

## Phase 6 verification

Phase 6 uses the same official surfaces only: `SaveStorage` through the local
`StateStore` adapter for per-save snapshots, and `Scheduler` only for the
bounded daily lifecycle callback. Treasury, budgets, fee contracts, rewards,
settlement and job handlers are mod-owned data structures. No new native
financial, multiplayer, IDS, police or Heat API is claimed.

## Phase 7 status

The installed `@hotbunny/hackhub-content-sdk@0.27.0` types and current official
documentation expose simulated HTTP/Network, events, apps, SaveStorage and
Scheduler surfaces. They do not expose an authoritative creator ledger,
server-side player identity provider or community-mod multiplayer transport.
Phase 7 therefore adds contracts under `src/online/` and keeps
`CREATOR_AUTHORITATIVE` disabled until a creator provider negotiates the
required capabilities.

## Phase 8 status

Phase 8 does not add a new native SDK claim. The five expert scenarios,
reward-budget accounting, enterprise applications and local lifecycle/load
drivers are mod-owned functionality. They use the existing typed `Website`,
`App`, `PhoneApp`, `Http`, `Network`, `Events`, `Scheduler` and `SaveStorage`
surfaces where applicable. Native rendering, packet visibility and save/reload
remain `NOT RUN` until manually verified in the target HackHub installation.

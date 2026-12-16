# Native game integration

## Confirmed SDK surfaces

The installed `@hotbunny/hackhub-content-sdk@0.27.0` types and current
documentation confirm these integrations:

- `Http.registerHost`, `Http.createServer`, `Http.fetch` for simulated HTTP;
- `Network.createSubnetNetwork`, `registerDomain`, `resolveDomain` and
  `getSubnet` for the network graph;
- `Network.getFirewall`, `addFirewallRule`, `removeFirewallRule` and
  `isRequestBlocked` for native firewall inspection and safe rule application;
- `Events.on` for HTTP, packet, database, bank and Wireshark lifecycle events;
- `Scheduler.register` and `schedule` for bounded save-resilient checks;
- `Storage`, `SaveStorage` and `Variables` exist, but are not used as the
  authoritative ledger in this phase.

## Not claimed

No supported Content SDK namespace was found for a creator-authoritative
identity provider, native IDS/IPS event stream, heat, police case, attack
record, rootkit, backdoor, crew or multiplayer ledger adapter. HackPay does
not invent those APIs. The corresponding local modules are explicitly
simulation contracts and can later consume creator-provided events.

## Visibility

The official HTTP guide states that registered hosts resolve through the
simulated network and that `Http.fetch` travels through DNS, firewall and the
player proxy. The same guide distinguishes server-made requests from requests
that a player can hold in an interception queue. Therefore the repository
records SDK HTTP events but still requires manual in-game verification of the
exact Wireshark and Borp visibility for server-origin calls.

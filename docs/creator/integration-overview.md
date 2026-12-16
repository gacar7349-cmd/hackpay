# HackPay Creator Integration

HackPay Phase 7 liefert Verträge und einen lokalen Integrationstest-Mock. Eine autoritative Multiplayer-Anbindung ist nicht enthalten. Der Creator muss Identität, Finanzbuchhaltung, Weltzustand, Events, Scheduler und Persistenz serverseitig bereitstellen.

Betriebsmodi: `OFFLINE_LOCAL`, `INTEGRATION_TEST` und `CREATOR_AUTHORITATIVE`. Der letzte Modus wird nur nach Capability Negotiation mit Identity, Payments, Ledger und Persistence aktiviert.

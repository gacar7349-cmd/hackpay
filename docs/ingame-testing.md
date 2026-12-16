# Manuelle Ingame-Validierung

Automatisiert geprüft sind TypeScript-Kompilierung, Offline-Zahlungen, Persistenz, Economy-Invarianten und die Mock-Transport-Schnittstelle. Native Ingame-Ergebnisse werden nicht vorgetäuscht.

1. Mod installieren und HackHub starten.
2. RabbitOS: `curl http://hackpay.test/v1/health` und die Händler-/Payment-Regression aus README ausführen.
3. Im Netzwerkmonitor Quelle und Ziel auf `*` lassen, Trace starten und danach `curl http://hackpay.test/v1/health` ausführen.
4. Prüfen, ob ein HTTP-/TCP-Eintrag für `hackpay.test` erscheint. Wenn kein Eintrag erscheint, ist die native Sichtbarkeit in dieser Spielversion nicht bestätigt.
5. Admin-/Sentinel-Anwendung öffnen und prüfen, ob Economy, Treasury, Budgets und Sicherheitsereignisse aus den Runtime-Daten erscheinen.
6. Save erstellen, Spiel neu laden und erneut prüfen, dass Zahlung, Budget und Settlement nicht doppelt gebucht wurden.

Die Kompatibilität der nativen HTTP-, Netzwerk-, Scheduler- und SaveStorage-Funktionen hängt von der installierten SDK-/Spielversion ab. `curl`, `nslookup`, Wireshark und Borp Proxy werden nur als im Spiel beobachtete Werkzeuge bewertet, nicht durch lokale Tests ersetzt.

## Ergänzende Phase-2/3/4/5-Prüfungen

```text
curl -H "x-admin-key: hackpay-local-admin" http://hackpay.test/v1/monitor/topology
curl -H "x-admin-key: hackpay-local-admin" http://hackpay.test/v1/security/status
curl -H "x-admin-key: hackpay-local-admin" http://hackpay.test/v1/security/policies
curl -H "x-admin-key: hackpay-local-admin" http://hackpay.test/v1/security/firewall
curl -H "x-admin-key: hackpay-local-admin" http://hackpay.test/v1/security/identities
curl -H "x-player-id: player-demo" http://hackpay.test/v1/player/reference
curl -H "x-player-id: player-demo" "http://hackpay.test/v1/player/events?page=1&page_size=10"
curl -H "x-player-id: player-demo" http://hackpay.test/v1/player/operations
curl -H "x-player-id: player-demo" http://hackpay.test/v1/player/jobs
```

Öffne außerdem die registrierten Merchant-, Developer-, Intranet-, Identity-,
Support-, Status-, Admin- und Checkout-Websites sowie die Desktop-/Phone-Apps.
Sentinel und Forensics müssen dieselben begrenzten SIEM-Daten wie die Admin-
Endpunkte zeigen; Financial Operations muss den Runtime-Zustand zeigen.

Für Wireshark/Borp Proxy gilt: Capture starten, einen Test-Checkout ausführen,
Capture stoppen und Quelle, Ziel, Zeit, Protokoll und Korrelations-ID notieren.
Die Mod meldet keine native Sichtbarkeit als bestanden, solange dieser Test in
der Ziel-Spielversion nicht manuell beobachtet wurde. Native IDS-, Police-,
Heat- und Multiplayer-Zustände bleiben Creator-seitige Integrationspunkte.

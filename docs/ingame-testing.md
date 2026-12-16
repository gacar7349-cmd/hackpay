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

## Phase-8-Szenarien

Die folgenden Prüfungen sind als manuelle Ingame-Validierung auszuführen; sie
sind im lokalen Node-Test nicht enthalten und daher bis zur Durchführung
`NOT RUN`:

1. Öffne Developer Portal und die Operations-/Administration-Ansicht.
2. Starte eine virtuelle Operation für `player-demo`.
3. Starte Instanzen von Payment Infrastructure Investigation, Financial
   Reconciliation und Long-Term Monitoring.
4. Sammle die im Szenario genannten Evidence-IDs aus den zugänglichen
   Runtime-Ansichten und prüfe, dass ein unvollständiges Finding abgewiesen
   wird.
5. Speichere, lade den Spielstand neu und prüfe `stateVersion`, Evidenz und
   Findings.
6. Wiederhole die Prüfung für Enterprise Security Research und Enterprise
   Incident mit autorisierten Rollen.

Erwartet werden nachvollziehbare Statuswechsel, keine automatische Belohnung
durch einen einzelnen Terminalbefehl und keine Änderung des autoritativen
Spielerledgers. Screenshots oder Erfolgswerte dürfen erst nach tatsächlicher
Durchführung eingetragen werden.

## Phase 8.5 – Performance und Datenschutz

Lokale Prüfungen:

```text
npm run audit:phase85
npm run lifecycle:phase8
npm run loadtest:phase8
```

Diese Befehle prüfen lokale Ressourcen, vollständige Snapshot-Rundreisen,
Scheduler-Verarbeitung und begrenzte Historien. Sie ersetzen keine native
Ingame-Prüfung. Für HackHub zusätzlich Save erstellen, neu laden und prüfen,
dass Zahlungen, Settlements, Jobs und Szenarien weder verloren gehen noch
doppelt verarbeitet werden. Native Netzwerk- und UI-Ergebnisse bleiben bis
zur tatsächlichen Durchführung `NOT RUN`.

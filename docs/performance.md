# Performance und Belastungstests

Die Phase-5-Abfrage bleibt als Regressionstest erhalten. Der Phase-6-Test ist als gemischter synthetischer Test vorgesehen: Gebührenberechnung, Event-Abfragen, Job-Metadaten, Budgetreservierungen, Rewards und Persistenz werden pro Identitätsgröße kombiniert.

Die Messung muss zwischen sequenzieller, asynchroner und echter paralleler Arbeit unterscheiden. Ergebnisse eines lokalen Tests sind keine Aussage über Multiplayer-Skalierbarkeit. Hardware, Node-Version, Datensatzgröße und Speicherverbrauch werden zusammen mit den Messwerten dokumentiert.

## Phase-6-Lauf am 16.12.2026

Umgebung: Node.js `v24.16.0`, Windows, sequenzielle lokale Node-Ausführung, synthetische Daten, keine HackHub-Netzwerk- oder Multiplayer-Verbindung.

```text
identities  elapsedMs  throughput/s  averageMs  medianMs  p95Ms  p99Ms  errors  heapUsedMb  persistenceMs
100         5.358      18664.03      0.0410     0.0119    0.1238 1.3755 0       4.56        0.1953
1000        26.145     38248.38      0.0245     0.0047    0.1000 0.5310 0       8.25        0.2596
10000       276.919    36111.68      0.0272     0.0108    0.0970 0.2152 0       24.85       1.1626
```

Der Hot Path ist bewusst in-memory; ein separater Snapshot-Schritt misst JSON-Persistenz. `queueLength` und `schedulerMs` sind in diesem Test `N/A`, weil keine Queue und kein Scheduler ausgeführt werden. Das Ergebnis ist ein lokaler Regressionstest und kein Nachweis für 10.000 gleichzeitig verbundene Spieler.

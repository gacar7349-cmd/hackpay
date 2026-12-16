# Performance und Belastungstests

Die Phase-5-Abfrage bleibt als Regressionstest erhalten. Der Phase-6-Test ist als gemischter synthetischer Test vorgesehen: Gebührenberechnung, Event-Abfragen, Job-Metadaten, Budgetreservierungen, Rewards und Persistenz werden pro Identitätsgröße kombiniert.

Die Messung muss zwischen sequenzieller, asynchroner und echter paralleler Arbeit unterscheiden. Ergebnisse eines lokalen Tests sind keine Aussage über Multiplayer-Skalierbarkeit. Hardware, Node-Version, Datensatzgröße und Speicherverbrauch werden zusammen mit den Messwerten dokumentiert.

## Phase-6-Lauf am 16.12.2026

Umgebung: Node.js `v24.16.0`, Windows, sequenzielle lokale Node-Ausführung, synthetische Daten, keine HackHub-Netzwerk- oder Multiplayer-Verbindung.

```text
identities  elapsedMs  throughput/s  averageMs  medianMs  p95Ms  p99Ms  errors  heapUsedMb  persistenceMs
100         5.514      18135.33      0.0448     0.0093    0.1695 1.4088 0       4.59        0.8124
1000        41.119     24319.84      0.0383     0.0071    0.1707 0.7308 0       9.04        0.5511
10000       367.227    27231.11      0.0355     0.0135    0.1303 0.2831 0       23.29       2.0863
```

Der Hot Path ist bewusst in-memory; ein separater Snapshot-Schritt misst JSON-Persistenz. Das Ergebnis ist ein lokaler Regressionstest und kein Nachweis für 10.000 gleichzeitig verbundene Spieler.

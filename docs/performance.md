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

Der frühere Test ist als historische Baseline erhalten. Seit Phase 8.5 misst `npm run loadtest:phase8` eine tatsächliche lokale Domain-Arbeitslast mit Payment-/Refund-Lebenszyklen, Rewards, Budgetreservierungen, Jobs, vollständigem Snapshot und echter Scheduler-Ausführung. Die Ausführung bleibt ein kooperativer Node-Prozess und ist kein Nachweis für parallele Multiplayer-Serververarbeitung.

## Phase-8.5-Lauf am 16.12.2026

Umgebung: Node.js `v24.16.0`, Windows, 32 kooperative Worker, synthetische lokale Daten.

```text
identities  elapsedMs  throughput/s  medianMs  p95Ms  p99Ms  errors  heapUsedMb  schedulerMs  persistenceMs  snapshotBytes
100         17.944     5572.89       0.0222    0.2422 1.7134 0       6.50        1.0170       4.3713         190465
1000        103.744    9639.13       0.0163    0.1366 0.3858 0       14.71       1.1171       40.5176        1527630
10000       1042.786   9589.69       0.0217    0.1280 0.3223 0       138.08      1.3594       429.5169       13100745
```

Die neue Messung ist wegen des realistischeren Workloads nicht direkt mit der historischen Baseline vergleichbar. Alle Werte sind lokal synthetisch; native Ingame- und Multiplayer-Messungen bleiben `NOT RUN`.

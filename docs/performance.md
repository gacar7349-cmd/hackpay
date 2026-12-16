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
100         78.824     1268.66       0.0365    0.6729 4.1884 0       6.46        27.5497      13.4330        181419
1000        185.197    5399.66       0.0288    0.2529 1.6580 0       16.87       4.7956       72.0327        1500431
10000       1078.882   9268.85       0.0265    0.1661 0.3324 0       128.23      1.2725       415.5327       13073546
```

Die neue Messung ist wegen des realistischeren Workloads nicht direkt mit der historischen Baseline vergleichbar. Alle Werte sind lokal synthetisch; native Ingame- und Multiplayer-Messungen bleiben `NOT RUN`.

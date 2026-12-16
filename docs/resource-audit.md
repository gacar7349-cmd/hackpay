# Resource Audit – Phase 8.5

## Reproduzierbarkeit

Ausführen:

```text
npm run audit:phase85
npm run lifecycle:phase8
npm run loadtest:phase8
```

`audit:phase85` misst eine repräsentative lokale StateStore-Rundreise. Der Loadtest verwendet echte lokale Payment-, Refund-, Reward-, Budget-, Job- und Snapshot-Objekte. Kein Ergebnis ist ein Ingame- oder Multiplayer-Nachweis.

## Baseline des vorherigen Tests

Der alte Phase-8-Test verarbeitete Gebühren, Events, Budgetreservierungen und Rewards, speicherte aber nur aggregierte Zähler. `schedulerMs` und `queueLength` waren künstliche Messgrößen beziehungsweise keine produktive Scheduler-Ausführung.

## Behobene Engpässe

- Speicheradapter nutzen eine native Clone-Implementierung mit JSON-Fallback und behalten Isolation.
- `PlayerJobScheduler.runDue()` gibt eine kompakte Zusammenfassung statt der vollständigen Jobliste zurück.
- Job-Ergebnisse werden pro Scheduler-Batch persistiert, nicht nach jedem einzelnen Zwischenschritt.
- Player-Job-Abfragen filtern vor dem Klonen über `listByOwner`.
- Anwendungsexporte können kompakte, begrenzte Datenansichten anfordern.
- Operationen und abgeschlossene Szenarien besitzen begrenzte In-Memory-Historien.

## Ergebnis des aktuellen 365-Tage-Laufs

```text
periods: 13
rewards: 365
operations: 250 (Retention-Limit)
scenarios: 250 (Retention-Limit)
peakHeapUsedMb: 42.12
finalHeapUsedMb: 12.65
peakSnapshotBytes: 365125
full state reload: passed
```

Die Retention-Limits gelten nur für abgeschlossene oder nicht aktive Gameplay-Historie. Finanzielle Auditdaten und Idempotenzdaten werden nicht durch diese Regeln gelöscht.

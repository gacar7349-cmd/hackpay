# Resource Management

## Begrenzungen

- Security-Events und Alerts: begrenzte SOC-Historie.
- Service-Mesh-Exchanges: begrenzte Netzwerkdiagnostik.
- Jobs: maximal 250 gespeicherte Jobs, Ergebnisse und Fehler pro Job begrenzt.
- Operationen: maximal 250 Runtime-/Persistenzhistorien; terminale Einträge werden zuerst entfernt.
- Expert-Szenarien: maximal 250 Historieneinträge; aktive Szenarien werden bei der Bereinigung geschützt.
- Event-Abfragen: begrenzte Seiten- und Ergebnisgrößen.
- Anwendungsansichten: standardmäßig kompakte Seiten mit maximal 50 Einträgen.

## Nicht pauschal bereinigen

Zahlungen, Ledger-Buchungen, Idempotenzreferenzen, Kontostände und Reward-Ansprüche dürfen nicht durch generische TTL-Logik gelöscht werden. Für diese Daten sind fachliche Migrationen, Reconciliation und Creator-seitige Aufbewahrungsregeln erforderlich.

## Scheduler

Der Scheduler arbeitet ereignis-/fälligkeitsbasiert. Es gibt keinen Timer pro Spieler oder Job. `runDue()` verarbeitet nur fällige Jobs und persistiert die Änderungen gebündelt.

## Phase-9-Scheduler-Grenzen

Der Standard-Scheduler verarbeitet höchstens 50 Jobs beziehungsweise 50
Runtime-Einheiten pro Aufruf. Die Auswahl wird nach Besitzer-Identität
abwechselnd verteilt. Überschüssige Jobs werden auf den nächsten Lauf
zurückgestellt und nicht verworfen. Ereignisjobs werden über
`triggerEvent()` ausgeführt; die Runtime verbindet derzeit die bestätigten
Payment-Events `payment.created`, `payment.paid` und `payment.refunded`.

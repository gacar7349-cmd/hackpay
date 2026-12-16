# Technical Data Inventory

| Kategorie        | Inhalt                                 | Personenbezug             | Speicherort                   | Zugriff                         |
| ---------------- | -------------------------------------- | ------------------------- | ----------------------------- | ------------------------------- |
| Spieleridentität | pseudonyme Spiel-ID                    | möglich                   | Runtime/Creator-Vertrag       | berechtigte Spieler-/Adminpfade |
| Händler          | virtuelle Händler-ID, Vertrag, API-Key | nein/synthetisch          | Payment-/Save-State           | Händler/Admin                   |
| Zahlungen        | IDs, Beträge, Status, Referenzen       | indirekt über Spieler-ID  | OfflineBackend/PaymentService | Händler/Admin, begrenzt         |
| Ledger/Treasury  | Buchungen und Kontostände              | nein, außer Referenzen    | StateStore/SaveStorage        | Finance/Admin                   |
| Security         | Events, Alerts, Incidents, Evidenz     | indirekt über Identitäten | Runtime/SIEM                  | Security/Admin                  |
| Jobs/Operations  | Definitionen, Status, Ergebnisse       | über Besitzer-ID          | StateStore                    | Besitzer/Admin                  |
| UI-Daten         | kompakte Projektionen                  | abhängig vom Quellsystem  | nur im App-Aufruf             | jeweilige Rolle                 |

Es werden keine realen Namen, E-Mail-Adressen, Telefonnummern, Kreditkarten-, Bank-, Standort- oder Hardwaredaten benötigt oder absichtlich erhoben.

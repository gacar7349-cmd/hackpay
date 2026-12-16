# Storage Architecture

HackPay verwendet drei klar getrennte Ebenen:

1. `MemoryStateStore` für lokale Tests und reproduzierbare Integrationstests.
2. `SaveStateStore` für den lokalen HackHub-Spielstand über die bestätigte `SaveStorage`-Schnittstelle.
3. Einen späteren Creator- bzw. autoritativen Persistenzvertrag, der derzeit nicht implementiert ist.

Die Adapter speichern versionierte fachliche Snapshots. Es gibt keine behauptete Datenbanktransaktion. Idempotente Referenzen, Schema-Migrationen, Validierung und Wiederherstellung begrenzen Fehler zwischen zwei Speichervorgängen.

Die Clone-Grenze bleibt absichtlich erhalten: Ein geladener Zustand darf die intern gespeicherte Version nicht über Objektaliasing verändern. `structuredClone` ist eine Laufzeitoptimierung, kein Wegfall der Isolation.

Große, unveränderliche Datenmengen werden für Anwendungen nicht automatisch vollständig exportiert. Anwendungsexporte verwenden kompakte Ansichten; Admin- und Finanzabfragen behalten ihre vollständige fachliche Sicht.

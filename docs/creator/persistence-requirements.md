# Persistence Requirements

SaveStorage ist lokale per-Save-Persistenz, keine gemeinsame Multiplayer-Datenbank. Der Creator-Transport benötigt atomare serverseitige Snapshots oder Transaktionen, Schema-Migrationen, Recovery, Ereignisreihenfolge und Idempotenz über Neustarts hinweg.

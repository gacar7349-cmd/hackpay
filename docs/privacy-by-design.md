# Privacy by Design

HackPay verarbeitet synthetische Spiel- und Finanzdaten. Pseudonyme Spieler-IDs können trotzdem personenbezogene Daten darstellen. Deshalb gilt:

- Keine externen Analytics- oder Tracking-Dienste.
- Keine realen Bank-, Karten-, Kontakt-, Standort- oder Hardwaredaten.
- API-Keys, Session-Tokens, Secrets und Autorisierungsheader werden nicht in Diagnoseantworten ausgegeben.
- Eventdaten werden für Spieleransichten redigiert und paginiert.
- Admin- und Finance-Daten werden nur über geschützte Pfade bereitgestellt.
- Virtuelle Mitarbeiter- und Unternehmensdaten bleiben synthetisch.
- Löschung oder Export gemeinsamer Finanzdaten darf Ledger-Invarianten nicht zerstören und benötigt Creator-Regeln.

Technisch vorbereitet sind kompakte Datenprojektionen, Redaction, begrenzte Historien, Save-State-Isolation und lokale Datenabfragen. Nicht implementiert sind ein rechtlich vollständiger Betroffenenprozess, eine Online-Datenverantwortlichkeit und eine autoritative Creator-Löschung.

Diese Dokumentation behauptet keine vollständige DSGVO-Konformität. Artikel 5, 25 und 32 DSGVO müssen vor einer Online-Veröffentlichung mit dem Creator und zuständigen Verantwortlichen bewertet werden.

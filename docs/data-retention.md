# Data Retention

| Datenbereich         | Zweck                           | Strategie                                           |
| -------------------- | ------------------------------- | --------------------------------------------------- |
| Zahlungen und Ledger | Finanzielle Nachvollziehbarkeit | fachliche Aufbewahrung; keine generische TTL        |
| Idempotenzreferenzen | Schutz gegen doppelte Buchungen | zusammen mit dem fachlichen Zahlungsdatensatz       |
| Sessions und Tokens  | Zugriffskontrolle               | Ablauf und Widerruf                                 |
| Security Events      | SIEM/Forensik                   | begrenzte SOC-Historie, Creator-Regeln erforderlich |
| Jobs                 | Spielerautomation               | 250 Jobs, Ergebnisse/Fehler begrenzt                |
| Operationen          | Langzeit-Gameplay               | 250 Historieneinträge, terminale zuerst             |
| Szenarien            | Gameplay-Fortschritt            | 250 Historieneinträge, aktive geschützt             |
| UI-Diagnostik        | Darstellung/Analyse             | paginiert und bedarfsgerecht                        |

Diese Regeln sind technische Spielregeln, keine rechtliche Aufbewahrungsberatung. Für eine Online-Veröffentlichung müssen Creator-Verantwortlichkeit, Zweck und Rechtsgrundlage separat geklärt werden.

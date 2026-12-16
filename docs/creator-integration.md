# Creator-Integration

`CreatorOnlineFinanceTransport` ist ein expliziter Integrationsvertrag für ein späteres autoritatives Creator-Backend. `MockOnlineFinanceTransport` prüft lokal Idempotenz und Versionsantworten; er ist kein Multiplayer-Server.

Der Offline-Mod bleibt für lokale Tests aktiv. Online-Zahlungsstatus, autoritative Identitäten, serverweite Budgets und Multiplayer-Persistenz können erst durch eine vom Creator bereitgestellte Transportimplementierung verbindlich werden. Heat, Polizei, Crews und native Ermittlungsmechaniken bleiben ebenfalls Creator-seitige Integrationspunkte, sofern keine SDK-Schnittstelle verfügbar ist.

Der Creator-Transport muss authentifizierte Spieler- und Händleridentitäten, atomare Transfers, persistente Idempotenz, Ereignisreihenfolge, Versionsprüfungen, serverseitige Job-Quoten, Reward-Budgets und Recovery nach Neustarts bereitstellen. Das Content SDK stellt dafür keinen autoritativen Online-Server bereit. Die aktuelle Mock-Implementierung testet nur den Vertrag lokal und wird nicht automatisch in HackHub als Multiplayer-Backend aktiviert.

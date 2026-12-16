# Player Tooling und Scripting-Grenzen

`VirtualJobManager` speichert weiterhin Job-Metadaten. Phase 6 ergänzt eine Allowlist aus sicheren Handlern: Event Query, Aggregation, Service Monitor, Sandbox Analyse, Operationsüberwachung, Händlerbericht, Settlement-Bericht und Benachrichtigung.

Ein Job wählt `taskType` und JSON-`taskInput`; der Mod evaluiert weder JavaScript noch TypeScript aus Spielerdaten. Native RabbitOS-Skripte sind eine getrennte Laufzeit und werden dadurch nicht simuliert. Ein vollständiger Spielerskript-Interpreter ist nicht Teil dieses Mods.

Spielerprogramme verwenden die öffentliche HTTP-Oberfläche, nicht private Klassen. Relevante lokale Endpunkte sind `GET /v1/player/reference`, `GET /v1/player/events`, `GET/POST /v1/player/operations`, `GET/POST /v1/player/jobs` und `GET /v1/player/sandbox`. Schreibvorgänge benötigen Idempotenz beziehungsweise begrenzte Ressourcen. Ein `503` darf nicht als erfolgreiche Zahlung behandelt werden; Zugangsdaten gehören nicht in Logs oder Screenshots.

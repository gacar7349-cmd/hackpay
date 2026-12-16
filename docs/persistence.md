# Persistenz

Der Offline-Payment-Backend speichert Konten, idempotente Transferbelege und das Ledger über den konfigurierten `StateStore`. `PaymentService` speichert Händler, Zahlungen, Idempotenzschlüssel und Checkout-Sessions. Economy, Budgets, Händlerverträge, Settlement-Batches, Perioden, Rewards und Jobs nutzen eigene Schlüssel.

Im Spiel verwendet `SaveStateStore` die offizielle per-Save-Schnittstelle `SaveStorage`; lokal verwenden Tests `MemoryStateStore`. Die Speicherung ist synchron. Zustände werden an der Speichergrenze weiterhin isoliert kopiert; moderne Laufzeiten verwenden dafür `structuredClone`, ältere Laufzeiten fallen auf JSON-Klonierung zurück. Der SDK-Speicher bietet keine Datenbanktransaktion; deshalb verhindern stabile Referenzen doppelte Buchungen und fehlerhafte Snapshots werden verworfen beziehungsweise auf Defaults zurückgeführt.

Jobs und Operationen besitzen begrenzte Historien. Abgeschlossene Operationen und nicht aktive Szenarien werden bei Überschreitung der Retentionsgrenze entfernt; finanzielle Ledger-, Zahlungs- und Idempotenzdaten werden davon nicht pauschal gelöscht. Die Grenze ist eine lokale Speicherstrategie und kein Beweis für serverseitige Persistenz.

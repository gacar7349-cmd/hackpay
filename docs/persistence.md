# Persistenz

Der Offline-Payment-Backend speichert Konten, idempotente Transferbelege und das Ledger über den konfigurierten `StateStore`. `PaymentService` speichert Händler, Zahlungen, Idempotenzschlüssel und Checkout-Sessions. Economy, Budgets, Händlerverträge, Settlement-Batches, Perioden, Rewards und Jobs nutzen eigene Schlüssel.

Im Spiel verwendet `SaveStateStore` die offizielle per-Save-Schnittstelle `SaveStorage`; lokal verwenden Tests `MemoryStateStore`. Die Speicherung ist JSON-basiert und synchron. Der SDK-Speicher bietet keine Datenbanktransaktion; deshalb verhindern stabile Referenzen doppelte Buchungen und fehlerhafte Snapshots werden verworfen beziehungsweise auf Defaults zurückgeführt.

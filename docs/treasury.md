# Treasury und Double Entry

`EnterpriseTreasury` führt einen begrenzten Kontenplan, Journalbuchungen und Reservierungen. Eine Buchung enthält Debitkonto, Creditkonto, Betrag, Periode, Referenz und optional das auslösende Sicherheitsereignis.

Wichtige Konten sind Operating Cash, Merchant Payables, Settlement Clearing, Fee Revenue, Refund Liabilities, Betriebs-/Security-/Infrastructure-/Payroll-Kosten, Risk Reserves und Gameplay Reward Reserves.

Jede Referenz ist idempotent. Reservierungen reduzieren die verfügbare Liquidität, ohne den Kontostand vorzeitig als Aufwand zu buchen. Der Treasury-Snapshot wird über den konfigurierten `StateStore` gespeichert. Die lokale Speicherung ist synchron und JSON-basiert; sie ist keine relationale Datenbanktransaktion.

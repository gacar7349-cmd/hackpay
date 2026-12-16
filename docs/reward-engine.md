# Advanced Reward Engine

Belohnungen besitzen Typ, Operation, Spieler, Budget, Periode, Anspruchsgrundlage, Validierungsstatus, Buchungsreferenz und Idempotenzschlüssel. Periodische Ansprüche verwenden daher Spieler + Operation + Reward-Typ + Periode und blockieren nicht fälschlich alle späteren Perioden.

Gameplay-Budgets sind begrenzt und getrennt vom autoritativen Zahlungs-Ledger. Die alte Reward-Speicherform bleibt lesbar; Budgets werden zusätzlich separat gespeichert, damit bestehende Saves kompatibel bleiben.

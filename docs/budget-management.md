# Budget Management

Budgets gehören einer Abteilung und einer Abrechnungsperiode. Die Zustände sind `draft`, `approved`, `frozen` und `closed`.

Reservierung und Verbrauch prüfen jeweils die verfügbare Summe. Eine Referenz kann nicht zweimal reservieren oder ausgeben. Die Runtime verwendet stabile Budget-IDs pro Periode und Abteilung. Dadurch überlebt der Budgetplan einen Save/Reload ohne doppelte Mittelzuweisung.

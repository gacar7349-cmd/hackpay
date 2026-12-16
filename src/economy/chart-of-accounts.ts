export type TreasuryAccountCategory =
  | "operating_cash"
  | "merchant_payables"
  | "settlement_clearing"
  | "fee_revenue"
  | "refund_liabilities"
  | "operating_expenses"
  | "security_expenses"
  | "infrastructure_expenses"
  | "payroll_expenses"
  | "risk_reserves"
  | "gameplay_reward_reserves"
  | "retained_earnings";

export interface ChartAccountDefinition {
  accountId: string;
  name: string;
  category: TreasuryAccountCategory;
  normalBalance: "debit" | "credit";
}

export const DEFAULT_CHART_OF_ACCOUNTS: ChartAccountDefinition[] = [
  {
    accountId: "treasury.operating_cash",
    name: "Operating Cash",
    category: "operating_cash",
    normalBalance: "debit",
  },
  {
    accountId: "treasury.merchant_payables",
    name: "Merchant Payables",
    category: "merchant_payables",
    normalBalance: "credit",
  },
  {
    accountId: "treasury.settlement_clearing",
    name: "Settlement Clearing",
    category: "settlement_clearing",
    normalBalance: "debit",
  },
  {
    accountId: "treasury.fee_revenue",
    name: "Fee Revenue",
    category: "fee_revenue",
    normalBalance: "credit",
  },
  {
    accountId: "treasury.refund_liabilities",
    name: "Refund Liabilities",
    category: "refund_liabilities",
    normalBalance: "credit",
  },
  {
    accountId: "treasury.operating_expenses",
    name: "Operating Expenses",
    category: "operating_expenses",
    normalBalance: "debit",
  },
  {
    accountId: "treasury.security_expenses",
    name: "Security Expenses",
    category: "security_expenses",
    normalBalance: "debit",
  },
  {
    accountId: "treasury.infrastructure_expenses",
    name: "Infrastructure Expenses",
    category: "infrastructure_expenses",
    normalBalance: "debit",
  },
  {
    accountId: "treasury.payroll_expenses",
    name: "Payroll Expenses",
    category: "payroll_expenses",
    normalBalance: "debit",
  },
  {
    accountId: "treasury.risk_reserves",
    name: "Risk Reserves",
    category: "risk_reserves",
    normalBalance: "debit",
  },
  {
    accountId: "treasury.gameplay_reward_reserves",
    name: "Gameplay Reward Reserves",
    category: "gameplay_reward_reserves",
    normalBalance: "debit",
  },
  {
    accountId: "treasury.retained_earnings",
    name: "Retained Earnings",
    category: "retained_earnings",
    normalBalance: "credit",
  },
];

import { EnterpriseTreasury } from "./treasury.js";

export interface LiquidityForecast {
  availableCash: number;
  reservedCash: number;
  openPayables: number;
  expectedRevenue: number;
  expectedExpenses: number;
  securityReserve: number;
  projectedBalance: number;
  constrained: boolean;
}

export class LiquidityService {
  constructor(private readonly treasury: EnterpriseTreasury) {}

  forecast(input: {
    expectedRevenue: number;
    expectedExpenses: number;
  }): LiquidityForecast {
    if (
      ![input.expectedRevenue, input.expectedExpenses].every(
        Number.isSafeInteger,
      ) ||
      input.expectedRevenue < 0 ||
      input.expectedExpenses < 0
    )
      throw new Error(
        "Liquidity forecast values must be non-negative integers",
      );
    const liquidity = this.treasury.getLiquidity();
    const projectedBalance =
      liquidity.availableCash +
      input.expectedRevenue -
      liquidity.merchantPayables -
      input.expectedExpenses -
      liquidity.riskReserves;
    return {
      availableCash: liquidity.availableCash,
      reservedCash: liquidity.reservedCash,
      openPayables: liquidity.merchantPayables,
      expectedRevenue: input.expectedRevenue,
      expectedExpenses: input.expectedExpenses,
      securityReserve: liquidity.riskReserves,
      projectedBalance,
      constrained: projectedBalance < 0,
    };
  }
}

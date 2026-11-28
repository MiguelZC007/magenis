export interface StockOrigin {
  lotId: string | null;
  quantity: number;
}

export interface AvailableOrigin extends StockOrigin {
  lotNumber: number | null;
}

export interface ProductOrigins {
  productId: string;
  origins: StockOrigin[];
}

export interface StockAdjustmentInput {
  requestId: string;
  quantity: number;
  reason: string;
  origins?: StockOrigin[];
}

export interface LotInput {
  id: string;
  purchaseDate: string;
  cost: number;
}

export interface LotSummary extends LotInput {
  number: number;
  received: number;
  remaining: number;
  averageCost: number | null;
}

export interface LotDetail extends LotSummary {
  lines: {
    productId: string;
    name: string;
    received: number;
    remaining: number;
    linked: boolean;
  }[];
}

export interface ExpenseInput {
  id: string;
  date: string;
  concept: string;
  amount: number;
  lotId: string | null;
}

export interface Expense extends ExpenseInput {
  lotNumber: number | null;
}

export interface ProfitTotals {
  sales: number;
  investment: number;
  expenses: number;
  soldCost: number;
  salesWithUnknownCost: number;
  unitsWithUnknownCost: number;
  balance: number;
  profit: number;
}

export interface LotRecovery extends ProfitTotals {
  lotId: string;
  lotNumber: number;
  recovered: number;
  recoveryTarget: number;
  pending: number;
}

export interface ProfitReport extends ProfitTotals {
  lots: LotRecovery[];
}

/**
 * Type definitions for Prediction Market system
 */

export interface Market {
  title: string;
  q_yes: string; // Decimal string
  q_no: string; // Decimal string
  b: string; // Decimal string (liquidity parameter)
  volume: string; // Decimal string
  fees: string; // Decimal string
  status: 'open' | 'resolving' | 'resolved' | 'cancelled';
  outcome: 'yes' | 'no' | null;
  last_updated: FirebaseFirestore.Timestamp;
  aux?: {
    exp_q_yes?: string;
    exp_q_no?: string;
  };
}

export interface User {
  email?: string;
  balance: string; // Decimal string
  is_admin?: boolean;
  created_at: FirebaseFirestore.Timestamp;
  address?: string; // For wallet-based auth
}

export interface Trade {
  user_id: string;
  market_id: string;
  side: 'yes' | 'no';
  amount_paid: string; // Total debited (cost + fee)
  cost_before_fee: string;
  fee_amount: string;
  delta_shares: string;
  avg_price: string;
  q_yes_before: string;
  q_no_before: string;
  q_yes_after: string;
  q_no_after: string;
  p_before: string; // Probability before trade
  p_after: string; // Probability after trade
  created_at: FirebaseFirestore.Timestamp;
  idempotency_key?: string;
}

export interface Position {
  user_id: string;
  market_id: string;
  side: 'yes' | 'no';
  shares: string; // Decimal string
  cost_total: string; // Sum of costs before fee
  fees_total: string; // Sum of fees
  avg_price: string; // Weighted average
  created_at: FirebaseFirestore.Timestamp;
  updated_at: FirebaseFirestore.Timestamp;
  settled: boolean;
}

export interface LedgerEntry {
  user_id?: string; // Optional for platform fees
  market_id?: string; // Optional
  trade_id?: string; // Optional
  kind: 'debit' | 'credit' | 'fee' | 'payout' | 'refund';
  amount: string; // Decimal string
  balance_before: string;
  balance_after: string;
  meta?: {
    reason?: string;
    trade_id?: string;
    [key: string]: any;
  };
  created_at: FirebaseFirestore.Timestamp;
}

// API Request/Response types
export interface TradeEstimateRequest {
  user_id: string;
  market_id: string;
  side: 'yes' | 'no';
  amount: string; // Spend amount S
}

export interface TradeEstimateResponse {
  cost_before_fee: string;
  fee: string;
  delta_shares: string;
  avg_price: string;
  p_after: string; // Probability after trade
  p_before: string; // Probability before trade
}

export interface TradeBuyRequest {
  user_id: string;
  market_id: string;
  side: 'yes' | 'no';
  amount: string; // Spend amount S
  idempotency_key: string;
}

export interface TradeSellRequest {
  user_id: string;
  market_id: string;
  side: 'yes' | 'no';
  delta_shares: string; // Shares to sell
  idempotency_key: string;
}

export interface TradeResponse {
  trade_id: string;
  user_id: string;
  market_id: string;
  side: 'yes' | 'no';
  amount_paid: string;
  cost_before_fee: string;
  fee_amount: string;
  delta_shares: string;
  avg_price: string;
  p_before: string;
  p_after: string;
  created_at: string;
}

export interface BalanceAdjustRequest {
  delta: string; // Decimal string
  reason: string;
  idempotency_key?: string;
}

export interface MarketResolveRequest {
  outcome: 'yes' | 'no';
}


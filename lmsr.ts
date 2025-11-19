/**
 * LMSR (Logarithmic Market Scoring Rule) AMM Implementation
 * 
 * All calculations use Decimal.js for arbitrary precision arithmetic.
 * All inputs and outputs are Decimal instances or decimal strings.
 */

import Decimal from 'decimal.js';

// Configure Decimal.js for high precision
Decimal.set({ precision: 50, rounding: Decimal.ROUND_HALF_UP });

/**
 * Cost function: C(q_yes, q_no) = b * ln(exp(q_yes / b) + exp(q_no / b))
 */
export function costFunction(q_yes: Decimal, q_no: Decimal, b: Decimal): Decimal {
  if (q_yes.isZero() && q_no.isZero()) {
    return new Decimal(0);
  }
  
  const exp_q_yes_b = q_yes.dividedBy(b).exp();
  const exp_q_no_b = q_no.dividedBy(b).exp();
  const sum = exp_q_yes_b.plus(exp_q_no_b);
  const ln_sum = sum.ln();
  
  return b.times(ln_sum);
}

/**
 * Compute instantaneous prices (probabilities)
 * p_yes = exp(q_yes / b) / (exp(q_yes / b) + exp(q_no / b))
 * p_no = 1 - p_yes
 */
export function computePrices(q_yes: Decimal, q_no: Decimal, b: Decimal): {
  p_yes: Decimal;
  p_no: Decimal;
} {
  if (q_yes.isZero() && q_no.isZero()) {
    return { p_yes: new Decimal(0.5), p_no: new Decimal(0.5) };
  }
  
  const exp_q_yes_b = q_yes.dividedBy(b).exp();
  const exp_q_no_b = q_no.dividedBy(b).exp();
  const denominator = exp_q_yes_b.plus(exp_q_no_b);
  
  const p_yes = exp_q_yes_b.dividedBy(denominator);
  const p_no = new Decimal(1).minus(p_yes);
  
  return { p_yes, p_no };
}

/**
 * Calculate cost to buy Δ shares of a side
 * cost = C(q_yes + Δ, q_no) - C(q_yes, q_no)  [for YES]
 * cost = C(q_yes, q_no + Δ) - C(q_yes, q_no)  [for NO]
 */
export function costToBuy(
  q_yes: Decimal,
  q_no: Decimal,
  b: Decimal,
  delta: Decimal,
  side: 'yes' | 'no'
): Decimal {
  const q_yes_after = side === 'yes' ? q_yes.plus(delta) : q_yes;
  const q_no_after = side === 'no' ? q_no.plus(delta) : q_no;
  
  const cost_after = costFunction(q_yes_after, q_no_after, b);
  const cost_before = costFunction(q_yes, q_no, b);
  
  return cost_after.minus(cost_before);
}

/**
 * Calculate proceeds from selling Δ shares of a side
 * proceeds = C(q_yes, q_no) - C(q_yes - Δ, q_no)  [for YES]
 * proceeds = C(q_yes, q_no) - C(q_yes, q_no - Δ)  [for NO]
 */
export function proceedsFromSell(
  q_yes: Decimal,
  q_no: Decimal,
  b: Decimal,
  delta: Decimal,
  side: 'yes' | 'no'
): Decimal {
  const q_yes_after = side === 'yes' ? q_yes.minus(delta) : q_yes;
  const q_no_after = side === 'no' ? q_no.minus(delta) : q_no;
  
  // Ensure non-negative quantities
  if (q_yes_after.isNegative() || q_no_after.isNegative()) {
    throw new Error('Cannot sell more shares than available');
  }
  
  const cost_before = costFunction(q_yes, q_no, b);
  const cost_after = costFunction(q_yes_after, q_no_after, b);
  
  return cost_before.minus(cost_after);
}

/**
 * Solve for delta given a spend amount S (before fee)
 * Uses binary search to find Δ such that:
 * C(q_yes + Δ, q_no) - C(q_yes, q_no) = cost (where cost = S / 1.01)
 * 
 * @param q_yes Current YES quantity
 * @param q_no Current NO quantity
 * @param b Liquidity parameter
 * @param cost Cost before fee (S / 1.01)
 * @param side 'yes' or 'no'
 * @returns { delta, avg_price, p_after }
 */
export function solveForDelta(
  q_yes: Decimal,
  q_no: Decimal,
  b: Decimal,
  cost: Decimal,
  side: 'yes' | 'no'
): {
  delta: Decimal;
  avg_price: Decimal;
  p_after: { p_yes: Decimal; p_no: Decimal };
} {
  if (cost.isZero() || cost.isNegative()) {
    return {
      delta: new Decimal(0),
      avg_price: new Decimal(0),
      p_after: computePrices(q_yes, q_no, b)
    };
  }
  
  // Binary search bounds
  let low = new Decimal(0);
  let high = cost.times(10); // Upper bound: cost * 10 (should be more than enough)
  
  // Expand high bound if needed
  let maxIterations = 100;
  while (maxIterations-- > 0) {
    const testDelta = high;
    const testCost = costToBuy(q_yes, q_no, b, testDelta, side);
    if (testCost.gte(cost)) {
      break;
    }
    high = high.times(2);
  }
  
  // Binary search
  const tolerance = new Decimal(1e-12);
  const relativeTolerance = new Decimal(1e-9);
  let iterations = 0;
  const maxIter = 200;
  
  while (iterations < maxIter) {
    const mid = low.plus(high).dividedBy(2);
    const midCost = costToBuy(q_yes, q_no, b, mid, side);
    
    const error = midCost.minus(cost).abs();
    const relativeError = cost.isZero() 
      ? error 
      : error.dividedBy(cost);
    
    if (error.lte(tolerance) || relativeError.lte(relativeTolerance)) {
      const q_yes_after = side === 'yes' ? q_yes.plus(mid) : q_yes;
      const q_no_after = side === 'no' ? q_no.plus(mid) : q_no;
      const p_after = computePrices(q_yes_after, q_no_after, b);
      const avg_price = mid.isZero() ? new Decimal(0) : cost.dividedBy(mid);
      
      return { delta: mid, avg_price, p_after };
    }
    
    if (midCost.lt(cost)) {
      low = mid;
    } else {
      high = mid;
    }
    
    iterations++;
  }
  
  // Fallback: use final mid value
  const finalDelta = low.plus(high).dividedBy(2);
  const q_yes_after = side === 'yes' ? q_yes.plus(finalDelta) : q_yes;
  const q_no_after = side === 'no' ? q_no.plus(finalDelta) : q_no;
  const p_after = computePrices(q_yes_after, q_no_after, b);
  const avg_price = finalDelta.isZero() ? new Decimal(0) : cost.dividedBy(finalDelta);
  
  return { delta: finalDelta, avg_price, p_after };
}

/**
 * Estimate trade: given spend S, compute delta, fees, prices
 */
export function estimateTrade(
  q_yes: Decimal,
  q_no: Decimal,
  b: Decimal,
  spend: Decimal,
  side: 'yes' | 'no',
  feeRate: Decimal = new Decimal(0.01)
): {
  cost_before_fee: Decimal;
  fee: Decimal;
  delta: Decimal;
  avg_price: Decimal;
  p_before: { p_yes: Decimal; p_no: Decimal };
  p_after: { p_yes: Decimal; p_no: Decimal };
} {
  const cost_before_fee = spend.dividedBy(new Decimal(1).plus(feeRate));
  const { delta, avg_price, p_after } = solveForDelta(q_yes, q_no, b, cost_before_fee, side);
  const fee = cost_before_fee.times(feeRate);
  const p_before = computePrices(q_yes, q_no, b);
  
  return {
    cost_before_fee,
    fee,
    delta,
    avg_price,
    p_before,
    p_after
  };
}

/**
 * Validate market state
 */
export function validateMarketState(
  q_yes: Decimal,
  q_no: Decimal,
  b: Decimal
): { valid: boolean; error?: string } {
  if (q_yes.isNegative() || q_no.isNegative()) {
    return { valid: false, error: 'Quantities cannot be negative' };
  }
  if (b.isZero() || b.isNegative()) {
    return { valid: false, error: 'Liquidity parameter b must be positive' };
  }
  return { valid: true };
}


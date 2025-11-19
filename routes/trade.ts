/**
 * Trade API routes
 */

import express from 'express';
import * as admin from 'firebase-admin';
import Decimal from 'decimal.js';
import {
  estimateTrade,
  costToBuy,
  proceedsFromSell,
  computePrices,
  validateMarketState
} from '../../utils/lmsr';
import { TradeEstimateRequest, TradeBuyRequest, TradeSellRequest } from '../../types';

const router = express.Router();
const db = admin.firestore();
const FEE_RATE = new Decimal(0.01);

/**
 * POST /api/v1/trade/estimate
 * Estimate trade without executing
 */
router.post('/estimate', async (req, res) => {
  try {
    const { user_id, market_id, side, amount }: TradeEstimateRequest = req.body;
    
    if (!user_id || !market_id || !side || !amount) {
      return res.status(400).json({ error: 'Missing required fields' });
    }
    
    if (side !== 'yes' && side !== 'no') {
      return res.status(400).json({ error: 'side must be "yes" or "no"' });
    }
    
    const spend = new Decimal(amount);
    if (spend.isNegative() || spend.isZero()) {
      return res.status(400).json({ error: 'amount must be positive' });
    }
    
    // Get market
    const marketDoc = await db.collection('markets').doc(market_id).get();
    if (!marketDoc.exists) {
      return res.status(404).json({ error: 'Market not found' });
    }
    
    const marketData = marketDoc.data()!;
    if (marketData.status !== 'open') {
      return res.status(409).json({ error: 'Market is not open for trading' });
    }
    
    const q_yes = new Decimal(marketData.q_yes || '0');
    const q_no = new Decimal(marketData.q_no || '0');
    const b = new Decimal(marketData.b || '100');
    
    const validation = validateMarketState(q_yes, q_no, b);
    if (!validation.valid) {
      return res.status(400).json({ error: validation.error });
    }
    
    const estimate = estimateTrade(q_yes, q_no, b, spend, side, FEE_RATE);
    
    res.json({
      cost_before_fee: estimate.cost_before_fee.toString(),
      fee: estimate.fee.toString(),
      delta_shares: estimate.delta.toString(),
      avg_price: estimate.avg_price.toString(),
      p_after: estimate.p_after.p_yes.toString(),
      p_before: estimate.p_before.p_yes.toString()
    });
  } catch (error: any) {
    console.error('Error estimating trade:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * POST /api/v1/trade/buy
 * Execute buy trade
 */
router.post('/buy', async (req, res) => {
  try {
    const { user_id, market_id, side, amount, idempotency_key }: TradeBuyRequest = req.body;
    const requestUserId = (req as any).userId;
    
    // Verify user_id matches authenticated user
    if (user_id !== requestUserId) {
      return res.status(403).json({ error: 'user_id must match authenticated user' });
    }
    
    if (!user_id || !market_id || !side || !amount || !idempotency_key) {
      return res.status(400).json({ error: 'Missing required fields' });
    }
    
    if (side !== 'yes' && side !== 'no') {
      return res.status(400).json({ error: 'side must be "yes" or "no"' });
    }
    
    const spend = new Decimal(amount);
    if (spend.isNegative() || spend.isZero()) {
      return res.status(400).json({ error: 'amount must be positive' });
    }
    
    // Check idempotency
    const existingTrade = await db
      .collection('trades')
      .where('idempotency_key', '==', idempotency_key)
      .limit(1)
      .get();
    
    if (!existingTrade.empty) {
      const existing = existingTrade.docs[0].data();
      return res.json({
        trade_id: existingTrade.docs[0].id,
        ...existing,
        created_at: existing.created_at.toDate().toISOString()
      });
    }
    
    // Execute trade in transaction
    const result = await db.runTransaction(async (tx) => {
      // Get market and user
      const marketRef = db.collection('markets').doc(market_id);
      const userRef = db.collection('users').doc(user_id);
      
      const marketSnap = await tx.get(marketRef);
      const userSnap = await tx.get(userRef);
      
      if (!marketSnap.exists) {
        throw new Error('Market not found');
      }
      if (!userSnap.exists) {
        throw new Error('User not found');
      }
      
      const marketData = marketSnap.data()!;
      if (marketData.status !== 'open') {
        throw new Error('Market is not open for trading');
      }
      
      const q_yes = new Decimal(marketData.q_yes || '0');
      const q_no = new Decimal(marketData.q_no || '0');
      const b = new Decimal(marketData.b || '100');
      const balance = new Decimal(userSnap.data()!.balance || '0');
      
      if (balance.lt(spend)) {
        throw new Error('Insufficient balance');
      }
      
      // Calculate trade
      const cost_before_fee = spend.dividedBy(new Decimal(1).plus(FEE_RATE));
      const { delta, avg_price, p_after } = await import('../../utils/lmsr').then(m => 
        m.solveForDelta(q_yes, q_no, b, cost_before_fee, side)
      );
      const fee = cost_before_fee.times(FEE_RATE);
      const p_before = computePrices(q_yes, q_no, b);
      
      // Update quantities
      const q_yes_after = side === 'yes' ? q_yes.plus(delta) : q_yes;
      const q_no_after = side === 'no' ? q_no.plus(delta) : q_no;
      const newBalance = balance.minus(spend);
      const newVolume = new Decimal(marketData.volume || '0').plus(cost_before_fee);
      const newFees = new Decimal(marketData.fees || '0').plus(fee);
      
      // Update market
      tx.update(marketRef, {
        q_yes: q_yes_after.toString(),
        q_no: q_no_after.toString(),
        volume: newVolume.toString(),
        fees: newFees.toString(),
        last_updated: admin.firestore.FieldValue.serverTimestamp()
      });
      
      // Update user balance
      tx.update(userRef, {
        balance: newBalance.toString()
      });
      
      // Upsert position
      const positionId = `${user_id}_${market_id}_${side}`;
      const positionRef = db.collection('positions').doc(positionId);
      const positionSnap = await tx.get(positionRef);
      
      if (positionSnap.exists) {
        const posData = positionSnap.data()!;
        const oldShares = new Decimal(posData.shares || '0');
        const oldCost = new Decimal(posData.cost_total || '0');
        const oldFees = new Decimal(posData.fees_total || '0');
        
        const newShares = oldShares.plus(delta);
        const newCost = oldCost.plus(cost_before_fee);
        const newFeesTotal = oldFees.plus(fee);
        const newAvgPrice = newShares.isZero() ? new Decimal(0) : newCost.dividedBy(newShares);
        
        tx.update(positionRef, {
          shares: newShares.toString(),
          cost_total: newCost.toString(),
          fees_total: newFeesTotal.toString(),
          avg_price: newAvgPrice.toString(),
          updated_at: admin.firestore.FieldValue.serverTimestamp()
        });
      } else {
        tx.set(positionRef, {
          user_id,
          market_id,
          side,
          shares: delta.toString(),
          cost_total: cost_before_fee.toString(),
          fees_total: fee.toString(),
          avg_price: avg_price.toString(),
          created_at: admin.firestore.FieldValue.serverTimestamp(),
          updated_at: admin.firestore.FieldValue.serverTimestamp(),
          settled: false
        });
      }
      
      // Create trade document
      const tradeRef = db.collection('trades').doc();
      const tradeData = {
        user_id,
        market_id,
        side,
        amount_paid: spend.toString(),
        cost_before_fee: cost_before_fee.toString(),
        fee_amount: fee.toString(),
        delta_shares: delta.toString(),
        avg_price: avg_price.toString(),
        q_yes_before: q_yes.toString(),
        q_no_before: q_no.toString(),
        q_yes_after: q_yes_after.toString(),
        q_no_after: q_no_after.toString(),
        p_before: p_before.p_yes.toString(),
        p_after: p_after.p_yes.toString(),
        created_at: admin.firestore.FieldValue.serverTimestamp(),
        idempotency_key
      };
      tx.set(tradeRef, tradeData);
      
      // Create ledger entries
      const ledgerDebitRef = db.collection('ledger').doc();
      tx.set(ledgerDebitRef, {
        user_id,
        market_id,
        trade_id: tradeRef.id,
        kind: 'debit',
        amount: spend.toString(),
        balance_before: balance.toString(),
        balance_after: newBalance.toString(),
        meta: { reason: 'trade', trade_id: tradeRef.id },
        created_at: admin.firestore.FieldValue.serverTimestamp()
      });
      
      const ledgerFeeRef = db.collection('ledger').doc();
      tx.set(ledgerFeeRef, {
        user_id: null, // Platform fee
        market_id,
        trade_id: tradeRef.id,
        kind: 'fee',
        amount: fee.toString(),
        balance_before: '0',
        balance_after: '0',
        meta: { reason: 'platform_fee', trade_id: tradeRef.id },
        created_at: admin.firestore.FieldValue.serverTimestamp()
      });
      
      return {
        trade_id: tradeRef.id,
        ...tradeData
      };
    });
    
    res.json({
      trade_id: result.trade_id,
      user_id: result.user_id,
      market_id: result.market_id,
      side: result.side,
      amount_paid: result.amount_paid,
      cost_before_fee: result.cost_before_fee,
      fee_amount: result.fee_amount,
      delta_shares: result.delta_shares,
      avg_price: result.avg_price,
      p_before: result.p_before,
      p_after: result.p_after,
      created_at: result.created_at.toDate().toISOString()
    });
  } catch (error: any) {
    console.error('Error executing buy trade:', error);
    if (error.message === 'Insufficient balance') {
      return res.status(409).json({ error: error.message });
    }
    if (error.message.includes('Market') || error.message.includes('not open')) {
      return res.status(409).json({ error: error.message });
    }
    res.status(500).json({ error: error.message });
  }
});

/**
 * POST /api/v1/trade/sell
 * Execute sell trade
 */
router.post('/sell', async (req, res) => {
  try {
    const { user_id, market_id, side, delta_shares, idempotency_key }: TradeSellRequest = req.body;
    const requestUserId = (req as any).userId;
    
    if (user_id !== requestUserId) {
      return res.status(403).json({ error: 'user_id must match authenticated user' });
    }
    
    if (!user_id || !market_id || !side || !delta_shares || !idempotency_key) {
      return res.status(400).json({ error: 'Missing required fields' });
    }
    
    const delta = new Decimal(delta_shares);
    if (delta.isNegative() || delta.isZero()) {
      return res.status(400).json({ error: 'delta_shares must be positive' });
    }
    
    // Check idempotency
    const existingTrade = await db
      .collection('trades')
      .where('idempotency_key', '==', idempotency_key)
      .limit(1)
      .get();
    
    if (!existingTrade.empty) {
      const existing = existingTrade.docs[0].data();
      return res.json({
        trade_id: existingTrade.docs[0].id,
        ...existing,
        created_at: existing.created_at.toDate().toISOString()
      });
    }
    
    // Execute sell in transaction
    const result = await db.runTransaction(async (tx) => {
      const marketRef = db.collection('markets').doc(market_id);
      const userRef = db.collection('users').doc(user_id);
      const positionId = `${user_id}_${market_id}_${side}`;
      const positionRef = db.collection('positions').doc(positionId);
      
      const marketSnap = await tx.get(marketRef);
      const userSnap = await tx.get(userRef);
      const positionSnap = await tx.get(positionRef);
      
      if (!marketSnap.exists) throw new Error('Market not found');
      if (!userSnap.exists) throw new Error('User not found');
      if (!positionSnap.exists) throw new Error('Position not found');
      
      const marketData = marketSnap.data()!;
      if (marketData.status !== 'open') {
        throw new Error('Market is not open for trading');
      }
      
      const positionData = positionSnap.data()!;
      const availableShares = new Decimal(positionData.shares || '0');
      
      if (availableShares.lt(delta)) {
        throw new Error('Insufficient shares to sell');
      }
      
      const q_yes = new Decimal(marketData.q_yes || '0');
      const q_no = new Decimal(marketData.q_no || '0');
      const b = new Decimal(marketData.b || '100');
      const balance = new Decimal(userSnap.data()!.balance || '0');
      
      // Calculate proceeds
      const proceeds = proceedsFromSell(q_yes, q_no, b, delta, side);
      const fee = proceeds.times(FEE_RATE);
      const payout = proceeds.minus(fee);
      
      // Update quantities
      const q_yes_after = side === 'yes' ? q_yes.minus(delta) : q_yes;
      const q_no_after = side === 'no' ? q_no.minus(delta) : q_no;
      const newBalance = balance.plus(payout);
      const newVolume = new Decimal(marketData.volume || '0').plus(proceeds);
      const newFees = new Decimal(marketData.fees || '0').plus(fee);
      
      const p_before = computePrices(q_yes, q_no, b);
      const p_after = computePrices(q_yes_after, q_no_after, b);
      
      // Update market
      tx.update(marketRef, {
        q_yes: q_yes_after.toString(),
        q_no: q_no_after.toString(),
        volume: newVolume.toString(),
        fees: newFees.toString(),
        last_updated: admin.firestore.FieldValue.serverTimestamp()
      });
      
      // Update user balance
      tx.update(userRef, {
        balance: newBalance.toString()
      });
      
      // Update position
      const newShares = availableShares.minus(delta);
      if (newShares.isZero()) {
        tx.delete(positionRef);
      } else {
        tx.update(positionRef, {
          shares: newShares.toString(),
          updated_at: admin.firestore.FieldValue.serverTimestamp()
        });
      }
      
      // Create trade document
      const tradeRef = db.collection('trades').doc();
      const avg_price = delta.isZero() ? new Decimal(0) : proceeds.dividedBy(delta);
      const tradeData = {
        user_id,
        market_id,
        side,
        amount_paid: payout.neg().toString(), // Negative for sell
        cost_before_fee: proceeds.neg().toString(),
        fee_amount: fee.toString(),
        delta_shares: delta.neg().toString(), // Negative for sell
        avg_price: avg_price.toString(),
        q_yes_before: q_yes.toString(),
        q_no_before: q_no.toString(),
        q_yes_after: q_yes_after.toString(),
        q_no_after: q_no_after.toString(),
        p_before: p_before.p_yes.toString(),
        p_after: p_after.p_yes.toString(),
        created_at: admin.firestore.FieldValue.serverTimestamp(),
        idempotency_key
      };
      tx.set(tradeRef, tradeData);
      
      // Create ledger entries
      const ledgerCreditRef = db.collection('ledger').doc();
      tx.set(ledgerCreditRef, {
        user_id,
        market_id,
        trade_id: tradeRef.id,
        kind: 'credit',
        amount: payout.toString(),
        balance_before: balance.toString(),
        balance_after: newBalance.toString(),
        meta: { reason: 'sell', trade_id: tradeRef.id },
        created_at: admin.firestore.FieldValue.serverTimestamp()
      });
      
      const ledgerFeeRef = db.collection('ledger').doc();
      tx.set(ledgerFeeRef, {
        user_id: null,
        market_id,
        trade_id: tradeRef.id,
        kind: 'fee',
        amount: fee.toString(),
        balance_before: '0',
        balance_after: '0',
        meta: { reason: 'platform_fee', trade_id: tradeRef.id },
        created_at: admin.firestore.FieldValue.serverTimestamp()
      });
      
      return {
        trade_id: tradeRef.id,
        ...tradeData,
        payout: payout.toString()
      };
    });
    
    res.json({
      trade_id: result.trade_id,
      user_id: result.user_id,
      market_id: result.market_id,
      side: result.side,
      delta_shares: result.delta_shares,
      payout: result.payout,
      p_before: result.p_before,
      p_after: result.p_after,
      created_at: result.created_at.toDate().toISOString()
    });
  } catch (error: any) {
    console.error('Error executing sell trade:', error);
    if (error.message.includes('Insufficient') || error.message.includes('not found')) {
      return res.status(409).json({ error: error.message });
    }
    res.status(500).json({ error: error.message });
  }
});

export { router as tradeRouter };


/**
 * Admin API routes
 */

import express from 'express';
import * as admin from 'firebase-admin';
import Decimal from 'decimal.js';
import { BalanceAdjustRequest, MarketResolveRequest } from '../../types';

const router = express.Router();
const db = admin.firestore();

/**
 * GET /api/v1/admin/users
 * List users with pagination
 */
router.get('/users', async (req, res) => {
  try {
    const limit = parseInt(req.query.limit as string) || 50;
    const offset = parseInt(req.query.offset as string) || 0;
    const search = req.query.search as string;
    
    let query: admin.firestore.Query = db.collection('users').orderBy('created_at', 'desc');
    
    if (search) {
      // Simple search by email (Firestore doesn't support full-text search)
      query = query.where('email', '>=', search).where('email', '<=', search + '\uf8ff');
    }
    
    const snapshot = await query.limit(limit).offset(offset).get();
    const users = snapshot.docs.map(doc => ({
      user_id: doc.id,
      ...doc.data(),
      created_at: doc.data().created_at?.toDate().toISOString()
    }));
    
    res.json({ users, count: users.length });
  } catch (error: any) {
    console.error('Error fetching users:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * GET /api/v1/admin/users/:id
 * Get user detail with positions and ledger
 */
router.get('/users/:id', async (req, res) => {
  try {
    const userId = req.params.id;
    
    const userDoc = await db.collection('users').doc(userId).get();
    if (!userDoc.exists) {
      return res.status(404).json({ error: 'User not found' });
    }
    
    const userData = userDoc.data()!;
    
    // Get positions
    const positionsSnapshot = await db
      .collection('positions')
      .where('user_id', '==', userId)
      .get();
    const positions = positionsSnapshot.docs.map(doc => ({
      position_id: doc.id,
      ...doc.data(),
      created_at: doc.data().created_at?.toDate().toISOString(),
      updated_at: doc.data().updated_at?.toDate().toISOString()
    }));
    
    // Get recent trades
    const tradesSnapshot = await db
      .collection('trades')
      .where('user_id', '==', userId)
      .orderBy('created_at', 'desc')
      .limit(50)
      .get();
    const trades = tradesSnapshot.docs.map(doc => ({
      trade_id: doc.id,
      ...doc.data(),
      created_at: doc.data().created_at?.toDate().toISOString()
    }));
    
    // Get recent ledger entries
    const ledgerSnapshot = await db
      .collection('ledger')
      .where('user_id', '==', userId)
      .orderBy('created_at', 'desc')
      .limit(100)
      .get();
    const ledger = ledgerSnapshot.docs.map(doc => ({
      ledger_id: doc.id,
      ...doc.data(),
      created_at: doc.data().created_at?.toDate().toISOString()
    }));
    
    res.json({
      user: {
        user_id: userDoc.id,
        ...userData,
        created_at: userData.created_at?.toDate().toISOString()
      },
      positions,
      trades,
      ledger
    });
  } catch (error: any) {
    console.error('Error fetching user detail:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * PATCH /api/v1/admin/users/:id/balance
 * Adjust user balance (must create ledger entry)
 */
router.patch('/users/:id/balance', async (req, res) => {
  try {
    const userId = req.params.id;
    const { delta, reason, idempotency_key }: BalanceAdjustRequest = req.body;
    
    if (!delta || !reason) {
      return res.status(400).json({ error: 'Missing required fields: delta, reason' });
    }
    
    const deltaDecimal = new Decimal(delta);
    if (deltaDecimal.isZero()) {
      return res.status(400).json({ error: 'delta cannot be zero' });
    }
    
    // Check idempotency if provided
    if (idempotency_key) {
      const existing = await db
        .collection('ledger')
        .where('idempotency_key', '==', idempotency_key)
        .limit(1)
        .get();
      
      if (!existing.empty) {
        return res.json({ message: 'Balance adjustment already processed', ledger_id: existing.docs[0].id });
      }
    }
    
    const result = await db.runTransaction(async (tx) => {
      const userRef = db.collection('users').doc(userId);
      const userSnap = await tx.get(userRef);
      
      if (!userSnap.exists) {
        throw new Error('User not found');
      }
      
      const userData = userSnap.data()!;
      const currentBalance = new Decimal(userData.balance || '0');
      const newBalance = currentBalance.plus(deltaDecimal);
      
      if (newBalance.isNegative()) {
        throw new Error('Balance cannot be negative');
      }
      
      // Update user balance
      tx.update(userRef, {
        balance: newBalance.toString()
      });
      
      // Create ledger entry
      const ledgerRef = db.collection('ledger').doc();
      const ledgerData = {
        user_id: userId,
        kind: deltaDecimal.isPositive() ? 'credit' : 'debit',
        amount: deltaDecimal.abs().toString(),
        balance_before: currentBalance.toString(),
        balance_after: newBalance.toString(),
        meta: {
          reason,
          admin_action: true
        },
        created_at: admin.firestore.FieldValue.serverTimestamp()
      };
      
      if (idempotency_key) {
        (ledgerData as any).idempotency_key = idempotency_key;
      }
      
      tx.set(ledgerRef, ledgerData);
      
      return {
        ledger_id: ledgerRef.id,
        balance_before: currentBalance.toString(),
        balance_after: newBalance.toString(),
        delta: deltaDecimal.toString()
      };
    });
    
    res.json({
      message: 'Balance adjusted successfully',
      ...result
    });
  } catch (error: any) {
    console.error('Error adjusting balance:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * GET /api/v1/admin/markets
 * List all markets (admin view)
 */
router.get('/markets', async (req, res) => {
  try {
    const snapshot = await db.collection('markets').get();
    const markets = snapshot.docs.map(doc => ({
      market_id: doc.id,
      ...doc.data(),
      last_updated: doc.data().last_updated?.toDate().toISOString()
    }));
    
    res.json({ markets });
  } catch (error: any) {
    console.error('Error fetching markets:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * POST /api/v1/admin/markets
 * Create new market
 */
router.post('/markets', async (req, res) => {
  try {
    const { title, b = '100' } = req.body;
    
    if (!title) {
      return res.status(400).json({ error: 'Missing required field: title' });
    }
    
    const bDecimal = new Decimal(b);
    if (bDecimal.isZero() || bDecimal.isNegative()) {
      return res.status(400).json({ error: 'b must be positive' });
    }
    
    const marketRef = db.collection('markets').doc();
    const marketData = {
      title,
      q_yes: '0',
      q_no: '0',
      b: bDecimal.toString(),
      volume: '0',
      fees: '0',
      status: 'open' as const,
      outcome: null,
      last_updated: admin.firestore.FieldValue.serverTimestamp()
    };
    
    await marketRef.set(marketData);
    
    res.json({
      market_id: marketRef.id,
      ...marketData
    });
  } catch (error: any) {
    console.error('Error creating market:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * PATCH /api/v1/admin/markets/:id
 * Update market metadata (only if not open)
 */
router.patch('/markets/:id', async (req, res) => {
  try {
    const marketId = req.params.id;
    const updates = req.body;
    
    const marketDoc = await db.collection('markets').doc(marketId).get();
    if (!marketDoc.exists) {
      return res.status(404).json({ error: 'Market not found' });
    }
    
    const marketData = marketDoc.data()!;
    if (marketData.status === 'open') {
      return res.status(400).json({ error: 'Cannot update open market' });
    }
    
    // Only allow updating certain fields
    const allowedFields = ['title', 'b'];
    const filteredUpdates: any = {};
    
    for (const field of allowedFields) {
      if (updates[field] !== undefined) {
        filteredUpdates[field] = updates[field];
      }
    }
    
    filteredUpdates.last_updated = admin.firestore.FieldValue.serverTimestamp();
    
    await db.collection('markets').doc(marketId).update(filteredUpdates);
    
    res.json({ message: 'Market updated successfully' });
  } catch (error: any) {
    console.error('Error updating market:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * POST /api/v1/admin/markets/:id/resolve
 * Resolve market and settle positions
 */
router.post('/markets/:id/resolve', async (req, res) => {
  try {
    const marketId = req.params.id;
    const { outcome }: MarketResolveRequest = req.body;
    
    if (!outcome || (outcome !== 'yes' && outcome !== 'no')) {
      return res.status(400).json({ error: 'outcome must be "yes" or "no"' });
    }
    
    // First, set market to resolving
    const marketRef = db.collection('markets').doc(marketId);
    const marketDoc = await marketRef.get();
    
    if (!marketDoc.exists) {
      return res.status(404).json({ error: 'Market not found' });
    }
    
    const marketData = marketDoc.data()!;
    if (marketData.status !== 'open') {
      return res.status(400).json({ error: 'Market is not open' });
    }
    
    await marketRef.update({
      status: 'resolving',
      outcome,
      last_updated: admin.firestore.FieldValue.serverTimestamp()
    });
    
    // Get all positions for this market
    const positionsSnapshot = await db
      .collection('positions')
      .where('market_id', '==', marketId)
      .where('settled', '==', false)
      .get();
    
    // Process positions in batches
    const batchSize = 500;
    const positions = positionsSnapshot.docs;
    let processed = 0;
    
    for (let i = 0; i < positions.length; i += batchSize) {
      const batch = positions.slice(i, i + batchSize);
      
      await db.runTransaction(async (tx) => {
        for (const posDoc of batch) {
          const posData = posDoc.data();
          
          if (posData.side === outcome) {
            // Winning position: payout = shares * 1
            const shares = new Decimal(posData.shares || '0');
            const payout = shares; // Binary market: 1 per share
            
            const userRef = db.collection('users').doc(posData.user_id);
            const userSnap = await tx.get(userRef);
            
            if (userSnap.exists) {
              const userData = userSnap.data()!;
              const currentBalance = new Decimal(userData.balance || '0');
              const newBalance = currentBalance.plus(payout);
              
              tx.update(userRef, {
                balance: newBalance.toString()
              });
              
              // Create ledger entry
              const ledgerRef = db.collection('ledger').doc();
              tx.set(ledgerRef, {
                user_id: posData.user_id,
                market_id: marketId,
                kind: 'payout',
                amount: payout.toString(),
                balance_before: currentBalance.toString(),
                balance_after: newBalance.toString(),
                meta: {
                  reason: 'market_resolution',
                  market_id: marketId,
                  outcome
                },
                created_at: admin.firestore.FieldValue.serverTimestamp()
              });
            }
          }
          
          // Mark position as settled
          tx.update(posDoc.ref, {
            settled: true,
            updated_at: admin.firestore.FieldValue.serverTimestamp()
          });
        }
      });
      
      processed += batch.length;
    }
    
    // Mark market as resolved
    await marketRef.update({
      status: 'resolved',
      last_updated: admin.firestore.FieldValue.serverTimestamp()
    });
    
    res.json({
      message: 'Market resolved successfully',
      outcome,
      positions_settled: processed
    });
  } catch (error: any) {
    console.error('Error resolving market:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * GET /api/v1/admin/ledger
 * View ledger entries
 */
router.get('/ledger', async (req, res) => {
  try {
    const limit = parseInt(req.query.limit as string) || 100;
    const userId = req.query.user_id as string;
    const marketId = req.query.market_id as string;
    
    let query: admin.firestore.Query = db.collection('ledger').orderBy('created_at', 'desc');
    
    if (userId) {
      query = query.where('user_id', '==', userId);
    }
    if (marketId) {
      query = query.where('market_id', '==', marketId);
    }
    
    const snapshot = await query.limit(limit).get();
    const entries = snapshot.docs.map(doc => ({
      ledger_id: doc.id,
      ...doc.data(),
      created_at: doc.data().created_at?.toDate().toISOString()
    }));
    
    res.json({ entries, count: entries.length });
  } catch (error: any) {
    console.error('Error fetching ledger:', error);
    res.status(500).json({ error: error.message });
  }
});

export { router as adminRouter };


/**
 * Express API server for Prediction Market
 */

import express from 'express';
import cors from 'cors';
import * as admin from 'firebase-admin';
import { tradeRouter } from './routes/trade';
import { marketRouter } from './routes/market';
import { adminRouter } from './routes/admin';

const app = express();

// Middleware
app.use(cors({ origin: true }));
app.use(express.json());

// Auth middleware
async function authenticateRequest(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized: Missing or invalid token' });
  }
  
  const token = authHeader.split('Bearer ')[1];
  try {
    const decodedToken = await admin.auth().verifyIdToken(token);
    (req as any).user = decodedToken;
    (req as any).userId = decodedToken.uid;
    next();
  } catch (error) {
    return res.status(401).json({ error: 'Unauthorized: Invalid token' });
  }
}

// Admin middleware
async function requireAdmin(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
) {
  const user = (req as any).user;
  if (!user || !user.admin) {
    return res.status(403).json({ error: 'Forbidden: Admin access required' });
  }
  next();
}

// Public routes
app.get('/api/v1/markets', async (req, res) => {
  try {
    const db = admin.firestore();
    const marketsSnapshot = await db.collection('markets').get();
    const markets = [];
    
    for (const doc of marketsSnapshot.docs) {
      const data = doc.data();
      const { computePrices } = await import('../utils/lmsr');
      const Decimal = (await import('decimal.js')).default;
      
      const q_yes = new Decimal(data.q_yes || '0');
      const q_no = new Decimal(data.q_no || '0');
      const b = new Decimal(data.b || '100');
      const prices = computePrices(q_yes, q_no, b);
      
      markets.push({
        market_id: doc.id,
        title: data.title,
        q_yes: data.q_yes,
        q_no: data.q_no,
        b: data.b,
        p_yes: prices.p_yes.toString(),
        p_no: prices.p_no.toString(),
        volume: data.volume || '0',
        fees: data.fees || '0',
        status: data.status || 'open',
        outcome: data.outcome || null
      });
    }
    
    res.json({ markets });
  } catch (error: any) {
    console.error('Error fetching markets:', error);
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/v1/markets/:id', async (req, res) => {
  try {
    const db = admin.firestore();
    const marketDoc = await db.collection('markets').doc(req.params.id).get();
    
    if (!marketDoc.exists) {
      return res.status(404).json({ error: 'Market not found' });
    }
    
    const data = marketDoc.data()!;
    const { computePrices } = await import('../utils/lmsr');
    const Decimal = (await import('decimal.js')).default;
    
    const q_yes = new Decimal(data.q_yes || '0');
    const q_no = new Decimal(data.q_no || '0');
    const b = new Decimal(data.b || '100');
    const prices = computePrices(q_yes, q_no, b);
    
    res.json({
      market_id: marketDoc.id,
      title: data.title,
      q_yes: data.q_yes,
      q_no: data.q_no,
      b: data.b,
      p_yes: prices.p_yes.toString(),
      p_no: prices.p_no.toString(),
      volume: data.volume || '0',
      fees: data.fees || '0',
      status: data.status || 'open',
      outcome: data.outcome || null,
      last_updated: data.last_updated
    });
  } catch (error: any) {
    console.error('Error fetching market:', error);
    res.status(500).json({ error: error.message });
  }
});

// Authenticated routes
app.use('/api/v1/trade', authenticateRequest, tradeRouter);
app.use('/api/v1/markets', authenticateRequest, marketRouter);

// Admin routes
app.use('/api/v1/admin', authenticateRequest, requireAdmin, adminRouter);

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

export { app };


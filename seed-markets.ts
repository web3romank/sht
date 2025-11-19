/**
 * Seed script to create 4 markets in Firestore
 * Works with both emulator and production
 * 
 * Run with emulator:
 *   FIRESTORE_EMULATOR_HOST=localhost:8080 node lib/scripts/seed-markets.js
 * 
 * Run with production:
 *   GOOGLE_APPLICATION_CREDENTIALS=path/to/key.json node lib/scripts/seed-markets.js
 */

import * as admin from 'firebase-admin';
import * as path from 'path';
import * as fs from 'fs';

// Determine project ID (required for Firestore to work without ADC)
const projectId = process.env.GCLOUD_PROJECT || process.env.GCLOUD_PROJECT_ID || 'prediction-market-LOCAL';

// Emulator-aware initialization (guarded to prevent double initialization)
// IMPORTANT: Always provide projectId to avoid GoogleAuth attempting to detect it
if (!admin.apps || admin.apps.length === 0) {
  if (process.env.FIRESTORE_EMULATOR_HOST) {
    console.log('🔥 Using Firestore emulator at', process.env.FIRESTORE_EMULATOR_HOST);
    // For emulator, initialize with projectId (no credentials needed)
    admin.initializeApp({
      projectId: projectId
    });
  } else if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    // Production with service account
    admin.initializeApp({
      credential: admin.credential.applicationDefault(),
      projectId: projectId
    });
  } else {
    // Try to load service account key from default location
    const serviceAccountPath = path.join(__dirname, '../../serviceAccountKey.json');
    if (fs.existsSync(serviceAccountPath)) {
      const serviceAccount = require(serviceAccountPath);
      admin.initializeApp({
        credential: admin.credential.cert(serviceAccount),
        projectId: serviceAccount.project_id || projectId
      });
      console.log('Using service account from', serviceAccountPath);
    } else {
      // Fallback: initialize with projectId only (for local/emulator use)
      console.log('⚠️  No credentials found, using projectId only (for emulator/local use)');
      admin.initializeApp({
        projectId: projectId
      });
    }
  }
  
  // Log the project ID being used
  const usedProjectId = admin.app().options.projectId || projectId;
  console.log('✅ Firebase Admin SDK initialized in seed script');
  console.log('📋 Seeding Firestore for project:', usedProjectId);
}

// Get Firestore instance (will use emulator if FIRESTORE_EMULATOR_HOST is set)
const db = admin.firestore();

// Configure Firestore settings for emulator (explicit host and SSL settings)
if (process.env.FIRESTORE_EMULATOR_HOST) {
  // Normalize host to 127.0.0.1 to match emulator binding
  const host = process.env.FIRESTORE_EMULATOR_HOST.replace(/^localhost:/, '127.0.0.1:');
  db.settings({ 
    host, 
    ssl: false, 
    ignoreUndefinedProperties: true 
  });
  console.log('✅ Firestore client configured for emulator at', host);
}

const markets = [
  {
    id: 'monad-fdv-1h',
    title: 'Monad FDV > $2B...',
    b: '100'
  },
  {
    id: 'monad-fdv-12h',
    title: 'Monad FDV > $4B...',
    b: '100'
  },
  {
    id: 'lighter-market',
    title: 'Lighter market cap (FDV) one hour after launch?',
    b: '100'
  },
  {
    id: 'lighter-airdrop',
    title: "Will lighter's average airdrop per wallet be more than $100?",
    b: '100'
  }
];

// Retry wrapper for Firestore operations (handles transient gRPC errors)
async function withRetries<T>(
  fn: () => Promise<T>,
  operation: string,
  retries: number = 5
): Promise<T> {
  let attempt = 0;
  let delay = 100; // Start with 100ms
  
  while (true) {
    try {
      return await fn();
    } catch (err: any) {
      attempt++;
      
      // Check if error is transient (gRPC code 2 = UNKNOWN, or message contains UNKNOWN)
      const isTransient = err && (
        err.code === 2 || 
        (err.message && err.message.includes('UNKNOWN')) ||
        (err.message && err.message.includes('2 UNKNOWN'))
      );
      
      if (!isTransient || attempt > retries) {
        // Not transient or out of retries - throw the error
        throw err;
      }
      
      console.warn(`  ⚠️  Transient error on ${operation}, retry ${attempt}/${retries} in ${delay}ms:`, err.message);
      await new Promise(resolve => setTimeout(resolve, delay));
      
      // Exponential backoff: 100ms, 300ms, 900ms, 2700ms, 8100ms (max 20s)
      delay = Math.min(20000, delay * 3);
    }
  }
}

async function seedMarkets() {
  console.log('📦 Seeding markets...');
  
  let created = 0;
  let skipped = 0;
  
  for (const market of markets) {
    const marketRef = db.collection('markets').doc(market.id);
    
    // Check if market exists (with retry)
    const exists = await withRetries(
      () => marketRef.get(),
      `checking market ${market.id}`
    );
    
    if (exists.exists) {
      console.log(`  ⏭️  Market ${market.id} already exists, skipping...`);
      skipped++;
      continue;
    }
    
    // Create market (with retry)
    await withRetries(
      () => marketRef.set({
        title: market.title,
        q_yes: '0',
        q_no: '0',
        b: market.b,
        volume: '0',
        fees: '0',
        status: 'open',
        outcome: null,
        last_updated: admin.firestore.FieldValue.serverTimestamp()
      }),
      `creating market ${market.id}`
    );
    
    console.log(`  ✅ Created market: ${market.id} - ${market.title}`);
    created++;
  }
  
  console.log(`\n✨ Seeding complete! Created: ${created}, Skipped: ${skipped}`);
  process.exit(0);
}

seedMarkets().catch(error => {
  console.error('❌ Error seeding markets:', error);
  console.error('\n📋 Full error details:');
  console.error('   Code:', error.code || '(no code)');
  console.error('   Message:', error.message || '(no message)');
  console.error('   Stack:', error.stack || '(no stack trace)');
  if (error.details) {
    console.error('   Details:', error.details);
  }
  if (error.metadata) {
    console.error('   Metadata:', JSON.stringify(error.metadata, null, 2));
  }
  process.exit(1);
});

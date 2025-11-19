# Prediction Market - LMSR AMM Implementation

Complete implementation of off-chain trading using Logarithmic Market Scoring Rule (LMSR) Automated Market Maker for a prediction market website.

## Features

- ✅ LMSR AMM with exact mathematical implementation
- ✅ Off-chain trading on 4 existing markets
- ✅ Trade widget on each market page
- ✅ Admin control panel for user/balance management
- ✅ Market resolution and settlement
- ✅ Ledger-based accounting (source of truth)
- ✅ Idempotent transactions
- ✅ Concurrent trade handling
- ✅ Removed bottom-right "add balance" UI

## Tech Stack

- **Frontend**: React 19 + TypeScript + Tailwind v4
- **Backend**: Firebase Cloud Functions (Node.js + TypeScript)
- **Database**: Cloud Firestore
- **Authentication**: Firebase Auth
- **Math Library**: decimal.js (arbitrary precision)

## Local Development with Firebase Emulator

**This local flow uses the Firebase Emulator Suite and does not require Blaze (pay-as-you-go).**

### Prerequisites

1. Install Firebase CLI globally (if not already installed):
   ```bash
   npm install -g firebase-tools
   ```

2. Install dependencies:
   ```bash
   # Root dependencies
   npm install
   
   # Functions dependencies
   cd functions
   npm install
   cd ..
   ```

3. (Optional) Create `.env.local` or `.env.development` file in project root:
   ```bash
   # Enable Firebase Auth emulator
   VITE_USE_FIREBASE_EMULATOR=true
   
   # API base URL (optional - defaults to emulator URL)
   # Should end with /api (the function name)
   VITE_API_BASE_URL=http://localhost:5001/prediction-market-9cba4/us-central1/api
   
   # Firebase project ID (optional - defaults to prediction-market-9cba4 from .firebaserc)
   VITE_FIREBASE_PROJECT_ID=prediction-market-9cba4
   ```
   If `.env.local` or `.env.development` is not provided, the app will default to emulator URLs and use the project ID from `.firebaserc`.

### Running Locally

#### Step 1: Build Functions

```bash
cd functions
npm run build
cd ..
```

#### Step 2: Start Firebase Emulators

```bash
npm run emulators:start
```

This will start:
- Functions emulator on `http://localhost:5001`
- Firestore emulator on `http://localhost:8080`
- Auth emulator on `http://localhost:9099`
- Emulator UI on `http://localhost:4000`

Keep this terminal open.

#### Step 3: Seed Markets (in a new terminal)

**Cross-platform (recommended):**
```bash
npm run emulators:seed
```

This works on Windows, macOS, and Linux. The script will:
- Build the functions
- Automatically set `FIRESTORE_EMULATOR_HOST=localhost:8080` if not already set
- Run the seed script (using compiled JS if available, or TypeScript via ts-node)

**Manual (if needed):**
```bash
cd functions
npm run build
npm run seed:emulator
```

**Windows PowerShell:**
```powershell
cd functions
npm run build
$env:FIRESTORE_EMULATOR_HOST="localhost:8080"; npm run seed:emulator
```

#### Step 4: Start Frontend (in a new terminal)

```bash
npm run dev
```

The frontend will start on `http://localhost:5173` (or the next available port).

The frontend will automatically connect to the emulated Cloud Functions at `http://localhost:5001/prediction-market-LOCAL/us-central1/api`.

### Verifying Setup

1. **Check emulator UI**: Open `http://localhost:4000` to see the Firebase Emulator Suite UI
2. **Check Firestore data**: In the Emulator UI, go to Firestore and verify 4 markets were created
3. **Test API endpoint**: 
   ```bash
   curl http://localhost:5001/prediction-market-LOCAL/us-central1/api/v1/markets
   ```
   Should return a JSON array of markets

4. **Check frontend**: Open `http://localhost:5173` and verify markets are displayed

### Smoke Test Checklist

- [ ] Emulators start without errors
- [ ] Markets appear in Firestore emulator UI
- [ ] `curl http://localhost:5001/prediction-market-LOCAL/us-central1/api/v1/markets` returns 200 with market data
- [ ] Frontend loads and displays markets
- [ ] Auth emulator allows creating test users
- [ ] Functions logs appear in emulator UI

## Production Deployment

### 1. Backend Setup

```bash
cd functions
npm install
npm run build
firebase deploy --only functions
```

### 2. Firestore Setup

```bash
# Deploy security rules
firebase deploy --only firestore:rules

# Deploy indexes
firebase deploy --only firestore:indexes

# Seed markets (requires serviceAccountKey.json)
cd functions
node lib/scripts/seed-markets.js
```

### 3. Frontend Setup

```bash
# Install dependencies
npm install

# Set production API URL in .env.production or build-time:
export VITE_API_BASE_URL=https://YOUR-REGION-YOUR-PROJECT.cloudfunctions.net/api

# Build frontend
npm run build
```

### 4. Admin Setup

Set admin custom claim for a user:

```javascript
const admin = require('firebase-admin');
admin.auth().setCustomUserClaims(userId, { admin: true });
```

## Project Structure

```
pidar-trade/
├── functions/                 # Cloud Functions backend
│   ├── src/
│   │   ├── api/              # Express API routes
│   │   │   ├── routes/
│   │   │   │   ├── trade.ts  # Trade endpoints
│   │   │   │   ├── admin.ts  # Admin endpoints
│   │   │   │   └── market.ts # Market endpoints
│   │   ├── utils/
│   │   │   └── lmsr.ts       # LMSR math functions
│   │   ├── types.ts          # TypeScript types
│   │   ├── index.ts         # Functions entry point
│   │   └── __tests__/       # Tests
│   └── scripts/
│       └── seed-markets.ts   # Market seeding script
├── src/
│   ├── components/
│   │   ├── TradeWidget.tsx   # Trading interface
│   │   └── AdminPanel.tsx    # Admin control panel
│   ├── hooks/
│   │   ├── useAuth.ts        # Firebase Auth hook
│   │   ├── useMarkets.ts     # Market data hook
│   │   └── useUserBalance.ts # User balance hook
│   ├── App.tsx               # Main app (needs update)
│   └── config.ts             # Configuration
├── firestore.rules           # Security rules
├── firestore.indexes.json    # Firestore indexes
└── firebase.json             # Firebase config
```

## Markets

The system supports 4 binary markets:

1. **Monad FDV > $2B...**
2. **Monad FDV > $4B...**
3. **Lighter market cap (FDV) one hour after launch?**
4. **Will lighter's average airdrop per wallet be more than $100?**

## LMSR Implementation

### Cost Function

```
C(q_yes, q_no) = b * ln(exp(q_yes / b) + exp(q_no / b))
```

### Prices (Probabilities)

```
p_yes = exp(q_yes / b) / (exp(q_yes / b) + exp(q_no / b))
p_no = 1 - p_yes
```

### Buying Shares

- Cost before fee: `C(q_yes + Δ, q_no) - C(q_yes, q_no)` (for YES)
- Fee: 1% of cost
- Total debit: cost * 1.01

### Selling Shares

- Proceeds: `C(q_yes, q_no) - C(q_yes - Δ, q_no)` (for YES)
- Fee: 1% of proceeds
- Payout: proceeds - fee

## API Documentation

See [API_DOCUMENTATION.md](./API_DOCUMENTATION.md) for complete API reference.

## Implementation Guide

See [IMPLEMENTATION_GUIDE.md](./IMPLEMENTATION_GUIDE.md) for detailed setup instructions.

## Testing

### Unit Tests

```bash
cd functions
npm test
```

### Integration Tests (with Emulator)

```bash
# Start emulator
npm run emulators:start

# In another terminal, run tests
cd functions
npm run test:integration
```

## Key Features

### Trade Widget

- YES/NO toggle buttons
- Amount input with quick percentage buttons (10%, 25%, 50%, 75%, 100%)
- Real-time trade estimation (debounced 300ms)
- Shows: shares, average price, marginal price, fee, new probability
- Confirmation modal before trade execution
- Insufficient balance validation

### Admin Panel

- User list with search and pagination
- User detail view (positions, trades, ledger)
- Balance adjustment with reason tracking
- Market overview and resolution
- Ledger viewer

### Security

- All financial writes server-only (Firestore rules)
- JWT authentication required
- Admin endpoints require custom claim
- Idempotency keys prevent duplicate trades
- Optimistic transaction retries

### Accounting

- Ledger is source of truth
- All trades create ledger entries
- Balance reconciliation job (hourly)
- Positions tracked per user/market/side

## Important Notes

1. **All financial values use decimal.js** - Never JavaScript Number
2. **All numeric values stored as strings** in Firestore
3. **Ledger is source of truth** - balances can be rebuilt
4. **Idempotency required** for all trades
5. **Transactions are optimistic** - retry with backoff
6. **Balance adjustments only via admin** - removed bottom-right UI
7. **Type-only imports**: Use `import type { Foo } from 'module'` for TypeScript types (e.g., Firebase `User` type) to avoid runtime import-resolution errors with Vite

## Troubleshooting

### Functions not deploying
- Check `firebase.json` configuration
- Run `npm run build` in functions directory
- Verify Node.js version (18+)

### Authentication errors
- Verify Firebase Auth enabled
- Check custom claims for admin
- Ensure token in Authorization header

### Trade failures
- Check market status (must be 'open')
- Verify sufficient balance
- Ensure unique idempotency_key
- Review Firestore transaction logs

## Next Steps

1. ✅ Backend functions implemented
2. ✅ Frontend components created
3. ⏳ Replace `App.tsx` with `App.updated.tsx`
4. ⏳ Deploy functions and rules
5. ⏳ Seed markets
6. ⏳ Test trading flow
7. ⏳ Set up admin users

## License

ISC

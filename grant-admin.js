/**
 * Grant admin custom claim to a user in Firebase Auth
 * Usage: node scripts/grant-admin.js <uid>
 * 
 * This script only works when running against the Firebase Emulator Suite.
 * It will fail if run against production (safety guard).
 */

const admin = require('firebase-admin');
const path = require('path');
const fs = require('fs');

// Check if running in emulator mode
if (!process.env.FIRESTORE_EMULATOR_HOST && !process.env.FIREBASE_AUTH_EMULATOR_HOST) {
  console.error('❌ Error: This script only works with Firebase Emulator Suite.');
  console.error('   Make sure emulators are running and FIRESTORE_EMULATOR_HOST is set.');
  process.exit(1);
}

// Get UID from command line
const uid = process.argv[2];
if (!uid) {
  console.error('❌ Error: User ID (UID) is required.');
  console.error('   Usage: node scripts/grant-admin.js <uid>');
  console.error('   Example: node scripts/grant-admin.js abc123def456');
  process.exit(1);
}

// Read .firebaserc to get project ID
const root = path.resolve(__dirname, '..'); // functions/
const rcPath = path.join(root, '..', '.firebaserc'); // project root
let projectId = 'prediction-market-LOCAL';

if (fs.existsSync(rcPath)) {
  try {
    const rc = JSON.parse(fs.readFileSync(rcPath, 'utf8'));
    if (rc.projects && rc.projects.default) {
      projectId = rc.projects.default;
    }
  } catch (e) {
    console.warn('⚠️  Could not parse .firebaserc, using default project ID');
  }
}

// Initialize Admin SDK for emulator
if (!admin.apps || admin.apps.length === 0) {
  admin.initializeApp({
    projectId: projectId
  });
  console.log(`✅ Firebase Admin SDK initialized for project: ${projectId}`);
}

// Set admin custom claim
admin.auth().setCustomUserClaims(uid, { admin: true })
  .then(() => {
    console.log(`✅ Admin claim granted to user: ${uid}`);
    console.log('   The user will need to sign out and sign back in for the claim to take effect.');
    console.log('   Or refresh their ID token in the frontend.');
    process.exit(0);
  })
  .catch((error) => {
    console.error('❌ Error granting admin claim:', error.message);
    if (error.code === 'auth/user-not-found') {
      console.error(`   User with UID "${uid}" not found in Auth emulator.`);
      console.error('   Make sure the user exists. You can create a user by signing in anonymously in the frontend.');
    }
    process.exit(1);
  });





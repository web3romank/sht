/**
 * Centralized Firebase initialization
 * Ensures single app instance and emulator connections
 */

import { initializeApp } from 'firebase/app';
import type { FirebaseApp } from 'firebase/app';
import { getAuth, connectAuthEmulator, setPersistence, browserLocalPersistence } from 'firebase/auth';
import type { Auth } from 'firebase/auth';
import { getFirestore, connectFirestoreEmulator } from 'firebase/firestore';
import type { Firestore } from 'firebase/firestore';
import { firebaseConfig } from './config';

// Initialize Firebase app (single instance)
export const app: FirebaseApp = initializeApp(firebaseConfig);

// Initialize Auth
export const auth: Auth = getAuth(app);

// Initialize Firestore
export const db: Firestore = getFirestore(app);

// Connect to emulators in development
const useEmulator = import.meta.env.VITE_USE_FIREBASE_EMULATOR === 'true' || import.meta.env.DEV;

if (useEmulator) {
  // Connect Auth emulator
  try {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    console.log('✅ Connected to Firebase Auth emulator at http://127.0.0.1:9099');
  } catch (error: any) {
    if (!error.message?.includes('already connected')) {
      console.warn('⚠️  Could not connect to Auth emulator:', error.message);
    }
  }

  // Connect Firestore emulator
  try {
    connectFirestoreEmulator(db, '127.0.0.1', 8080);
    console.log('✅ Connected to Firestore emulator at 127.0.0.1:8080');
  } catch (error: any) {
    if (!error.message?.includes('already connected')) {
      console.warn('⚠️  Could not connect to Firestore emulator:', error.message);
    }
  }

  console.debug('🔧 Using Firebase emulators: auth@9099 firestore@8080');
}

// Set persistence to browserLocalPersistence so anonymous sessions persist across reloads
setPersistence(auth, browserLocalPersistence).catch((error) => {
  console.warn('⚠️  Could not set auth persistence:', error);
});


/**
 * Configuration file for API endpoints and Firebase
 */

// Emulator-aware API base URL
// Default to emulator URL if VITE_API_BASE_URL is not set
// Note: The base URL should end with /api (the function name), and routes are appended as /v1/...
const DEFAULT_EMULATOR_URL = 'http://localhost:5001';
// Use the project ID from .firebaserc default (prediction-market-9cba4) or fallback to LOCAL
const PROJECT_ID = import.meta.env.VITE_FIREBASE_PROJECT_ID || 'prediction-market-9cba4';

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ||
  `${DEFAULT_EMULATOR_URL}/${PROJECT_ID}/us-central1/api`;

// Log API base URL in dev mode for debugging
if (import.meta.env.DEV) {
  console.log(`🔧 API_BASE_URL: ${API_BASE_URL}`);
  console.log(`   PROJECT_ID: ${PROJECT_ID}`);
  console.log(`   VITE_API_BASE_URL: ${import.meta.env.VITE_API_BASE_URL || '(not set, using default)'}`);
}

export const firebaseConfig = {
  apiKey: "AIzaSyB-4P0OtKnjQFatRw3pFA_Qhfj7y3jgIDQ",
  authDomain: "prediction-market-9cba4.firebaseapp.com",
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || "prediction-market-9cba4",
  storageBucket: "prediction-market-9cba4.firebasestorage.app",
  messagingSenderId: "1091784849506",
  appId: "1:1091784849506:web:a9baa1e0102350643cb93b",
  measurementId: "G-H2KZ3T4T6V"
};

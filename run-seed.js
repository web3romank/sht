/**
 * Cross-platform wrapper script to run seed-markets
 * Works on Windows, macOS, and Linux
 * 
 * Usage: node scripts/run-seed.js
 */

const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const http = require('http');

// Read .firebaserc to get default project ID if GCLOUD_PROJECT is not set
if (!process.env.GCLOUD_PROJECT) {
  const root = path.resolve(__dirname, '..'); // functions/
  const rcPath = path.join(root, '..', '.firebaserc'); // project root
  
  if (fs.existsSync(rcPath)) {
    try {
      const rc = JSON.parse(fs.readFileSync(rcPath, 'utf8'));
      if (rc.projects && rc.projects.default) {
        process.env.GCLOUD_PROJECT = rc.projects.default;
        console.log('📝 GCLOUD_PROJECT set from .firebaserc:', process.env.GCLOUD_PROJECT);
      }
    } catch (e) {
      console.warn('⚠️  Could not parse .firebaserc:', e.message);
    }
  }
  
  // Fallback to FIREBASE_PROJECT_ID or default
  if (!process.env.GCLOUD_PROJECT) {
    process.env.GCLOUD_PROJECT = process.env.FIREBASE_PROJECT_ID || 'prediction-market-LOCAL';
    console.log('📝 GCLOUD_PROJECT not set, using fallback:', process.env.GCLOUD_PROJECT);
  }
}

// Ensure FIRESTORE_EMULATOR_HOST is set and normalize to 127.0.0.1
if (!process.env.FIRESTORE_EMULATOR_HOST) {
  process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080';
  console.log('📝 FIRESTORE_EMULATOR_HOST not set, defaulting to:', process.env.FIRESTORE_EMULATOR_HOST);
} else {
  // Normalize localhost to 127.0.0.1 to avoid hostname resolution issues
  if (process.env.FIRESTORE_EMULATOR_HOST.startsWith('localhost:')) {
    process.env.FIRESTORE_EMULATOR_HOST = process.env.FIRESTORE_EMULATOR_HOST.replace('localhost:', '127.0.0.1:');
    console.log('📝 Normalized FIRESTORE_EMULATOR_HOST to:', process.env.FIRESTORE_EMULATOR_HOST);
  } else {
    console.log('📝 Using FIRESTORE_EMULATOR_HOST:', process.env.FIRESTORE_EMULATOR_HOST);
  }
}

// Check if Firestore emulator is reachable
const emulatorHost = process.env.FIRESTORE_EMULATOR_HOST.split(':')[0];
const emulatorPort = parseInt(process.env.FIRESTORE_EMULATOR_HOST.split(':')[1] || '8080');

console.log('🔍 Checking Firestore emulator connectivity...');
const checkEmulator = () => {
  return new Promise((resolve, reject) => {
    const req = http.get(`http://${emulatorHost}:${emulatorPort}`, { timeout: 2000 }, (res) => {
      resolve(true);
    });
    
    req.on('error', (err) => {
      // Connection refused or timeout is expected if emulator is not running
      reject(err);
    });
    
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('Timeout'));
    });
  });
};

checkEmulator()
  .then(() => {
    console.log('✅ Firestore emulator is reachable');
  })
  .catch((err) => {
    console.warn('⚠️  Could not reach Firestore emulator at', `${emulatorHost}:${emulatorPort}`);
    console.warn('   Make sure emulators are running: npm run emulators:start');
    console.warn('   Continuing anyway...');
  })
  .finally(() => {
    // Log environment variables
    console.log('\n📝 Environment variables:');
    console.log('   FIRESTORE_EMULATOR_HOST:', process.env.FIRESTORE_EMULATOR_HOST);
    console.log('   GCLOUD_PROJECT:', process.env.GCLOUD_PROJECT);
    console.log('   GOOGLE_APPLICATION_CREDENTIALS:', process.env.GOOGLE_APPLICATION_CREDENTIALS || '(not set)');
    console.log('');
    
    runSeedScript();
  });

function runSeedScript() {
  // Determine script paths
  const scriptsDir = __dirname;
  const compiledPath = path.join(scriptsDir, '..', 'lib', 'scripts', 'seed-markets.js');
  const sourcePath = path.join(scriptsDir, 'seed-markets.ts');

  // Check if compiled JS exists
  const compiledExists = fs.existsSync(compiledPath);
  const sourceExists = fs.existsSync(sourcePath);

  if (!compiledExists && !sourceExists) {
    console.error('❌ Error: Neither compiled nor source seed script found!');
    console.error('   Expected compiled:', compiledPath);
    console.error('   Expected source:', sourcePath);
    process.exit(1);
  }

  let command;
  let args;
  let scriptPath;

  if (compiledExists) {
    // Use compiled JavaScript
    console.log('✅ Found compiled script, using:', compiledPath);
    command = 'node';
    args = [compiledPath];
    scriptPath = compiledPath;
  } else {
    // Use TypeScript source with ts-node
    console.log('⚠️  Compiled script not found, using TypeScript source with ts-node');
    console.log('   Source:', sourcePath);
    
    // Check if ts-node is available
    let tsNodePath;
    try {
      tsNodePath = require.resolve('ts-node');
    } catch (e) {
      console.error('❌ Error: ts-node is not installed!');
      console.error('   Please run: npm install --save-dev ts-node');
      console.error('   Or run: npm run build (to compile TypeScript first)');
      process.exit(1);
    }
    
    // Use ts-node to run TypeScript directly
    // ts-node will use tsconfig.json settings automatically
    command = 'node';
    args = ['-r', 'ts-node/register', sourcePath];
    scriptPath = sourcePath;
    console.log('✅ Using ts-node to run TypeScript source');
  }

  console.log('🚀 Running seed script...\n');

  // Spawn the process with environment variables inherited
  const child = spawn(command, args, {
    stdio: 'inherit',
    shell: false,
    env: process.env
  });

  // Handle process exit
  child.on('exit', (code) => {
    if (code === 0) {
      console.log('\n✅ Seed script completed successfully');
    } else {
      console.error(`\n❌ Seed script exited with code ${code}`);
    }
    process.exit(code || 0);
  });

  // Handle errors
  child.on('error', (error) => {
    console.error('❌ Error spawning seed script:', error.message);
    process.exit(1);
  });
}


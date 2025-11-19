/**
 * Dev Debug Panel - Only visible in development mode
 * Provides quick access to UID, token, admin status, and dev utilities
 */

import React, { useState, useEffect } from 'react';
import { Copy, RefreshCw, Shield, User, X, Wallet } from 'lucide-react';
import { useAuth, auth } from '../hooks/useAuth';
import { API_BASE_URL } from '../config';

// Export auth instance for window.__APP_DEBUG__
export { auth };

interface DevDebugPanelProps {
  onClose?: () => void;
}

export const DevDebugPanel: React.FC<DevDebugPanelProps> = ({ onClose }) => {
  const { user, token, userId, refreshToken, isAdmin } = useAuth();
  const [tokenVisible, setTokenVisible] = useState(false);
  const [granting, setGranting] = useState(false);
  const [grantMessage, setGrantMessage] = useState<string | null>(null);
  const [walletAddress, setWalletAddress] = useState('');
  const [savingWallet, setSavingWallet] = useState(false);

  // Set up window.__APP_DEBUG__ for console access
  useEffect(() => {
    if (import.meta.env.DEV) {
      (window as any).__APP_DEBUG__ = {
        getAuth: () => auth,
        getUID: () => auth.currentUser?.uid || null,
        getIdToken: async (force = false) => {
          if (auth.currentUser) {
            return await auth.currentUser.getIdToken(force);
          }
          return null;
        },
        refreshToken: async () => {
          if (auth.currentUser) {
            const newToken = await auth.currentUser.getIdToken(true);
            console.log('Token refreshed:', newToken);
            return newToken;
          }
          return null;
        }
      };
      console.log('🔧 Dev Debug Panel: window.__APP_DEBUG__ available');
      console.log('   Try: await window.__APP_DEBUG__.getUID()');
      console.log('   Try: await window.__APP_DEBUG__.getIdToken()');
    }
  }, []);

  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text).then(() => {
      console.log(`✅ Copied ${label} to clipboard`);
      // Show brief feedback
      const original = document.title;
      document.title = `✓ Copied ${label}!`;
      setTimeout(() => {
        document.title = original;
      }, 1000);
    }).catch(err => {
      console.error('Failed to copy:', err);
    });
  };

  const handleGrantAdmin = async () => {
    if (!userId) {
      setGrantMessage('Error: Not signed in - no UID available');
      return;
    }

    // Safety check: only allow in dev/emulator
    if (!import.meta.env.DEV && !import.meta.env.VITE_USE_FIREBASE_EMULATOR) {
      setGrantMessage('Error: Grant admin only works in development/emulator mode');
      return;
    }

    setGranting(true);
    setGrantMessage(null);

    // Try with token first, then without if 403 (emulator allows unauthenticated)
    const tryGrant = async (includeAuth: boolean) => {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json'
      };
      
      if (includeAuth && token) {
        headers['Authorization'] = `Bearer ${token}`;
      }

      const response = await fetch(`${API_BASE_URL}/v1/admin/grant-admin`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ uid: userId })
      });

      const data = await response.json();

      if (response.ok) {
        setGrantMessage('✅ Admin granted! Refreshing token...');
        // Refresh token to get new claim
        if (refreshToken) {
          await refreshToken();
          setTimeout(() => {
            window.location.reload();
          }, 1000);
        } else {
          // Fallback: reload page
          setTimeout(() => {
            window.location.reload();
          }, 2000);
        }
        return true;
      } else if (response.status === 403 && includeAuth && import.meta.env.DEV) {
        // If 403 with auth in dev, try without auth (emulator allows it)
        console.log('Grant admin returned 403 with auth, retrying without auth in emulator mode...');
        return await tryGrant(false);
      } else {
        const errorMsg = data.error || `Failed to grant admin (${response.status})`;
        console.error(`❌ DevDebugPanel: Grant admin failed:`, {
          status: response.status,
          statusText: response.statusText,
          error: errorMsg,
          response: data
        });
        setGrantMessage(`Error: ${errorMsg}. Status: ${response.status}. Check console for details.`);
        if (response.status === 403) {
          setGrantMessage('Error: 403 Forbidden. Make sure emulators are running and you are calling the emulator-only endpoint. Check console for full error details.');
        }
        return false;
      }
    };

    try {
      await tryGrant(true);
    } catch (error: any) {
      setGrantMessage(`Error: ${error.message}`);
    } finally {
      setGranting(false);
    }
  };

  const handleSaveWalletAddress = async () => {
    if (!userId || !token || !walletAddress) {
      setGrantMessage('Error: Missing UID, token, or wallet address');
      return;
    }

    // Validate wallet address format (basic check)
    if (!walletAddress.startsWith('0x') || walletAddress.length !== 42) {
      setGrantMessage('Error: Invalid wallet address format (should be 0x followed by 40 hex chars)');
      return;
    }

    setSavingWallet(true);
    setGrantMessage(null);

    try {
      // Call API to update user doc with wallet address
      const response = await fetch(`${API_BASE_URL}/v1/users/${userId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ wallet_address: walletAddress })
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || `Failed to save wallet address (${response.status})`);
      }

      setGrantMessage('✅ Wallet address saved!');
      setWalletAddress('');
      // Refresh token to get updated user data
      if (refreshToken) {
        await refreshToken();
      }
    } catch (error: any) {
      setGrantMessage(`Error: ${error.message}`);
    } finally {
      setSavingWallet(false);
    }
  };

  // Only render in dev mode
  if (!import.meta.env.DEV) {
    return null;
  }

  const maskedToken = token ? `${token.substring(0, 20)}...${token.substring(token.length - 10)}` : 'Not available';

  return (
    <div className="fixed bottom-4 right-4 bg-[var(--panel)] border border-[var(--glass-border)] rounded-lg shadow-lg p-4 max-w-md z-50">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-[var(--text)] font-semibold text-sm flex items-center gap-2">
          <Shield className="w-4 h-4 text-yellow-500" />
          Dev Debug Panel
        </h3>
        {onClose && (
          <button
            onClick={onClose}
            className="text-[var(--muted-text)] hover:text-[var(--text)] transition-colors"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="space-y-3 text-sm">
        {/* UID */}
        <div>
          <div className="flex items-center gap-2 mb-1">
            <User className="w-3 h-3 text-[var(--muted-text)]" />
            <span className="text-[var(--muted-text)]">UID:</span>
          </div>
          <div className="flex items-center gap-2">
            <code className="flex-1 bg-[var(--panel-2)] px-2 py-1 rounded text-[var(--text)] text-xs font-mono">
              {userId || 'Not signed in'}
            </code>
            {userId && (
              <button
                onClick={() => copyToClipboard(userId, 'UID')}
                className="p-1.5 bg-[var(--panel-2)] hover:bg-[var(--accent)]/20 rounded transition-colors"
                title="Copy UID"
              >
                <Copy className="w-3 h-3 text-[var(--accent)]" />
              </button>
            )}
          </div>
        </div>

        {/* Token */}
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[var(--muted-text)]">Token:</span>
          </div>
          <div className="flex items-center gap-2">
            <code className="flex-1 bg-[var(--panel-2)] px-2 py-1 rounded text-[var(--text)] text-xs font-mono break-all">
              {tokenVisible ? token : maskedToken}
            </code>
            <button
              onClick={() => setTokenVisible(!tokenVisible)}
              className="p-1.5 bg-[var(--panel-2)] hover:bg-[var(--accent)]/20 rounded transition-colors text-xs"
              title={tokenVisible ? 'Hide token' : 'Show token'}
            >
              {tokenVisible ? 'Hide' : 'Show'}
            </button>
            {token && (
              <button
                onClick={() => copyToClipboard(token, 'Token')}
                className="p-1.5 bg-[var(--panel-2)] hover:bg-[var(--accent)]/20 rounded transition-colors"
                title="Copy token"
              >
                <Copy className="w-3 h-3 text-[var(--accent)]" />
              </button>
            )}
          </div>
        </div>

        {/* Admin Status */}
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[var(--muted-text)]">Admin:</span>
            <span className={`px-2 py-0.5 rounded text-xs font-medium ${
              isAdmin 
                ? 'bg-green-500/20 text-green-400' 
                : 'bg-red-500/20 text-red-400'
            }`}>
              {isAdmin ? 'Yes' : 'No'}
            </span>
          </div>
        </div>

        {/* Wallet Address (Dev Only) */}
        {user && token && (
          <div className="pt-2 border-t border-[var(--glass-border)]">
            <div className="flex items-center gap-2 mb-1">
              <Wallet className="w-3 h-3 text-[var(--muted-text)]" />
              <span className="text-[var(--muted-text)] text-xs">Wallet Address (Dev):</span>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={walletAddress}
                onChange={(e) => setWalletAddress(e.target.value)}
                placeholder="0x..."
                className="flex-1 bg-[var(--panel-2)] px-2 py-1 rounded text-[var(--text)] text-xs font-mono"
              />
              <button
                onClick={handleSaveWalletAddress}
                disabled={savingWallet || !walletAddress}
                className="px-2 py-1 bg-[var(--accent)]/20 text-[var(--accent)] rounded hover:bg-[var(--accent)]/30 transition-colors text-xs disabled:opacity-50"
              >
                {savingWallet ? 'Saving...' : 'Save'}
              </button>
            </div>
          </div>
        )}

        {/* Actions */}
        <div className="flex flex-col gap-2 pt-2 border-t border-[var(--glass-border)]">
          {token && refreshToken && (
            <button
              onClick={refreshToken}
              className="flex items-center justify-center gap-2 px-3 py-1.5 bg-[var(--accent)]/20 text-[var(--accent)] rounded hover:bg-[var(--accent)]/30 transition-colors text-xs font-medium"
            >
              <RefreshCw className="w-3 h-3" />
              Refresh Token
            </button>
          )}

          {user && token && (
            <button
              onClick={handleGrantAdmin}
              disabled={granting || isAdmin}
              className="flex items-center justify-center gap-2 px-3 py-1.5 bg-yellow-500/20 text-yellow-400 rounded hover:bg-yellow-500/30 transition-colors text-xs font-medium disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Shield className="w-3 h-3" />
              {granting ? 'Granting...' : isAdmin ? 'Already Admin' : 'Grant Admin'}
            </button>
          )}

          {grantMessage && (
            <div className={`text-xs px-2 py-1 rounded ${
              grantMessage.startsWith('✅') 
                ? 'bg-green-500/20 text-green-400' 
                : 'bg-red-500/20 text-red-400'
            }`}>
              {grantMessage}
            </div>
          )}
        </div>

        {/* Console Helper */}
        <div className="pt-2 border-t border-[var(--glass-border)] text-xs text-[var(--muted-text)]">
          <div>Console: <code className="bg-[var(--panel-2)] px-1 rounded">window.__APP_DEBUG__</code></div>
        </div>
      </div>
    </div>
  );
};


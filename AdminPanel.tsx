/**
 * Admin Panel Component
 * Provides user management, balance adjustment, and market resolution
 */

import React, { useState, useEffect } from 'react';
import { Users, DollarSign, TrendingUp, FileText, Search, Edit, Check, X } from 'lucide-react';

interface User {
  user_id: string;
  email?: string;
  balance: string;
  created_at?: string;
}

interface Market {
  market_id: string;
  title: string;
  q_yes: string;
  q_no: string;
  b: string;
  volume: string;
  fees: string;
  status: string;
  outcome: string | null;
}

interface AdminPanelProps {
  apiBaseUrl: string;
  authToken: string;
}

export const AdminPanel: React.FC<AdminPanelProps> = ({ apiBaseUrl, authToken }) => {
  const [activeTab, setActiveTab] = useState<'users' | 'markets' | 'ledger'>('users');
  const [users, setUsers] = useState<User[]>([]);
  const [markets, setMarkets] = useState<Market[]>([]);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [selectedMarket, setSelectedMarket] = useState<Market | null>(null);
  const [balanceDelta, setBalanceDelta] = useState('');
  const [balanceReason, setBalanceReason] = useState('');
  const [showBalanceModal, setShowBalanceModal] = useState(false);
  const [showResolveModal, setShowResolveModal] = useState(false);
  const [resolveOutcome, setResolveOutcome] = useState<'yes' | 'no' | null>(null);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    if (activeTab === 'users') {
      loadUsers();
    } else if (activeTab === 'markets') {
      loadMarkets();
    }
  }, [activeTab]);

  const loadUsers = async () => {
    try {
      const response = await fetch(`${apiBaseUrl}/api/v1/admin/users`, {
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      const data = await response.json();
      setUsers(data.users || []);
    } catch (error) {
      console.error('Error loading users:', error);
    }
  };

  const loadMarkets = async () => {
    try {
      const response = await fetch(`${apiBaseUrl}/api/v1/admin/markets`, {
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      const data = await response.json();
      setMarkets(data.markets || []);
    } catch (error) {
      console.error('Error loading markets:', error);
    }
  };

  const handleAdjustBalance = async () => {
    if (!selectedUser || !balanceDelta || !balanceReason) return;

    setLoading(true);
    try {
      const response = await fetch(`${apiBaseUrl}/api/v1/admin/users/${selectedUser.user_id}/balance`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${authToken}`
        },
        body: JSON.stringify({
          delta: balanceDelta,
          reason: balanceReason,
          idempotency_key: `admin_${Date.now()}_${Math.random()}`
        })
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Failed to adjust balance');
      }

      setShowBalanceModal(false);
      setBalanceDelta('');
      setBalanceReason('');
      setSelectedUser(null);
      await loadUsers();
    } catch (error: any) {
      alert(error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleResolveMarket = async () => {
    if (!selectedMarket || !resolveOutcome) return;

    if (!confirm(`Are you sure you want to resolve this market as "${resolveOutcome.toUpperCase()}"?`)) {
      return;
    }

    setLoading(true);
    try {
      const response = await fetch(`${apiBaseUrl}/api/v1/admin/markets/${selectedMarket.market_id}/resolve`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${authToken}`
        },
        body: JSON.stringify({ outcome: resolveOutcome })
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Failed to resolve market');
      }

      setShowResolveModal(false);
      setResolveOutcome(null);
      setSelectedMarket(null);
      await loadMarkets();
    } catch (error: any) {
      alert(error.message);
    } finally {
      setLoading(false);
    }
  };

  const filteredUsers = users.filter(user =>
    user.email?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    user.user_id.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-[var(--bg)] py-8 px-4">
      <div className="max-w-[1400px] mx-auto">
        <h1 className="text-3xl font-bold text-[var(--text)] mb-6">Admin Control Panel</h1>

        {/* Tabs */}
        <div className="flex gap-4 mb-6 border-b border-[var(--glass-border)]">
          <button
            onClick={() => setActiveTab('users')}
            className={`px-4 py-2 font-medium transition-colors ${
              activeTab === 'users'
                ? 'text-[var(--accent)] border-b-2 border-[var(--accent)]'
                : 'text-[var(--muted-text)] hover:text-[var(--text)]'
            }`}
          >
            <Users className="w-4 h-4 inline mr-2" />
            Users
          </button>
          <button
            onClick={() => setActiveTab('markets')}
            className={`px-4 py-2 font-medium transition-colors ${
              activeTab === 'markets'
                ? 'text-[var(--accent)] border-b-2 border-[var(--accent)]'
                : 'text-[var(--muted-text)] hover:text-[var(--text)]'
            }`}
          >
            <TrendingUp className="w-4 h-4 inline mr-2" />
            Markets
          </button>
          <button
            onClick={() => setActiveTab('ledger')}
            className={`px-4 py-2 font-medium transition-colors ${
              activeTab === 'ledger'
                ? 'text-[var(--accent)] border-b-2 border-[var(--accent)]'
                : 'text-[var(--muted-text)] hover:text-[var(--text)]'
            }`}
          >
            <FileText className="w-4 h-4 inline mr-2" />
            Ledger
          </button>
        </div>

        {/* Users Tab */}
        {activeTab === 'users' && (
          <div>
            <div className="flex gap-4 mb-4">
              <div className="relative flex-1 max-w-md">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-[var(--muted-text)]" />
                <input
                  type="text"
                  placeholder="Search users..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full bg-[var(--panel-2)] text-[var(--text)] pl-10 pr-4 py-2 rounded-lg border border-[var(--glass-border)] focus:outline-none focus:border-[var(--accent)]"
                />
              </div>
            </div>

            <div className="bg-[var(--panel)] rounded-lg border border-[var(--glass-border)] overflow-hidden">
              <table className="w-full">
                <thead className="bg-[var(--panel-2)]">
                  <tr>
                    <th className="px-4 py-3 text-left text-[var(--text)] font-semibold">ID</th>
                    <th className="px-4 py-3 text-left text-[var(--text)] font-semibold">Email</th>
                    <th className="px-4 py-3 text-left text-[var(--text)] font-semibold">Balance</th>
                    <th className="px-4 py-3 text-left text-[var(--text)] font-semibold">Created</th>
                    <th className="px-4 py-3 text-left text-[var(--text)] font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredUsers.map((user) => (
                    <tr key={user.user_id} className="border-t border-[var(--glass-border)]">
                      <td className="px-4 py-3 text-[var(--text)] text-sm">{user.user_id.slice(0, 8)}...</td>
                      <td className="px-4 py-3 text-[var(--text)]">{user.email || 'N/A'}</td>
                      <td className="px-4 py-3 text-[var(--text)] font-semibold">${parseFloat(user.balance).toFixed(2)}</td>
                      <td className="px-4 py-3 text-[var(--muted-text)] text-sm">
                        {user.created_at ? new Date(user.created_at).toLocaleDateString() : 'N/A'}
                      </td>
                      <td className="px-4 py-3">
                        <button
                          onClick={() => {
                            setSelectedUser(user);
                            setShowBalanceModal(true);
                          }}
                          className="px-3 py-1 bg-[var(--accent)]/20 text-[var(--accent)] rounded hover:bg-[var(--accent)]/30 transition-colors text-sm"
                        >
                          <DollarSign className="w-4 h-4 inline mr-1" />
                          Adjust Balance
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Markets Tab */}
        {activeTab === 'markets' && (
          <div>
            <div className="bg-[var(--panel)] rounded-lg border border-[var(--glass-border)] overflow-hidden">
              <table className="w-full">
                <thead className="bg-[var(--panel-2)]">
                  <tr>
                    <th className="px-4 py-3 text-left text-[var(--text)] font-semibold">Title</th>
                    <th className="px-4 py-3 text-left text-[var(--text)] font-semibold">q_yes</th>
                    <th className="px-4 py-3 text-left text-[var(--text)] font-semibold">q_no</th>
                    <th className="px-4 py-3 text-left text-[var(--text)] font-semibold">Volume</th>
                    <th className="px-4 py-3 text-left text-[var(--text)] font-semibold">Status</th>
                    <th className="px-4 py-3 text-left text-[var(--text)] font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {markets.map((market) => (
                    <tr key={market.market_id} className="border-t border-[var(--glass-border)]">
                      <td className="px-4 py-3 text-[var(--text)]">{market.title}</td>
                      <td className="px-4 py-3 text-[var(--text)]">{parseFloat(market.q_yes).toFixed(2)}</td>
                      <td className="px-4 py-3 text-[var(--text)]">{parseFloat(market.q_no).toFixed(2)}</td>
                      <td className="px-4 py-3 text-[var(--text)]">${parseFloat(market.volume).toFixed(2)}</td>
                      <td className="px-4 py-3">
                        <span className={`px-2 py-1 rounded text-xs ${
                          market.status === 'open' ? 'bg-green-500/20 text-green-400' :
                          market.status === 'resolved' ? 'bg-blue-500/20 text-blue-400' :
                          'bg-gray-500/20 text-gray-400'
                        }`}>
                          {market.status}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        {market.status === 'open' && (
                          <button
                            onClick={() => {
                              setSelectedMarket(market);
                              setShowResolveModal(true);
                            }}
                            className="px-3 py-1 bg-[var(--yes)]/20 text-[var(--yes)] rounded hover:bg-[var(--yes)]/30 transition-colors text-sm"
                          >
                            Resolve
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Ledger Tab */}
        {activeTab === 'ledger' && (
          <div className="bg-[var(--panel)] rounded-lg border border-[var(--glass-border)] p-6">
            <p className="text-[var(--muted-text)]">Ledger viewer - implement as needed</p>
          </div>
        )}

        {/* Balance Adjustment Modal */}
        {showBalanceModal && selectedUser && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
            <div className="bg-[var(--panel)] rounded-lg border border-[var(--glass-border)] p-6 max-w-md w-full">
              <h3 className="text-[var(--text)] font-bold text-xl mb-4">Adjust Balance</h3>
              <div className="space-y-4 mb-6">
                <div>
                  <label className="block text-[var(--muted-text)] text-sm mb-2">User: {selectedUser.email || selectedUser.user_id}</label>
                  <label className="block text-[var(--muted-text)] text-sm mb-2">Current Balance: ${parseFloat(selectedUser.balance).toFixed(2)}</label>
                </div>
                <div>
                  <label className="block text-[var(--muted-text)] text-sm mb-2">Delta ($)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={balanceDelta}
                    onChange={(e) => setBalanceDelta(e.target.value)}
                    placeholder="e.g., 100.00 or -50.00"
                    className="w-full bg-[var(--panel-2)] text-[var(--text)] px-4 py-2 rounded-lg border border-[var(--glass-border)] focus:outline-none focus:border-[var(--accent)]"
                  />
                </div>
                <div>
                  <label className="block text-[var(--muted-text)] text-sm mb-2">Reason</label>
                  <input
                    type="text"
                    value={balanceReason}
                    onChange={(e) => setBalanceReason(e.target.value)}
                    placeholder="e.g., Manual topup"
                    className="w-full bg-[var(--panel-2)] text-[var(--text)] px-4 py-2 rounded-lg border border-[var(--glass-border)] focus:outline-none focus:border-[var(--accent)]"
                  />
                </div>
              </div>
              <div className="flex gap-3">
                <button
                  onClick={() => {
                    setShowBalanceModal(false);
                    setSelectedUser(null);
                    setBalanceDelta('');
                    setBalanceReason('');
                  }}
                  className="flex-1 py-2 px-4 bg-[var(--panel-2)] text-[var(--text)] rounded-lg hover:bg-[var(--panel)] transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleAdjustBalance}
                  disabled={loading || !balanceDelta || !balanceReason}
                  className="flex-1 py-2 px-4 bg-[var(--accent)] text-white rounded-lg hover:bg-[var(--accent)]/90 transition-colors disabled:opacity-50"
                >
                  {loading ? 'Processing...' : 'Confirm'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Resolve Market Modal */}
        {showResolveModal && selectedMarket && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
            <div className="bg-[var(--panel)] rounded-lg border border-[var(--glass-border)] p-6 max-w-md w-full">
              <h3 className="text-[var(--text)] font-bold text-xl mb-4">Resolve Market</h3>
              <div className="space-y-4 mb-6">
                <p className="text-[var(--text)]">{selectedMarket.title}</p>
                <div className="flex gap-3">
                  <button
                    onClick={() => setResolveOutcome('yes')}
                    className={`flex-1 py-3 px-4 rounded-lg font-semibold transition-all ${
                      resolveOutcome === 'yes'
                        ? 'bg-[var(--yes)]/30 text-[var(--yes)] border-2 border-[var(--yes)]'
                        : 'bg-[var(--yes)]/10 text-[var(--yes)]/70 border-2 border-transparent'
                    }`}
                  >
                    YES
                  </button>
                  <button
                    onClick={() => setResolveOutcome('no')}
                    className={`flex-1 py-3 px-4 rounded-lg font-semibold transition-all ${
                      resolveOutcome === 'no'
                        ? 'bg-[var(--no)]/30 text-[var(--no)] border-2 border-[var(--no)]'
                        : 'bg-[var(--no)]/10 text-[var(--no)]/70 border-2 border-transparent'
                    }`}
                  >
                    NO
                  </button>
                </div>
              </div>
              <div className="flex gap-3">
                <button
                  onClick={() => {
                    setShowResolveModal(false);
                    setSelectedMarket(null);
                    setResolveOutcome(null);
                  }}
                  className="flex-1 py-2 px-4 bg-[var(--panel-2)] text-[var(--text)] rounded-lg hover:bg-[var(--panel)] transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleResolveMarket}
                  disabled={loading || !resolveOutcome}
                  className="flex-1 py-2 px-4 bg-[var(--accent)] text-white rounded-lg hover:bg-[var(--accent)]/90 transition-colors disabled:opacity-50"
                >
                  {loading ? 'Processing...' : 'Resolve'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};


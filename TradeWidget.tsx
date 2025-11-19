/**
 * TradeWidget Component
 * Displays trading interface for a market with YES/NO options
 */

import React, { useState, useEffect, useCallback } from 'react';
import { CheckCircle2, XCircle, AlertCircle } from 'lucide-react';
import Decimal from 'decimal.js';

interface TradeEstimate {
  cost_before_fee: string;
  fee: string;
  delta_shares: string;
  avg_price: string;
  p_after: string;
  p_before: string;
}

interface TradeWidgetProps {
  marketId: string;
  marketTitle: string;
  p_yes: string;
  p_no: string;
  userBalance: string;
  apiBaseUrl: string;
  authToken: string;
  userId: string;
  onTradeSuccess?: () => void;
}

export const TradeWidget: React.FC<TradeWidgetProps> = ({
  marketId,
  marketTitle,
  p_yes,
  p_no,
  userBalance,
  apiBaseUrl,
  authToken,
  userId,
  onTradeSuccess
}) => {
  const [selectedSide, setSelectedSide] = useState<'yes' | 'no' | null>(null);
  const [amount, setAmount] = useState('');
  const [estimate, setEstimate] = useState<TradeEstimate | null>(null);
  const [loading, setLoading] = useState(false);
  const [estimating, setEstimating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showConfirm, setShowConfirm] = useState(false);
  const [tradeInProgress, setTradeInProgress] = useState(false);

  // Debounced estimation
  useEffect(() => {
    if (!selectedSide || !amount || new Decimal(amount).lte(0)) {
      setEstimate(null);
      return;
    }

    const timer = setTimeout(async () => {
      setEstimating(true);
      setError(null);
      
      try {
        const response = await fetch(`${apiBaseUrl}/v1/trade/estimate`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${authToken}`
          },
          body: JSON.stringify({
            user_id: userId,
            market_id: marketId,
            side: selectedSide,
            amount: amount
          })
        });

        if (!response.ok) {
          const data = await response.json();
          throw new Error(data.error || 'Failed to estimate trade');
        }

        const data = await response.json();
        setEstimate(data);
      } catch (err: any) {
        setError(err.message);
        setEstimate(null);
      } finally {
        setEstimating(false);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [selectedSide, amount, marketId, userId, apiBaseUrl, authToken]);

  const handlePercentClick = (percent: number) => {
    const balance = new Decimal(userBalance);
    const amountValue = balance.times(percent / 100);
    setAmount(amountValue.toString());
  };

  const handleTrade = async () => {
    if (!selectedSide || !amount || !estimate) return;

    setTradeInProgress(true);
    setError(null);

    try {
      const idempotencyKey = `${userId}_${marketId}_${Date.now()}_${Math.random()}`;
      
      const response = await fetch(`${apiBaseUrl}/v1/trade/buy`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${authToken}`
        },
        body: JSON.stringify({
          user_id: userId,
          market_id: marketId,
          side: selectedSide,
          amount: amount,
          idempotency_key: idempotencyKey
        })
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Trade failed');
      }

      const data = await response.json();
      setShowConfirm(false);
      setAmount('');
      setEstimate(null);
      setSelectedSide(null);
      
      if (onTradeSuccess) {
        onTradeSuccess();
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setTradeInProgress(false);
    }
  };

  const balanceDecimal = new Decimal(userBalance);
  const amountDecimal = amount ? new Decimal(amount) : new Decimal(0);
  const insufficientBalance = amountDecimal.gt(balanceDecimal);
  const canTrade = selectedSide && amount && estimate && !insufficientBalance && !loading;

  return (
    <div className="bg-[var(--panel-2)]/80 backdrop-blur-sm rounded-[var(--card-radius)] border border-[var(--glass-border)] shadow-[var(--card-shadow)] p-6">
      <h3 className="text-[var(--text)] font-semibold text-lg mb-4">{marketTitle}</h3>
      
      {/* YES/NO Toggle Buttons */}
      <div className="flex gap-3 mb-4">
        <button
          onClick={() => setSelectedSide('yes')}
          className={`flex-1 py-4 px-6 rounded-lg font-semibold text-lg transition-all ${
            selectedSide === 'yes'
              ? 'bg-[var(--yes)]/30 text-[var(--yes)] border-2 border-[var(--yes)] shadow-lg'
              : 'bg-[var(--yes)]/10 text-[var(--yes)]/70 border-2 border-transparent hover:bg-[var(--yes)]/20'
          }`}
          aria-label="Select YES"
        >
          <div className="flex items-center justify-center gap-2">
            <CheckCircle2 className="w-5 h-5" />
            <span>YES</span>
            <span className="text-sm opacity-75">({(parseFloat(p_yes) * 100).toFixed(1)}%)</span>
          </div>
        </button>
        
        <button
          onClick={() => setSelectedSide('no')}
          className={`flex-1 py-4 px-6 rounded-lg font-semibold text-lg transition-all ${
            selectedSide === 'no'
              ? 'bg-[var(--no)]/30 text-[var(--no)] border-2 border-[var(--no)] shadow-lg'
              : 'bg-[var(--no)]/10 text-[var(--no)]/70 border-2 border-transparent hover:bg-[var(--no)]/20'
          }`}
          aria-label="Select NO"
        >
          <div className="flex items-center justify-center gap-2">
            <XCircle className="w-5 h-5" />
            <span>NO</span>
            <span className="text-sm opacity-75">({(parseFloat(p_no) * 100).toFixed(1)}%)</span>
          </div>
        </button>
      </div>

      {/* Amount Input */}
      <div className="mb-4">
        <label className="block text-[var(--muted-text)] text-sm mb-2">Trade sum ($)</label>
        <input
          type="number"
          step="0.01"
          min="0"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder="0.00"
          className="w-full bg-[var(--panel)] text-[var(--text)] px-4 py-3 rounded-lg border border-[var(--glass-border)] focus:outline-none focus:border-[var(--accent)] transition-colors"
          aria-label="Trade amount"
        />
        
        {/* Quick Percent Buttons */}
        <div className="flex gap-2 mt-2">
          {[10, 25, 50, 75, 100].map((percent) => (
            <button
              key={percent}
              onClick={() => handlePercentClick(percent)}
              className="flex-1 px-3 py-1.5 bg-[var(--panel)] text-[var(--muted-text)] text-xs rounded hover:bg-[var(--panel-2)] hover:text-[var(--text)] transition-colors"
              aria-label={`Use ${percent}% of balance`}
            >
              {percent}%
            </button>
          ))}
        </div>
      </div>

      {/* Estimation Box */}
      {estimate && (
        <div className="bg-[var(--panel)] rounded-lg p-4 mb-4 border border-[var(--glass-border)]">
          <h4 className="text-[var(--text)] font-medium mb-3">You will get:</h4>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-[var(--muted-text)]">Shares:</span>
              <span className="text-[var(--text)] font-semibold">{parseFloat(estimate.delta_shares).toFixed(6)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--muted-text)]">Average price:</span>
              <span className="text-[var(--text)] font-semibold">${parseFloat(estimate.avg_price).toFixed(4)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--muted-text)]">Marginal price after:</span>
              <span className="text-[var(--text)] font-semibold">${parseFloat(estimate.p_after).toFixed(4)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--muted-text)]">Fee (1%):</span>
              <span className="text-[var(--text)] font-semibold">${parseFloat(estimate.fee).toFixed(2)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--muted-text)]">New market probability (YES):</span>
              <span className="text-[var(--text)] font-semibold">{(parseFloat(estimate.p_after) * 100).toFixed(2)}%</span>
            </div>
            <div className="flex justify-between pt-2 border-t border-[var(--glass-border)]">
              <span className="text-[var(--muted-text)]">Trading volume impact:</span>
              <span className="text-[var(--text)] font-semibold">${parseFloat(estimate.cost_before_fee).toFixed(2)}</span>
            </div>
          </div>
        </div>
      )}

      {estimating && (
        <div className="text-center text-[var(--muted-text)] text-sm mb-4">Calculating...</div>
      )}

      {error && (
        <div className="mb-4 p-3 bg-red-500/10 border border-red-500/30 rounded-lg flex items-center gap-2 text-red-400 text-sm">
          <AlertCircle className="w-4 h-4" />
          <span>{error}</span>
        </div>
      )}

      {insufficientBalance && (
        <div className="mb-4 p-3 bg-yellow-500/10 border border-yellow-500/30 rounded-lg flex items-center gap-2 text-yellow-400 text-sm">
          <AlertCircle className="w-4 h-4" />
          <span>Insufficient balance. You have ${balanceDecimal.toFixed(2)}</span>
        </div>
      )}

      {/* Trade Button */}
      <button
        onClick={() => setShowConfirm(true)}
        disabled={!canTrade || tradeInProgress}
        className={`w-full py-3 px-6 rounded-lg font-semibold transition-all ${
          canTrade && !tradeInProgress
            ? 'bg-[var(--accent)] text-white hover:bg-[var(--accent)]/90 shadow-lg'
            : 'bg-[var(--panel)] text-[var(--muted-text)] cursor-not-allowed'
        }`}
        aria-label="Execute trade"
      >
        {tradeInProgress ? 'Processing...' : 'Trade'}
      </button>

      {/* Confirmation Modal */}
      {showConfirm && estimate && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-[var(--panel)] rounded-lg border border-[var(--glass-border)] p-6 max-w-md w-full">
            <h3 className="text-[var(--text)] font-bold text-xl mb-4">Confirm Trade</h3>
            <div className="space-y-3 mb-6">
              <div className="flex justify-between">
                <span className="text-[var(--muted-text)]">Side:</span>
                <span className="text-[var(--text)] font-semibold uppercase">{selectedSide}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--muted-text)]">Amount:</span>
                <span className="text-[var(--text)] font-semibold">${amountDecimal.toFixed(2)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--muted-text)]">Shares:</span>
                <span className="text-[var(--text)] font-semibold">{parseFloat(estimate.delta_shares).toFixed(6)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--muted-text)]">Fee:</span>
                <span className="text-[var(--text)] font-semibold">${parseFloat(estimate.fee).toFixed(2)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--muted-text)]">Price after:</span>
                <span className="text-[var(--text)] font-semibold">${parseFloat(estimate.p_after).toFixed(4)}</span>
              </div>
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => setShowConfirm(false)}
                className="flex-1 py-2 px-4 bg-[var(--panel-2)] text-[var(--text)] rounded-lg hover:bg-[var(--panel)] transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleTrade}
                disabled={tradeInProgress}
                className="flex-1 py-2 px-4 bg-[var(--accent)] text-white rounded-lg hover:bg-[var(--accent)]/90 transition-colors disabled:opacity-50"
              >
                {tradeInProgress ? 'Processing...' : 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};


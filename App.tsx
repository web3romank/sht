/**
 * Updated App.tsx with TradeWidget integration and BalanceManager removal
 * 
 * Key changes:
 * - Removed BalanceManager component
 * - Integrated TradeWidget into MarketDetail
 * - Added Firebase Auth support
 * - Fetches real market data from API
 * - Added admin panel route
 */

import React, { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, useNavigate, useLocation } from 'react-router-dom';
import { ChevronDown, Search, Filter, Bookmark, TrendingUp, ArrowLeft, Menu, X, Wallet, Settings } from 'lucide-react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useAuth } from './hooks/useAuth';
import { useMarkets, useMarket } from './hooks/useMarkets';
import { useUserBalance } from './hooks/useUserBalance';
import { TradeWidget } from './components/TradeWidget';
import { AdminPanel } from './components/AdminPanel';
import { API_BASE_URL } from './config';

const queryClient = new QueryClient();

// DonutChart Component
const DonutChart = ({ percentage }: { percentage: number }) => {
  const radius = 45;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (percentage / 100) * circumference;

  return (
    <div className="relative w-32 h-32">
      <svg className="transform -rotate-90 w-full h-full">
        <circle
          cx="64"
          cy="64"
          r={radius}
          fill="none"
          stroke="rgba(255,255,255,0.08)"
          strokeWidth="10"
        />
        <circle
          cx="64"
          cy="64"
          r={radius}
          fill="none"
          stroke="#2ecc71"
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="transition-all duration-1000 ease-out"
          style={{ filter: 'drop-shadow(0 0 6px rgba(46, 204, 113, 0.4))' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-3xl font-bold text-[var(--text)]">{percentage}%</span>
        <span className="text-xs text-[var(--muted-text)]">chance</span>
      </div>
    </div>
  );
};

// MarketCard Component
const MarketCard = ({ market, onClick }: { market: any; onClick: () => void }) => {
  const pYes = parseFloat(market.p_yes || '0.5') * 100;
  
  return (
    <div
      onClick={onClick}
      className="bg-[var(--panel-2)] rounded-[var(--card-radius)] border border-[var(--glass-border)] shadow-[var(--card-shadow)] p-5 cursor-pointer transition-all duration-200 hover:translate-y-[-4px] hover:scale-[1.01] hover:shadow-[0_8px_24px_rgba(0,0,0,0.55)]"
    >
      <div className="flex items-start gap-4">
        <div className="flex-shrink-0 w-10 h-10 rounded-full bg-purple-600/20 border border-purple-500/30 flex items-center justify-center">
          <div className="w-6 h-6 bg-purple-500 rounded-sm transform rotate-45"></div>
        </div>
        
        <div className="flex-1 min-w-0">
          <h3 className="text-[var(--text)] font-semibold text-base mb-3 hover:text-[var(--accent)] transition-colors cursor-pointer">
            {market.title}
          </h3>
          
          <div className="flex items-center justify-between mt-4">
            <DonutChart percentage={pYes} />
            <div className="flex flex-col gap-2">
              <button className="px-5 py-2 bg-[var(--yes)]/20 text-[var(--yes)] rounded-lg font-medium hover:bg-[var(--yes)]/30 transition-all hover:shadow-lg">
                Yes
              </button>
              <button className="px-5 py-2 bg-[var(--no)]/20 text-[var(--no)] rounded-lg font-medium hover:bg-[var(--no)]/30 transition-all hover:shadow-lg">
                No
              </button>
            </div>
          </div>
        </div>
      </div>
      
      <div className="mt-4 pt-3 border-t border-[var(--glass-border)] flex items-center justify-between">
        <span className="text-[var(--muted-text)] text-sm">${parseFloat(market.volume || '0').toFixed(2)} Vol.</span>
        <div className="flex items-center gap-2">
          <button className="p-1.5 hover:bg-white/5 rounded transition-colors" aria-label="Gift">
            <svg className="w-4 h-4 text-[var(--muted-text)]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v13m0-13V6a2 2 0 112 2h-2zm0 0V5.5A2.5 2.5 0 109.5 8H12zm-7 4h14M5 12a2 2 0 110-4h14a2 2 0 110 4M5 12v7a2 2 0 002 2h10a2 2 0 002-2v-7" />
            </svg>
          </button>
          <button className="p-1.5 hover:bg-white/5 rounded transition-colors" aria-label="Bookmark">
            <Bookmark className="w-4 h-4 text-[var(--muted-text)]" />
          </button>
        </div>
      </div>
    </div>
  );
};

// WalletButton Component
const WalletButton = () => {
  const { user, token, userId } = useAuth();
  const { balance } = useUserBalance(userId);

  if (user) {
    return (
      <div className="flex items-center gap-2">
        <div className="bg-[var(--panel-2)] px-3 py-1.5 rounded-lg border border-[var(--glass-border)] flex items-center gap-2">
          <Wallet className="w-4 h-4 text-[var(--accent)]" />
          <span className="text-[var(--text)] text-sm font-medium">{userId?.slice(0, 8)}...</span>
          <span className="text-[var(--muted-text)]">|</span>
          <span className="text-[var(--accent)] text-sm font-bold">${parseFloat(balance).toFixed(2)}</span>
        </div>
      </div>
    );
  }

  return (
    <div className="text-[var(--muted-text)] text-sm">Connecting...</div>
  );
};

// TopHeader Component
const TopHeader = ({ onToggleMobileMenu, mobileMenuOpen }: { onToggleMobileMenu: () => void; mobileMenuOpen: boolean }) => {
  const navigate = useLocation();
  const { user } = useAuth();
  const isAdmin = (user as any)?.admin === true;

  return (
    <header className="bg-[var(--panel)] border-b border-[var(--glass-border)] px-4 md:px-6 py-3">
      <div className="max-w-[1400px] mx-auto flex items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <div className="bg-white px-3 py-1 rounded flex items-center gap-1">
            <span className="font-bold text-black">Pidar</span>
            <ChevronDown className="w-4 h-4 text-red-600" />
          </div>
          <div className="hidden sm:block bg-white px-3 py-1 rounded">
            <span className="font-bold text-black">Trade</span>
          </div>
        </div>
        
        <div className="hidden md:flex flex-1 max-w-2xl mx-4">
          <div className="relative w-full">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-[var(--muted-text)]" />
            <input
              type="text"
              placeholder="Search markets"
              className="w-full bg-[var(--panel-2)] text-[var(--text)] placeholder-[var(--muted-text)] pl-10 pr-4 py-2.5 rounded-lg border border-[var(--glass-border)] focus:outline-none focus:border-[var(--accent)] transition-colors"
              aria-label="Search markets"
            />
          </div>
        </div>
        
        <div className="flex items-center gap-3">
          <button className="hidden lg:flex items-center gap-1 text-[var(--accent)] text-sm font-medium hover:text-[var(--text)] transition-colors">
            <span className="w-2 h-2 bg-[var(--accent)] rounded-full"></span>
            How it works
          </button>
          {isAdmin && (
            <button
              onClick={() => window.location.href = '/admin'}
              className="px-3 py-1.5 bg-[var(--accent)]/20 text-[var(--accent)] rounded-lg hover:bg-[var(--accent)]/30 transition-colors text-sm flex items-center gap-2"
            >
              <Settings className="w-4 h-4" />
              Admin
            </button>
          )}
          <WalletButton />
          <button 
            className="md:hidden p-2 text-[var(--text)] hover:bg-white/5 rounded transition-colors"
            onClick={onToggleMobileMenu}
            aria-label="Toggle menu"
          >
            {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
      </div>
    </header>
  );
};

// PrimaryNav Component
const PrimaryNav = () => {
  const [activeTab, setActiveTab] = useState('prediction');
  const [activeSubNav, setActiveSubNav] = useState('trending');

  return (
    <nav className="bg-[var(--panel)] border-b border-[var(--glass-border)] px-4 md:px-6">
      <div className="max-w-[1400px] mx-auto">
        <div className="flex items-center gap-6 py-3 border-b border-[var(--glass-border)]">
          <button
            onClick={() => setActiveTab('prediction')}
            className={`flex items-center gap-2 text-sm font-medium px-3 py-2 rounded-lg transition-colors ${
              activeTab === 'prediction'
                ? 'text-[var(--text)] bg-white/5'
                : 'text-[var(--muted-text)] hover:text-[var(--text)] hover:bg-white/5'
            }`}
          >
            <TrendingUp className="w-4 h-4" />
            Prediction Markets
          </button>
        </div>
      </div>
    </nav>
  );
};

// MarketDetail Component with TradeWidget
const MarketDetailPage = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const marketId = location.pathname.split('/market/')[1];
  const { market, loading: marketLoading } = useMarket(marketId);
  const { user, token, userId } = useAuth();
  const { balance } = useUserBalance(userId);

  if (marketLoading) {
    return (
      <div className="min-h-screen bg-[var(--bg)] py-6 px-4">
        <div className="max-w-[1400px] mx-auto">
          <div className="text-[var(--text)]">Loading...</div>
        </div>
      </div>
    );
  }

  if (!market) {
    return (
      <div className="min-h-screen bg-[var(--bg)] py-6 px-4">
        <div className="max-w-[1400px] mx-auto">
          <div className="text-[var(--text)]">Market not found</div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--bg)] py-6 px-4">
      <div className="max-w-[1400px] mx-auto">
        <button
          onClick={() => navigate('/')}
          className="flex items-center gap-2 text-[var(--text)] hover:text-[var(--accent)] transition-colors mb-6 group"
        >
          <ArrowLeft className="w-5 h-5 group-hover:-translate-x-1 transition-transform" />
          <span className="font-medium">Back to Markets</span>
        </button>
        
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Market Info */}
          <div className="bg-[var(--panel)] rounded-[var(--card-radius)] border border-[var(--glass-border)] shadow-[var(--card-shadow)] p-8">
            <h1 className="text-[var(--text)] font-bold text-2xl mb-6">{market.title}</h1>
            
            <div className="space-y-4">
              <div className="flex justify-between">
                <span className="text-[var(--muted-text)]">YES Probability:</span>
                <span className="text-[var(--text)] font-bold">{(parseFloat(market.p_yes) * 100).toFixed(2)}%</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--muted-text)]">NO Probability:</span>
                <span className="text-[var(--text)] font-bold">{(parseFloat(market.p_no) * 100).toFixed(2)}%</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--muted-text)]">Volume:</span>
                <span className="text-[var(--text)] font-bold">${parseFloat(market.volume).toFixed(2)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--muted-text)]">Status:</span>
                <span className="text-[var(--text)] font-bold">{market.status}</span>
              </div>
            </div>
          </div>

          {/* Trade Widget */}
          {market.status === 'open' && token && userId && (
            <TradeWidget
              marketId={market.market_id}
              marketTitle={market.title}
              p_yes={market.p_yes}
              p_no={market.p_no}
              userBalance={balance}
              apiBaseUrl={API_BASE_URL}
              authToken={token}
              userId={userId}
              onTradeSuccess={() => {
                // Refresh market data
                window.location.reload();
              }}
            />
          )}
        </div>
      </div>
    </div>
  );
};

// Home Page
const HomePage = () => {
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { markets, loading } = useMarkets();

  const handleMarketClick = (marketId: string) => {
    navigate(`/market/${marketId}`);
  };

  if (loading) {
    return (
      <div className="min-h-screen" style={{ background: 'var(--bg)' }}>
        <div className="text-[var(--text)] text-center py-20">Loading markets...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen" style={{ background: 'var(--bg)' }}>
      <TopHeader onToggleMobileMenu={() => setMobileMenuOpen(!mobileMenuOpen)} mobileMenuOpen={mobileMenuOpen} />
      <PrimaryNav />
      
      <main className="px-4 md:px-6 py-8">
        <div className="max-w-[1400px] mx-auto">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            {markets.map((market) => (
              <MarketCard
                key={market.market_id}
                market={market}
                onClick={() => handleMarketClick(market.market_id)}
              />
            ))}
          </div>
        </div>
      </main>
    </div>
  );
};

// Admin Page
const AdminPage = () => {
  const { token } = useAuth();
  
  if (!token) {
    return <div className="min-h-screen bg-[var(--bg)] p-8">Please sign in to access admin panel</div>;
  }

  return <AdminPanel apiBaseUrl={API_BASE_URL} authToken={token} />;
};

// Main App Component
const AppContent = () => {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/market/:marketId" element={<MarketDetailPage />} />
      <Route path="/admin" element={<AdminPage />} />
    </Routes>
  );
};

// Main App with Providers
const App = () => {
  return (
    <BrowserRouter>
      <QueryClientProvider client={queryClient}>
        <AppContent />
      </QueryClientProvider>
    </BrowserRouter>
  );
};

export default App;


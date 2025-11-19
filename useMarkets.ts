/**
 * Custom hook for fetching markets from API
 */

import { useState, useEffect } from 'react';
import { API_BASE_URL } from '../config';

export interface Market {
  market_id: string;
  title: string;
  q_yes: string;
  q_no: string;
  b: string;
  p_yes: string;
  p_no: string;
  volume: string;
  fees: string;
  status: string;
  outcome: string | null;
}

export function useMarkets() {
  const [markets, setMarkets] = useState<Market[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchMarkets = async () => {
      const url = `${API_BASE_URL}/v1/markets`;
      console.log(`📊 useMarkets: Fetching markets from ${url}`);
      try {
        const response = await fetch(url);
        if (!response.ok) {
          const errorText = await response.text();
          console.error(`❌ useMarkets: Failed to fetch markets (${response.status}):`, errorText);
          throw new Error(`Failed to fetch markets: ${response.status} ${errorText}`);
        }
        const data = await response.json();
        const marketsList = data.markets || [];
        console.log(`✅ useMarkets: Fetched ${marketsList.length} markets`);
        if (marketsList.length === 0) {
          console.warn('⚠️  useMarkets: No markets returned from API. Make sure to run: npm run emulators:seed');
        }
        setMarkets(marketsList);
      } catch (err: any) {
        console.error('❌ useMarkets: Error:', err);
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };

    fetchMarkets();
  }, []);

  return { markets, loading, error };
}

export function useMarket(marketId: string) {
  const [market, setMarket] = useState<Market | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!marketId) {
      setLoading(false);
      return;
    }

    const fetchMarket = async () => {
      try {
        const response = await fetch(`${API_BASE_URL}/v1/markets/${marketId}`);
        if (!response.ok) {
          throw new Error('Failed to fetch market');
        }
        const data = await response.json();
        setMarket(data);
      } catch (err: any) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };

    fetchMarket();
  }, [marketId]);

  return { market, loading, error };
}


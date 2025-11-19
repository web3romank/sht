/**
 * Custom hook for fetching user balance
 * Falls back to API endpoint if Firestore read fails (e.g., permissions)
 */

import { useState, useEffect } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { API_BASE_URL } from '../config';

export function useUserBalance(userId: string | null, authToken: string | null = null) {
  const [balance, setBalance] = useState<string>('0');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!userId) {
      setBalance('0');
      setLoading(false);
      return;
    }

    const fetchBalance = async () => {
      let useApiFallback = false;
      
      // Try Firestore first (faster, direct)
      try {
        const userDoc = await getDoc(doc(db, 'users', userId));
        if (userDoc.exists()) {
          const data = userDoc.data();
          setBalance(data.balance || '0');
          setLoading(false);
          return;
        } else {
          // User doc doesn't exist - trigger creation via API
          console.log(`📝 User doc not found for ${userId}, triggering creation via API...`);
          useApiFallback = true;
        }
      } catch (error: any) {
        // If Firestore read fails (e.g., permissions), fall back to API
        console.warn('Firestore read failed, trying API fallback:', error.message);
        useApiFallback = true;
      }
      
      // Fallback to API endpoint if we have auth token (handles missing doc or permission errors)
      // Use public /v1/users/:uid endpoint (allows self-read and creates doc if missing)
      if (useApiFallback && authToken) {
        const apiUrl = `${API_BASE_URL}/v1/users/${userId}`;
        try {
          console.log(`🔄 useUserBalance: Trying API fallback: ${apiUrl}`);
          const response = await fetch(apiUrl, {
            headers: {
              'Authorization': `Bearer ${authToken}`
            }
          });
          
          if (response.ok) {
            const data = await response.json();
            const balance = data.user?.balance || '0';
            console.log(`✅ useUserBalance: API fallback succeeded, balance: ${balance}`);
            setBalance(balance);
            setLoading(false);
            return;
          } else {
            const errorText = await response.text();
            let errorData;
            try {
              errorData = JSON.parse(errorText);
            } catch {
              errorData = { error: errorText };
            }
            
            if (response.status === 403) {
              // User doesn't have permission (not their own data or not admin)
              console.warn(`⚠️  API fallback: Permission denied (403) - cannot read user balance. Response:`, errorData);
            } else if (response.status === 401) {
              // Invalid or missing token
              console.warn(`⚠️  API fallback: Unauthorized (401) - invalid token. Response:`, errorData);
            } else if (response.status === 404) {
              // User not found - in dev mode, API should return default user, so this shouldn't happen
              console.warn(`⚠️  API fallback: User not found (404). Response:`, errorData);
            } else {
              console.error(`❌ API fallback: Unexpected status ${response.status}. Response:`, errorData);
            }
          }
        } catch (apiError: any) {
          console.error(`❌ API fallback failed for ${apiUrl}:`, apiError);
          console.error('   Error details:', apiError.message, apiError.stack);
        }
      } else if (useApiFallback && !authToken) {
        console.warn('⚠️  useUserBalance: No auth token available for API fallback');
      }
      
      // Default fallback
      setBalance('0');
      setLoading(false);
    };

    fetchBalance();
  }, [userId, authToken]);

  return { balance, loading };
}


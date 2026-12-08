import { useEffect, useState } from 'react';

export interface SystemCurrency {
  code: string;
  symbol: string;
  name: string;
  locale: string;
}

let currentCurrency: SystemCurrency = {
  code: 'INR',
  symbol: 'INR',
  name: 'Indian Rupees',
  locale: 'en-IN'
};

const listeners = new Set<() => void>();
let initPromise: Promise<SystemCurrency> | null = null;

/**
 * Loads the authoritative common system currency from STBL_SYS_PARAM via /api/system-currency.
 */
export async function initSystemCurrency(forceRefresh: boolean = false): Promise<SystemCurrency> {
  if (!initPromise || forceRefresh) {
    initPromise = fetch('/api/system-currency', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((payload) => {
        if (payload?.success && payload?.data?.code) {
          currentCurrency = payload.data;
          listeners.forEach((fn) => fn());
        }
        return currentCurrency;
      })
      .catch(() => currentCurrency);
  }
  return initPromise;
}

export function getCurrencyCode(): string {
  return currentCurrency.code;
}

export function getCurrencySymbol(): string {
  return currentCurrency.symbol;
}

export function getCurrencyLocale(): string {
  return currentCurrency.locale;
}

export function formatCurrency(amount: number | string | null | undefined, decimals: number = 2): string {
  const num = Number(amount || 0);
  const formatted = num.toLocaleString(currentCurrency.locale || 'en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  });
  return `${currentCurrency.code} ${formatted}`;
}

export function useSystemCurrency(): SystemCurrency {
  const [curr, setCurr] = useState<SystemCurrency>(currentCurrency);

  useEffect(() => {
    let mounted = true;
    const onChange = () => {
      if (mounted) setCurr({ ...currentCurrency });
    };
    listeners.add(onChange);
    initSystemCurrency().then((loaded) => {
      if (mounted) setCurr({ ...loaded });
    });
    return () => {
      mounted = false;
      listeners.delete(onChange);
    };
  }, []);

  return curr;
}

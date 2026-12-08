import oracledb from 'oracledb';
import { getConnection, releaseConnection } from './database';

export interface SystemCurrencyConfig {
  code: string;
  symbol: string;
  name: string;
  locale: string;
}

const CURRENCY_META: Record<string, { symbol: string; name: string; locale: string }> = {
  INR: { symbol: '₹', name: 'Indian Rupees', locale: 'en-IN' },
  OMR: { symbol: 'OMR', name: 'Omani Rial', locale: 'en-US' },
  USD: { symbol: '$', name: 'US Dollar', locale: 'en-US' },
  AED: { symbol: 'AED', name: 'UAE Dirham', locale: 'en-US' },
  EUR: { symbol: '€', name: 'Euro', locale: 'en-IE' },
  GBP: { symbol: '£', name: 'British Pound', locale: 'en-GB' },
  SAR: { symbol: 'SAR', name: 'Saudi Riyal', locale: 'en-US' }
};

let cachedCurrency: SystemCurrencyConfig | null = null;
let cacheTimestamp = 0;
const CACHE_TTL_MS = 60_000;

/**
 * Resolves the common system currency from STBL_SYS_PARAM (SYS_PARAM_CODE = 'INR').
 * Cached for 60s to avoid repeated DB roundtrips while still reflecting live DB updates.
 */
export async function getSystemCurrency(forceRefresh: boolean = false): Promise<SystemCurrencyConfig> {
  const now = Date.now();
  if (!forceRefresh && cachedCurrency && now - cacheTimestamp < CACHE_TTL_MS) {
    return cachedCurrency;
  }

  let connection: oracledb.Connection | null = null;
  try {
    connection = await getConnection();
    const res = await connection.execute<{
      SYS_PARAM_CODE: string;
      SYS_SUB_PARAM: string;
      SYS_PARAM_DESC: string;
      CODE_SUB_CODE_DESC: string;
    }>(
      `SELECT SYS_PARAM_CODE, SYS_SUB_PARAM, SYS_PARAM_DESC, CODE_SUB_CODE_DESC
       FROM STBL_SYS_PARAM
       WHERE UPPER(SYS_PARAM_CODE) = 'INR'
          OR (UPPER(SYS_PARAM_CODE) = 'CURR_CODE' AND UPPER(SYS_SUB_PARAM) = 'INR')
          OR UPPER(SYS_PARAM_CODE) = 'CURR_CODE'
       ORDER BY CASE
         WHEN UPPER(SYS_PARAM_CODE) = 'INR' THEN 1
         WHEN UPPER(SYS_PARAM_CODE) = 'CURR_CODE' AND UPPER(SYS_SUB_PARAM) = 'INR' THEN 2
         ELSE 3
       END
       FETCH FIRST 1 ROWS ONLY`,
      {},
      { outFormat: oracledb.OUT_FORMAT_OBJECT }
    );

    const row = res.rows?.[0];
    const rawCode = String(row?.SYS_PARAM_DESC || row?.SYS_PARAM_CODE || 'INR')
      .trim()
      .toUpperCase();
    const code = rawCode || 'INR';
    const meta = CURRENCY_META[code] || {
      symbol: code,
      name: row?.CODE_SUB_CODE_DESC || code,
      locale: 'en-US'
    };

    cachedCurrency = {
      code,
      symbol: meta.symbol,
      name: row?.CODE_SUB_CODE_DESC?.trim() || meta.name,
      locale: meta.locale
    };
    cacheTimestamp = now;
    return cachedCurrency;
  } catch (err) {
    console.warn('[Currency] Fallback to INR due to DB lookup warning:', (err as any)?.message);
    return {
      code: 'INR',
      symbol: '₹',
      name: 'Indian Rupees',
      locale: 'en-IN'
    };
  } finally {
    if (connection) await releaseConnection(connection);
  }
}

export function getCachedCurrencyCode(): string {
  return cachedCurrency?.code || 'INR';
}

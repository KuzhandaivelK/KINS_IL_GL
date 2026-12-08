import oracledb from 'oracledb';
import { getConnection, releaseConnection } from './database';

export interface SystemCurrencyConfig {
  code: string;
  symbol: string;
  name: string;
  locale: string;
}

const CURRENCY_META: Record<string, { symbol: string; name: string; locale: string }> = {
  INR: { symbol: 'INR', name: 'Indian Rupees', locale: 'en-IN' },
  OMR: { symbol: 'OMR', name: 'Omani Rial', locale: 'en-US' },
  USD: { symbol: 'USD', name: 'US Dollar', locale: 'en-US' },
  AED: { symbol: 'AED', name: 'UAE Dirham', locale: 'en-US' },
  EUR: { symbol: 'EUR', name: 'Euro', locale: 'en-IE' },
  GBP: { symbol: 'GBP', name: 'British Pound', locale: 'en-GB' },
  SAR: { symbol: 'SAR', name: 'Saudi Riyal', locale: 'en-US' }
};

let cachedCurrency: SystemCurrencyConfig | null = null;
let cacheTimestamp = 0;
const CACHE_TTL_MS = 5_000;

/**
 * Resolves the common system currency from STBL_SYS_PARAM
 * (matches SYS_SUB_PARAM = 'BASE_CURRENCY', or SYS_PARAM_CODE = 'CURR_CODE' / 'INR').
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
       WHERE UPPER(SYS_SUB_PARAM) = 'BASE_CURRENCY'
          OR UPPER(SYS_PARAM_CODE) = 'CURR_CODE'
          OR UPPER(SYS_PARAM_CODE) = 'INR'
       ORDER BY CASE
         WHEN UPPER(SYS_SUB_PARAM) = 'BASE_CURRENCY' THEN 1
         WHEN UPPER(SYS_PARAM_CODE) = 'CURR_CODE' THEN 2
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
      symbol: 'INR',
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

import oracledb from 'oracledb';
import { getConnection, releaseConnection } from '../config/database';

export type BonusType = 'REVERSIONARY' | 'TERMINAL';
export type BonusCalcBasis = 'SUM_ASSURED' | 'VESTED_BONUS';

export interface BonusRateRecord {
  BONUS_RATE_ID: number;
  PROD_CODE: string;
  PROD_NAME?: string;
  PROD_TYPE?: string;
  BONUS_TYPE: BonusType;
  POLICY_YEAR: number;
  BONUS_PCT: number;
  CALC_BASIS: BonusCalcBasis;
  EFFECTIVE_FROM: string | null;
  EFFECTIVE_TO: string | null;
  REMARKS: string | null;
  IS_ACTIVE: 'Y' | 'N';
  CREATED_BY: string | null;
  CREATED_ON: string | null;
}

export interface BonusYearProjection {
  policyYear: number;
  reversionaryPct: number;
  yearlyReversionaryBonus: number;
  accumulatedReversionaryBonus: number;
  terminalPct: number;
  terminalBonus: number;
  totalMaturityBenefit: number;
}

export const bonusRepository = {
  async listRates(filters?: { prodCode?: string; bonusType?: string }): Promise<BonusRateRecord[]> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      let sql = `
        SELECT
          b.BONUS_RATE_ID,
          b.PROD_CODE,
          NVL(p.PROD_NAME, b.PROD_CODE) AS PROD_NAME,
          p.PROD_TYPE,
          b.BONUS_TYPE,
          b.POLICY_YEAR,
          b.BONUS_PCT,
          b.CALC_BASIS,
          TO_CHAR(b.EFFECTIVE_FROM, 'YYYY-MM-DD') AS EFFECTIVE_FROM,
          TO_CHAR(b.EFFECTIVE_TO, 'YYYY-MM-DD') AS EFFECTIVE_TO,
          b.REMARKS,
          b.IS_ACTIVE,
          b.CREATED_BY,
          TO_CHAR(b.CREATED_ON, 'YYYY-MM-DD') AS CREATED_ON
        FROM MTBL_BONUS_RATE b
        LEFT JOIN MTBL_PRODUCT p ON UPPER(p.PROD_CODE) = UPPER(b.PROD_CODE)
        WHERE 1=1
      `;
      const binds: Record<string, any> = {};
      if (filters?.prodCode && filters.prodCode !== 'ALL') {
        sql += ` AND UPPER(b.PROD_CODE) = UPPER(:prodCode)`;
        binds.prodCode = filters.prodCode.trim();
      }
      if (filters?.bonusType && filters.bonusType !== 'ALL') {
        sql += ` AND UPPER(b.BONUS_TYPE) = UPPER(:bonusType)`;
        binds.bonusType = filters.bonusType.trim();
      }
      sql += ` ORDER BY b.PROD_CODE ASC, b.BONUS_TYPE ASC, b.POLICY_YEAR ASC`;

      const res = await connection.execute<BonusRateRecord>(sql, binds, {
        outFormat: oracledb.OUT_FORMAT_OBJECT
      });
      return res.rows || [];
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  /**
   * Upsert a single year OR a year range (yearFrom..yearTo) for a product & bonus type.
   */
  async saveRates(
    payload: {
      prodCode: string;
      bonusType: BonusType;
      policyYear?: number;
      yearFrom?: number;
      yearTo?: number;
      bonusPct: number;
      calcBasis?: BonusCalcBasis;
      effectiveFrom?: string | null;
      effectiveTo?: string | null;
      remarks?: string | null;
      isActive?: 'Y' | 'N';
    },
    appUser: string = 'ADMIN'
  ): Promise<{ affectedYears: number; rates: BonusRateRecord[] }> {
    let connection: oracledb.Connection | null = null;
    try {
      const prodCode = String(payload.prodCode || '').trim().toUpperCase();
      const bonusType = String(payload.bonusType || 'REVERSIONARY').trim().toUpperCase() as BonusType;
      const bonusPct = Number(payload.bonusPct);
      if (!prodCode) throw new Error('Product Code is required.');
      if (!['REVERSIONARY', 'TERMINAL'].includes(bonusType)) {
        throw new Error('Bonus Type must be REVERSIONARY or TERMINAL.');
      }
      if (Number.isNaN(bonusPct) || bonusPct < 0 || bonusPct > 200) {
        throw new Error('Bonus Percentage must be between 0 and 200.');
      }

      const startYr = payload.yearFrom !== undefined ? Number(payload.yearFrom) : Number(payload.policyYear ?? 1);
      const endYr = payload.yearTo !== undefined ? Number(payload.yearTo) : startYr;
      if (startYr < 0 || endYr < startYr || endYr - startYr > 60) {
        throw new Error('Invalid Policy Year / Year Range (max 60 years per batch).');
      }

      const calcBasis: BonusCalcBasis = payload.calcBasis === 'VESTED_BONUS' ? 'VESTED_BONUS' : 'SUM_ASSURED';
      const effFrom = payload.effectiveFrom ? String(payload.effectiveFrom).slice(0, 10) : null;
      const effTo = payload.effectiveTo ? String(payload.effectiveTo).slice(0, 10) : null;
      const isActive = payload.isActive === 'N' ? 'N' : 'Y';

      connection = await getConnection();
      let affected = 0;

      for (let yr = startYr; yr <= endYr; yr++) {
        await connection.execute(
          `MERGE INTO MTBL_BONUS_RATE t
           USING (SELECT :prodCode AS PROD_CODE, :bonusType AS BONUS_TYPE, :yr AS POLICY_YEAR FROM DUAL) s
           ON (UPPER(t.PROD_CODE) = s.PROD_CODE AND UPPER(t.BONUS_TYPE) = s.BONUS_TYPE AND t.POLICY_YEAR = s.POLICY_YEAR)
           WHEN MATCHED THEN
             UPDATE SET
               t.BONUS_PCT      = :bonusPct,
               t.CALC_BASIS     = :calcBasis,
               t.EFFECTIVE_FROM = CASE WHEN :effFrom IS NOT NULL THEN TO_DATE(:effFrom, 'YYYY-MM-DD') ELSE t.EFFECTIVE_FROM END,
               t.EFFECTIVE_TO   = CASE WHEN :effTo IS NOT NULL THEN TO_DATE(:effTo, 'YYYY-MM-DD') ELSE NULL END,
               t.REMARKS        = :remarks,
               t.IS_ACTIVE      = :isActive,
               t.MODIFIED_BY    = :appUser,
               t.MODIFIED_ON    = SYSDATE
           WHEN NOT MATCHED THEN
             INSERT (
               BONUS_RATE_ID, PROD_CODE, BONUS_TYPE, POLICY_YEAR, BONUS_PCT, CALC_BASIS,
               EFFECTIVE_FROM, EFFECTIVE_TO, REMARKS, IS_ACTIVE, CREATED_BY, CREATED_ON
             ) VALUES (
               SEQ_BONUS_RATE_ID.NEXTVAL, :prodCode, :bonusType, :yr, :bonusPct, :calcBasis,
               NVL(CASE WHEN :effFrom IS NOT NULL THEN TO_DATE(:effFrom, 'YYYY-MM-DD') ELSE NULL END, TRUNC(SYSDATE)),
               CASE WHEN :effTo IS NOT NULL THEN TO_DATE(:effTo, 'YYYY-MM-DD') ELSE NULL END,
               :remarks, :isActive, :appUser, SYSDATE
             )`,
          {
            prodCode,
            bonusType,
            yr,
            bonusPct,
            calcBasis,
            effFrom,
            effTo,
            remarks: payload.remarks?.trim() || null,
            isActive,
            appUser: appUser.slice(0, 40)
          },
          { autoCommit: false }
        );
        affected++;
      }

      await connection.commit();
      const rates = await this.listRates({ prodCode, bonusType });
      return { affectedYears: affected, rates };
    } catch (err) {
      if (connection) {
        try { await connection.rollback(); } catch { /* ignore */ }
      }
      throw err;
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  async deleteRate(bonusRateId: number): Promise<void> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const res = await connection.execute(
        `DELETE FROM MTBL_BONUS_RATE WHERE BONUS_RATE_ID = :id`,
        { id: bonusRateId },
        { autoCommit: true }
      );
      if (!res.rowsAffected) {
        throw new Error(`Bonus rate #${bonusRateId} not found.`);
      }
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  /**
   * Computes year-by-year Reversionary & Terminal Bonus schedule for an Endowment product
   * directly from MTBL_BONUS_RATE.
   */
  async simulateEndowmentBonus(
    prodCode: string,
    sumAssured: number,
    term: number,
    existingConn?: oracledb.Connection
  ): Promise<{
    prodCode: string;
    sumAssured: number;
    term: number;
    hasBonusConfig: boolean;
    totalReversionaryBonus: number;
    terminalBonus: number;
    totalMaturityValue: number;
    rows: BonusYearProjection[];
  }> {
    let connection: oracledb.Connection | null = existingConn || null;
    const ownsConn = !existingConn;
    try {
      if (!connection) connection = await getConnection();
      const code = String(prodCode || '').trim().toUpperCase();
      const sa = Math.max(0, Number(sumAssured || 0));
      const termYrs = Math.max(1, Math.min(60, Number(term || 10)));

      const res = await connection.execute<{
        BONUS_TYPE: BonusType;
        POLICY_YEAR: number;
        BONUS_PCT: number;
        CALC_BASIS: BonusCalcBasis;
      }>(
        `SELECT BONUS_TYPE, POLICY_YEAR, BONUS_PCT, CALC_BASIS
           FROM MTBL_BONUS_RATE
          WHERE UPPER(PROD_CODE) = :code
            AND IS_ACTIVE = 'Y'
          ORDER BY BONUS_TYPE ASC, POLICY_YEAR ASC`,
        { code },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );

      const all = res.rows || [];
      const revRules = all.filter((r) => r.BONUS_TYPE === 'REVERSIONARY');
      const termRules = all.filter((r) => r.BONUS_TYPE === 'TERMINAL');
      const hasBonusConfig = all.length > 0;

      const resolveRule = (rules: typeof all, yr: number) => {
        let matched: (typeof all)[0] | null = null;
        for (const r of rules) {
          if (Number(r.POLICY_YEAR) <= yr) matched = r;
          else break;
        }
        return matched;
      };

      const rows: BonusYearProjection[] = [];
      let cumRev = 0;

      for (let y = 1; y <= termYrs; y++) {
        const revRule = resolveRule(revRules, y);
        const revPct = revRule ? Number(revRule.BONUS_PCT) : 0;
        const yearlyRev = Math.round(sa * (revPct / 100) * 100) / 100;
        cumRev = Math.round((cumRev + yearlyRev) * 100) / 100;

        let termPct = 0;
        let termBonus = 0;
        if (y === termYrs) {
          const tRule = resolveRule(termRules, y);
          termPct = tRule ? Number(tRule.BONUS_PCT) : 0;
          const basis = tRule?.CALC_BASIS || 'SUM_ASSURED';
          termBonus =
            basis === 'VESTED_BONUS'
              ? Math.round(cumRev * (termPct / 100) * 100) / 100
              : Math.round(sa * (termPct / 100) * 100) / 100;
        }

        const totalMaturity = y === termYrs ? Math.round((sa + cumRev + termBonus) * 100) / 100 : 0;

        rows.push({
          policyYear: y,
          reversionaryPct: revPct,
          yearlyReversionaryBonus: yearlyRev,
          accumulatedReversionaryBonus: cumRev,
          terminalPct: termPct,
          terminalBonus: termBonus,
          totalMaturityBenefit: totalMaturity
        });
      }

      const last = rows[rows.length - 1];
      return {
        prodCode: code,
        sumAssured: sa,
        term: termYrs,
        hasBonusConfig,
        totalReversionaryBonus: last ? last.accumulatedReversionaryBonus : 0,
        terminalBonus: last ? last.terminalBonus : 0,
        totalMaturityValue: last ? last.totalMaturityBenefit : sa,
        rows
      };
    } finally {
      if (ownsConn && connection) await releaseConnection(connection);
    }
  },

  /**
   * Authoritative PL/SQL bonus calculation via PKG_BONUS_ENGINE.SP_CALC_ENDOWMENT_BONUS
   * (used by Maturity Eligibility & Maturity Settlement).
   */
  async calculatePolicyBonuses(
    connection: oracledb.Connection,
    prodCode: string,
    sumAssured: number,
    term: number
  ): Promise<{ hasConfig: boolean; totalReversionaryBonus: number; terminalBonus: number }> {
    const res = await connection.execute<{
      outRev: number;
      outTerm: number;
      outHas: string;
    }>(
      `BEGIN
         PKG_BONUS_ENGINE.SP_CALC_ENDOWMENT_BONUS(
           p_prod_code           => :prodCode,
           p_sum_assured         => :sa,
           p_term                => :term,
           p_out_total_rev_bonus => :outRev,
           p_out_terminal_bonus  => :outTerm,
           p_out_has_config      => :outHas
         );
       END;`,
      {
        prodCode: String(prodCode || '').trim().toUpperCase(),
        sa: Number(sumAssured || 0),
        term: Math.max(1, Number(term || 1)),
        outRev: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        outTerm: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        outHas: { dir: oracledb.BIND_OUT, type: oracledb.STRING, maxSize: 4 }
      }
    );

    const out = (res.outBinds || {}) as { outRev?: number; outTerm?: number; outHas?: string };
    return {
      hasConfig: out.outHas === 'Y',
      totalReversionaryBonus: Number(out.outRev || 0),
      terminalBonus: Number(out.outTerm || 0)
    };
  },

  /**
   * Pro-rata Bonus Calculation (MONTHLY or DAILY basis from MTBL_PRODUCT.PROD_BONUS_CALC_MTHD)
   * for SURRENDER, CLAIM, and MATURITY events via PKG_BONUS_ENGINE.SP_CALC_PRO_RATA_BONUS.
   */
  async calculateProRataBonus(
    connection: oracledb.Connection,
    params: {
      prodCode: string;
      sumAssured: number;
      inceptionDate?: string | Date | null;
      eventDate?: string | Date | null;
      policyTerm: number;
      eventType: 'SURRENDER' | 'CLAIM' | 'MATURITY';
    }
  ): Promise<{
    hasConfig: boolean;
    calcMethod: 'MONTHLY' | 'DAILY';
    elapsedUnits: number;
    reversionaryBonus: number;
    terminalBonus: number;
    totalBonus: number;
  }> {
    const toDateObj = (v?: string | Date | null): Date => {
      if (v instanceof Date && !Number.isNaN(v.getTime())) return v;
      if (typeof v === 'string' && v.trim()) {
        const d = new Date(v.slice(0, 10));
        if (!Number.isNaN(d.getTime())) return d;
      }
      return new Date();
    };

    const res = await connection.execute<{
      outMethod: string;
      outUnits: number;
      outRev: number;
      outTerm: number;
      outTotal: number;
      outHas: string;
    }>(
      `BEGIN
         PKG_BONUS_ENGINE.SP_CALC_PRO_RATA_BONUS(
           p_prod_code         => :prodCode,
           p_sum_assured       => :sa,
           p_inception_date    => :incDt,
           p_event_date        => :evtDt,
           p_policy_term       => :term,
           p_event_type        => :evtType,
           p_out_calc_method   => :outMethod,
           p_out_elapsed_units => :outUnits,
           p_out_rev_bonus     => :outRev,
           p_out_term_bonus    => :outTerm,
           p_out_total_bonus   => :outTotal,
           p_out_has_config    => :outHas
         );
       END;`,
      {
        prodCode: String(params.prodCode || '').trim().toUpperCase(),
        sa: Number(params.sumAssured || 0),
        incDt: toDateObj(params.inceptionDate),
        evtDt: toDateObj(params.eventDate),
        term: Math.max(1, Number(params.policyTerm || 1)),
        evtType: params.eventType,
        outMethod: { dir: oracledb.BIND_OUT, type: oracledb.STRING, maxSize: 20 },
        outUnits: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        outRev: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        outTerm: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        outTotal: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        outHas: { dir: oracledb.BIND_OUT, type: oracledb.STRING, maxSize: 4 }
      }
    );

    const out = (res.outBinds || {}) as any;
    return {
      hasConfig: out.outHas === 'Y',
      calcMethod: out.outMethod === 'DAILY' ? 'DAILY' : 'MONTHLY',
      elapsedUnits: Number(out.outUnits || 0),
      reversionaryBonus: Number(out.outRev || 0),
      terminalBonus: Number(out.outTerm || 0),
      totalBonus: Number(out.outTotal || 0)
    };
  }
};

import oracledb from 'oracledb';
import { getConnection, releaseConnection } from '../config/database';
import { getSystemCurrency } from '../config/currency';
import {
  RiTreatyMasterRecord,
  RiTreatyLayerRecord,
  RiPolicyAllocationRecord,
  RiPolicyAllocLayerRecord,
  RiJournalEntryRecord,
  RiAllocationDetail,
  RiPremiumAllocationRecord,
  RiPremiumAllocLayerRecord,
  RiPremiumAllocationDetail,
  RiPolicyQueryResult
} from '../types/reinsurance';

export const reinsuranceRepository = {
  /**
   * List all Treaties with their Retention / Quota Share / Surplus layers
   */
  async listTreaties(): Promise<RiTreatyMasterRecord[]> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const trtRes = await connection.execute<RiTreatyMasterRecord>(
        `SELECT
           TREATY_ID, TREATY_CODE, TREATY_NAME, LOB_TYPE, TREATY_YEAR,
           TO_CHAR(EFFECTIVE_FROM, 'YYYY-MM-DD') AS EFFECTIVE_FROM,
           TO_CHAR(EFFECTIVE_TO, 'YYYY-MM-DD') AS EFFECTIVE_TO,
           CURRENCY_CODE, TREATY_STATUS, REMARKS, IS_ACTIVE, CREATED_BY,
           TO_CHAR(CREATED_ON, 'YYYY-MM-DD HH24:MI:SS') AS CREATED_ON
         FROM T_RI_TREATY_MASTER
         WHERE IS_ACTIVE = 'Y'
         ORDER BY TREATY_ID DESC`,
        {},
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );

      const lyrRes = await connection.execute<RiTreatyLayerRecord>(
        `SELECT
           LAYER_ID, TREATY_ID, LAYER_ORDER, LAYER_TYPE, LAYER_NAME, REINSURER_NAME,
           CESSION_PCT, LIMIT_AMOUNT, RI_COMMISSION_PCT, IS_ACTIVE
         FROM T_RI_TREATY_LAYER
         WHERE IS_ACTIVE = 'Y'
         ORDER BY TREATY_ID, LAYER_ORDER ASC`,
        {},
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );

      const layersByTreaty = new Map<number, RiTreatyLayerRecord[]>();
      for (const l of lyrRes.rows || []) {
        const tid = Number(l.TREATY_ID);
        if (!layersByTreaty.has(tid)) layersByTreaty.set(tid, []);
        layersByTreaty.get(tid)!.push(l);
      }

      return (trtRes.rows || []).map((t) => ({
        ...t,
        layers: layersByTreaty.get(t.TREATY_ID) || []
      }));
    } finally {
      await releaseConnection(connection);
    }
  },

  /**
   * Create or Update a Treaty with its ordered layers (Retention, Quota Share / CQS, Surplus 1 & 2)
   */
  async saveTreaty(
    payload: {
      treatyId?: number;
      treatyCode: string;
      treatyName: string;
      lobType: 'IL' | 'GL' | 'ALL';
      treatyYear: number;
      effectiveFrom: string;
      effectiveTo: string;
      currencyCode?: string;
      treatyStatus?: 'DRAFT' | 'ACTIVE' | 'EXPIRED';
      remarks?: string;
      layers: Array<{
        layerOrder: number;
        layerType: string;
        layerName: string;
        reinsurerName: string;
        cessionPct: number;
        limitAmount: number;
        riCommissionPct: number;
      }>;
    },
    user: string
  ): Promise<RiTreatyMasterRecord> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      let treatyId = payload.treatyId;

      if (treatyId) {
        await connection.execute(
          `UPDATE T_RI_TREATY_MASTER
           SET TREATY_NAME = :treatyName,
               LOB_TYPE = :lobType,
               TREATY_YEAR = :treatyYear,
               EFFECTIVE_FROM = TO_DATE(:effectiveFrom, 'YYYY-MM-DD'),
               EFFECTIVE_TO = TO_DATE(:effectiveTo, 'YYYY-MM-DD'),
               CURRENCY_CODE = :currencyCode,
               TREATY_STATUS = :treatyStatus,
               REMARKS = :remarks,
               MODIFIED_BY = :appUser,
               MODIFIED_ON = SYSDATE
           WHERE TREATY_ID = :treatyId`,
          {
            treatyId,
            treatyName: payload.treatyName,
            lobType: payload.lobType,
            treatyYear: Number(payload.treatyYear),
            effectiveFrom: payload.effectiveFrom,
            effectiveTo: payload.effectiveTo,
            currencyCode: payload.currencyCode || (await getSystemCurrency()).code,
            treatyStatus: payload.treatyStatus || 'ACTIVE',
            remarks: payload.remarks || null,
            appUser: user
          },
          { autoCommit: false }
        );

        await connection.execute(
          `DELETE FROM T_RI_TREATY_LAYER WHERE TREATY_ID = :treatyId`,
          { treatyId },
          { autoCommit: false }
        );
      } else {
        const res = await connection.execute<{ outId: number[] }>(
          `INSERT INTO T_RI_TREATY_MASTER (
             TREATY_ID, TREATY_CODE, TREATY_NAME, LOB_TYPE, TREATY_YEAR,
             EFFECTIVE_FROM, EFFECTIVE_TO, CURRENCY_CODE, TREATY_STATUS, REMARKS,
             IS_ACTIVE, CREATED_BY, CREATED_ON
           ) VALUES (
             SEQ_RI_TREATY_ID.NEXTVAL, :treatyCode, :treatyName, :lobType, :treatyYear,
             TO_DATE(:effectiveFrom, 'YYYY-MM-DD'), TO_DATE(:effectiveTo, 'YYYY-MM-DD'),
             :currencyCode, :treatyStatus, :remarks, 'Y', :appUser, SYSDATE
           ) RETURNING TREATY_ID INTO :outId`,
          {
            treatyCode: payload.treatyCode.trim().toUpperCase(),
            treatyName: payload.treatyName,
            lobType: payload.lobType,
            treatyYear: Number(payload.treatyYear),
            effectiveFrom: payload.effectiveFrom,
            effectiveTo: payload.effectiveTo,
            currencyCode: payload.currencyCode || (await getSystemCurrency()).code,
            treatyStatus: payload.treatyStatus || 'ACTIVE',
            remarks: payload.remarks || null,
            appUser: user,
            outId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER }
          },
          { autoCommit: false }
        );
        treatyId = (res.outBinds as any)?.outId?.[0];
      }

      for (const l of payload.layers || []) {
        await connection.execute(
          `INSERT INTO T_RI_TREATY_LAYER (
             LAYER_ID, TREATY_ID, LAYER_ORDER, LAYER_TYPE, LAYER_NAME, REINSURER_NAME,
             CESSION_PCT, LIMIT_AMOUNT, RI_COMMISSION_PCT, IS_ACTIVE, CREATED_BY, CREATED_ON
           ) VALUES (
             SEQ_RI_LAYER_ID.NEXTVAL, :treatyId, :layerOrder, :layerType, :layerName, :reinsurerName,
             :cessionPct, :limitAmount, :riCommPct, 'Y', :appUser, SYSDATE
           )`,
          {
            treatyId,
            layerOrder: Number(l.layerOrder),
            layerType: l.layerType,
            layerName: l.layerName,
            reinsurerName: l.reinsurerName,
            cessionPct: Number(l.cessionPct || 0),
            limitAmount: Number(l.limitAmount || 0),
            riCommPct: Number(l.riCommissionPct || 0),
            appUser: user
          },
          { autoCommit: false }
        );
      }

      await connection.commit();
      const all = await this.listTreaties();
      return all.find((t) => t.TREATY_ID === treatyId)!;
    } catch (err) {
      if (connection) await connection.rollback();
      throw err;
    } finally {
      await releaseConnection(connection);
    }
  },

  /**
   * List all Policy RI Allocations (Individual Life & Group Life)
   */
  async listAllocations(filters?: { status?: string; lobType?: string; search?: string }): Promise<RiPolicyAllocationRecord[]> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      let sql = `
        SELECT
          ALLOC_ID, ALLOC_NO, POL_NO, LOB_TYPE, TREATY_ID, TREATY_CODE,
          INSURED_NAME, PROD_CODE, POLICY_SUM_ASSURED, POLICY_PREMIUM,
          RETAINED_SA, CEDED_SA, RETAINED_PREMIUM, GROSS_CEDED_PREMIUM,
          TOTAL_RI_COMMISSION, NET_CEDED_PREMIUM, ALLOC_STATUS,
          GL_VOUCHER_NO, GL_POSTED_YN, APPROVED_BY,
          TO_CHAR(APPROVED_ON, 'YYYY-MM-DD HH24:MI:SS') AS APPROVED_ON,
          REMARKS, CREATED_BY,
          TO_CHAR(CREATED_ON, 'YYYY-MM-DD HH24:MI:SS') AS CREATED_ON
        FROM T_RI_POLICY_ALLOCATION
        WHERE IS_ACTIVE = 'Y'
      `;
      const binds: Record<string, any> = {};
      if (filters?.status && filters.status !== 'ALL') {
        sql += ` AND ALLOC_STATUS = :status`;
        binds.status = filters.status;
      }
      if (filters?.lobType && filters.lobType !== 'ALL') {
        sql += ` AND LOB_TYPE = :lobType`;
        binds.lobType = filters.lobType;
      }
      if (filters?.search && filters.search.trim()) {
        sql += ` AND (UPPER(ALLOC_NO) LIKE :search OR UPPER(POL_NO) LIKE :search OR UPPER(INSURED_NAME) LIKE :search OR UPPER(TREATY_CODE) LIKE :search)`;
        binds.search = `%${filters.search.trim().toUpperCase()}%`;
      }
      sql += ` ORDER BY ALLOC_ID DESC`;

      const res = await connection.execute<RiPolicyAllocationRecord>(sql, binds, {
        outFormat: oracledb.OUT_FORMAT_OBJECT
      });
      return res.rows || [];
    } finally {
      await releaseConnection(connection);
    }
  },

  /**
   * List eligible policies (both IL and GL) for RI Allocation dropdown
   */
  async listEligiblePolicies(): Promise<
    Array<{ polNo: string; lobType: 'IL' | 'GL'; insuredName: string; prodCode: string; sumAssured: number; annualPremium: number; status: string; hasApprovedRi: boolean }>
  > {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const [ilRes, glRes] = await Promise.all([
        connection.execute<any>(
          `SELECT
             p.POL_NO, 'IL' AS LOB_TYPE, NVL(a.PAS_NAME, 'Policyholder') AS INSURED_NAME,
             p.POL_PROD_CODE AS PROD_CODE, NVL(p.POL_SUM_ASSURED, 0) AS SUM_ASSURED,
             NVL(s.PPS_NET_ANNUAL_PREM, NVL(s.PPS_TOTAL_PAYABLE, 0)) AS ANNUAL_PREMIUM,
             p.POL_STATUS AS STATUS,
             (SELECT COUNT(1) FROM T_RI_POLICY_ALLOCATION ra WHERE ra.POL_NO = p.POL_NO AND ra.ALLOC_STATUS = 'APPROVED' AND ra.IS_ACTIVE = 'Y') AS APPROVED_RI_CNT
           FROM T_POLICY_INFO p
           LEFT JOIN T_POLICY_ASSURED a ON a.POL_NO = p.POL_NO
           LEFT JOIN T_POLICY_PREMIUM_SUMMARY s ON s.POL_NO = p.POL_NO
           ORDER BY p.POL_ID DESC`,
          {},
          { outFormat: oracledb.OUT_FORMAT_OBJECT }
        ),
        connection.execute<any>(
          `SELECT
             m.MASTER_POLICY_NO AS POL_NO, 'GL' AS LOB_TYPE, m.CORP_NAME AS INSURED_NAME,
             m.PROD_CODE, NVL(m.TOTAL_INFORCE_SA, 0) AS SUM_ASSURED,
             NVL(m.TOTAL_INFORCE_PREMIUM, 0) AS ANNUAL_PREMIUM,
             m.POL_STATUS AS STATUS,
             (SELECT COUNT(1) FROM T_RI_POLICY_ALLOCATION ra WHERE ra.POL_NO = m.MASTER_POLICY_NO AND ra.ALLOC_STATUS = 'APPROVED' AND ra.IS_ACTIVE = 'Y') AS APPROVED_RI_CNT
           FROM T_GL_POLICY_MASTER m
           WHERE m.IS_ACTIVE = 'Y'
           ORDER BY m.GL_POL_ID DESC`,
          {},
          { outFormat: oracledb.OUT_FORMAT_OBJECT }
        )
      ]);

      return [...(ilRes.rows || []), ...(glRes.rows || [])].map((r: any) => ({
        polNo: r.POL_NO,
        lobType: r.LOB_TYPE,
        insuredName: r.INSURED_NAME,
        prodCode: r.PROD_CODE,
        sumAssured: Number(r.SUM_ASSURED || 0),
        annualPremium: Number(r.ANNUAL_PREMIUM || 0),
        status: r.STATUS,
        hasApprovedRi: Number(r.APPROVED_RI_CNT || 0) > 0
      }));
    } finally {
      await releaseConnection(connection);
    }
  },

  /**
   * Run Policy RI Allocation via Oracle PL/SQL PKG_REINSURANCE.SP_ALLOCATE_POLICY_RI
   */
  async allocatePolicyRi(
    payload: {
      polNo: string;
      lobType: 'IL' | 'GL';
      treatyId: number;
      insuredName: string;
      prodCode?: string;
      policySumAssured: number;
      policyPremium: number;
    },
    user: string
  ): Promise<RiAllocationDetail> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const execRes = await connection.execute<any>(
        `BEGIN
           PKG_REINSURANCE.SP_ALLOCATE_POLICY_RI(
             p_pol_no             => :polNo,
             p_lob_type           => :lobType,
             p_treaty_id          => :treatyId,
             p_insured_name       => :insuredName,
             p_prod_code          => :prodCode,
             p_policy_sa          => :policySa,
             p_policy_prem        => :policyPrem,
             p_user               => :appUser,
             p_out_alloc_no       => :outAllocNo,
             p_out_retained_sa    => :outRetSa,
             p_out_ceded_sa       => :outCededSa,
             p_out_net_ceded_prem => :outNetCeded
           );
         END;`,
        {
          polNo: payload.polNo,
          lobType: payload.lobType,
          treatyId: Number(payload.treatyId),
          insuredName: payload.insuredName,
          prodCode: payload.prodCode || null,
          policySa: Number(payload.policySumAssured),
          policyPrem: Number(payload.policyPremium),
          appUser: user,
          outAllocNo: { dir: oracledb.BIND_OUT, type: oracledb.STRING, maxSize: 50 },
          outRetSa: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
          outCededSa: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
          outNetCeded: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER }
        },
        { autoCommit: true }
      );

      const allocNo = (execRes.outBinds as any).outAllocNo;
      return (await this.findAllocationByNo(allocNo))!;
    } finally {
      await releaseConnection(connection);
    }
  },

  /**
   * Fetch single Policy RI Allocation with Layer Breakdown & Posted GL Accounting Entries
   */
  async findAllocationByNo(allocNo: string): Promise<RiAllocationDetail | null> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const hdrRes = await connection.execute<RiPolicyAllocationRecord>(
        `SELECT
           ALLOC_ID, ALLOC_NO, POL_NO, LOB_TYPE, TREATY_ID, TREATY_CODE,
           INSURED_NAME, PROD_CODE, POLICY_SUM_ASSURED, POLICY_PREMIUM,
           RETAINED_SA, CEDED_SA, RETAINED_PREMIUM, GROSS_CEDED_PREMIUM,
           TOTAL_RI_COMMISSION, NET_CEDED_PREMIUM, ALLOC_STATUS,
           GL_VOUCHER_NO, GL_POSTED_YN, APPROVED_BY,
           TO_CHAR(APPROVED_ON, 'YYYY-MM-DD HH24:MI:SS') AS APPROVED_ON,
           REMARKS, CREATED_BY,
           TO_CHAR(CREATED_ON, 'YYYY-MM-DD HH24:MI:SS') AS CREATED_ON
         FROM T_RI_POLICY_ALLOCATION
         WHERE ALLOC_NO = :allocNo`,
        { allocNo },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      if (!hdrRes.rows || hdrRes.rows.length === 0) return null;

      const [lyrRes, glRes] = await Promise.all([
        connection.execute<RiPolicyAllocLayerRecord>(
          `SELECT
             ALLOC_LAYER_ID, ALLOC_NO, POL_NO, LAYER_ORDER, LAYER_TYPE, LAYER_NAME, REINSURER_NAME,
             ALLOCATED_SA, SHARE_PCT, ALLOCATED_PREMIUM, RI_COMMISSION_PCT, RI_COMMISSION_AMT, NET_PAYABLE_RI
           FROM T_RI_POLICY_ALLOC_LAYER
           WHERE ALLOC_NO = :allocNo
           ORDER BY LAYER_ORDER ASC`,
          { allocNo },
          { outFormat: oracledb.OUT_FORMAT_OBJECT }
        ),
        connection.execute<RiJournalEntryRecord>(
          `SELECT
             ENTRY_ID, JOURNAL_VOUCHER_NO, TO_CHAR(VOUCHER_DATE, 'YYYY-MM-DD') AS VOUCHER_DATE,
             TXN_SOURCE, SOURCE_REF_NO, GL_ACCOUNT_CODE, GL_ACCOUNT_NAME,
             DR_CR_FLAG, AMOUNT, NARRATION, CREATED_BY,
             TO_CHAR(CREATED_ON, 'YYYY-MM-DD HH24:MI:SS') AS CREATED_ON
           FROM T_GL_JOURNAL_ENTRY
           WHERE TXN_SOURCE = 'RI_ALLOCATION' AND SOURCE_REF_NO = :allocNo
           ORDER BY CASE WHEN DR_CR_FLAG = 'D' THEN 0 ELSE 1 END, ENTRY_ID ASC`,
          { allocNo },
          { outFormat: oracledb.OUT_FORMAT_OBJECT }
        )
      ]);

      return {
        allocation: hdrRes.rows[0],
        layers: lyrRes.rows || [],
        journalEntries: glRes.rows || []
      };
    } finally {
      await releaseConnection(connection);
    }
  },

  /**
   * Approve RI Allocation & Post Balanced GL Accounting Voucher via PKG_REINSURANCE.SP_APPROVE_RI_ALLOCATION
   */
  async approveAllocation(allocNo: string, remarks: string, user: string): Promise<{ detail: RiAllocationDetail; voucherNo: string }> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const res = await connection.execute<any>(
        `BEGIN
           PKG_REINSURANCE.SP_APPROVE_RI_ALLOCATION(
             p_alloc_no       => :allocNo,
             p_remarks        => :remarks,
             p_user           => :appUser,
             p_out_voucher_no => :outVoucherNo
           );
         END;`,
        {
          allocNo,
          remarks: remarks || 'Authorized by Reinsurance Officer',
          appUser: user,
          outVoucherNo: { dir: oracledb.BIND_OUT, type: oracledb.STRING, maxSize: 50 }
        },
        { autoCommit: true }
      );
      const voucherNo = (res.outBinds as any).outVoucherNo;
      const detail = (await this.findAllocationByNo(allocNo))!;
      return { detail, voucherNo };
    } finally {
      await releaseConnection(connection);
    }
  },

  /**
   * Reject RI Allocation
   */
  async rejectAllocation(allocNo: string, remarks: string, user: string): Promise<RiAllocationDetail> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      await connection.execute(
        `UPDATE T_RI_POLICY_ALLOCATION
         SET ALLOC_STATUS = 'REJECTED',
             APPROVED_BY = :appUser,
             APPROVED_ON = SYSDATE,
             REMARKS = :remarks
         WHERE ALLOC_NO = :allocNo`,
        { allocNo, remarks: remarks || 'Rejected by Reinsurance Officer', appUser: user },
        { autoCommit: true }
      );
      return (await this.findAllocationByNo(allocNo))!;
    } finally {
      await releaseConnection(connection);
    }
  },

  /**
   * Automatically allocate a collected premium receipt (FPR / RPR / REINSTATE)
   * across the policy's configured RI Treaty layers (idempotent per POL_NO + RECEIPT_NO).
   */
  async allocatePremiumRi(
    payload: {
      polNo: string;
      receiptNo: string;
      receiptType?: string;
      receiptDate?: string | null;
      collectedPremium: number;
    },
    user: string = 'SYSTEM'
  ): Promise<RiPremiumAllocationDetail | null> {
    const polNo = String(payload.polNo || '').trim();
    const receiptNo = String(payload.receiptNo || '').trim();
    const collectedPremium = Number(payload.collectedPremium || 0);
    if (!polNo || !receiptNo || collectedPremium <= 0) return null;

    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();

      // 1. Idempotency check: skip if already allocated for this policy & receipt
      const existing = await connection.execute<{ PREM_ALLOC_NO: string }>(
        `SELECT PREM_ALLOC_NO FROM T_RI_PREMIUM_ALLOCATION
         WHERE POL_NO = :polNo AND RECEIPT_NO = :receiptNo AND IS_ACTIVE = 'Y'`,
        { polNo, receiptNo },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      if (existing.rows && existing.rows.length > 0) {
        return await this.findPremiumAllocationByNo(existing.rows[0].PREM_ALLOC_NO);
      }

      // 2. Look up Policy's active Policy RI Allocation (prefer APPROVED, fallback to latest active)
      let polAllocRes = await connection.execute<{
        ALLOC_NO: string;
        TREATY_ID: number;
        TREATY_CODE: string;
      }>(
        `SELECT ALLOC_NO, TREATY_ID, TREATY_CODE FROM (
           SELECT ALLOC_NO, TREATY_ID, TREATY_CODE
           FROM T_RI_POLICY_ALLOCATION
           WHERE POL_NO = :polNo AND IS_ACTIVE = 'Y' AND ALLOC_STATUS <> 'REJECTED'
           ORDER BY CASE WHEN ALLOC_STATUS = 'APPROVED' THEN 0 ELSE 1 END, ALLOC_ID DESC
         ) WHERE ROWNUM = 1`,
        { polNo },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );

      // 2b. If no Policy RI Allocation exists yet, check if policy has RI_TREATY_ID / RI_TREATY_CODE configured and auto-allocate Policy RI first
      if (!polAllocRes.rows || polAllocRes.rows.length === 0) {
        const polInfoRes = await connection.execute<any>(
          `SELECT p.POL_NO, p.POL_PROD_CODE, p.POL_SUM_ASSURED,
                  NVL(p.RI_TREATY_ID, pr.RI_TREATY_ID) AS RI_TREATY_ID,
                  NVL(p.RI_TREATY_CODE, pr.RI_TREATY_CODE) AS RI_TREATY_CODE,
                  NVL(a.PAS_NAME, 'Policyholder') AS INSURED_NAME,
                  NVL(s.PPS_NET_ANNUAL_PREM, NVL(s.PPS_TOTAL_PAYABLE, 0)) AS ANNUAL_PREM
           FROM T_POLICY_INFO p
           LEFT JOIN T_PROPOSAL_INFO pr ON pr.PROP_NO = p.PROP_NO
           LEFT JOIN T_POLICY_ASSURED a ON a.POL_NO = p.POL_NO
           LEFT JOIN T_POLICY_PREMIUM_SUMMARY s ON s.POL_NO = p.POL_NO
           WHERE p.POL_NO = :polNo`,
          { polNo },
          { outFormat: oracledb.OUT_FORMAT_OBJECT }
        );
        const polRow = polInfoRes.rows?.[0];
        let treatyId = polRow?.RI_TREATY_ID ? Number(polRow.RI_TREATY_ID) : null;
        if (!treatyId && polRow?.RI_TREATY_CODE) {
          const tRes = await connection.execute<{ TREATY_ID: number }>(
            `SELECT TREATY_ID FROM T_RI_TREATY_MASTER WHERE UPPER(TREATY_CODE) = UPPER(:tc) AND IS_ACTIVE = 'Y'`,
            { tc: polRow.RI_TREATY_CODE },
            { outFormat: oracledb.OUT_FORMAT_OBJECT }
          );
          if (tRes.rows?.[0]?.TREATY_ID) treatyId = Number(tRes.rows[0].TREATY_ID);
        }
        if (!treatyId) {
          // Policy has no RI Treaty setup -> 100% retained, no RI premium allocation required
          return null;
        }
        await this.allocatePolicyRi(
          {
            polNo,
            lobType: 'IL',
            treatyId,
            insuredName: polRow.INSURED_NAME || 'Policyholder',
            prodCode: polRow.POL_PROD_CODE,
            policySumAssured: Number(polRow.POL_SUM_ASSURED || 0),
            policyPremium: Number(polRow.ANNUAL_PREM || collectedPremium)
          },
          user
        );
        polAllocRes = await connection.execute<{
          ALLOC_NO: string;
          TREATY_ID: number;
          TREATY_CODE: string;
        }>(
          `SELECT ALLOC_NO, TREATY_ID, TREATY_CODE FROM (
             SELECT ALLOC_NO, TREATY_ID, TREATY_CODE
             FROM T_RI_POLICY_ALLOCATION
             WHERE POL_NO = :polNo AND IS_ACTIVE = 'Y' AND ALLOC_STATUS <> 'REJECTED'
             ORDER BY ALLOC_ID DESC
           ) WHERE ROWNUM = 1`,
          { polNo },
          { outFormat: oracledb.OUT_FORMAT_OBJECT }
        );
      }

      if (!polAllocRes.rows || polAllocRes.rows.length === 0) return null;
      const polAlloc = polAllocRes.rows[0];

      // 3. Fetch layer shares from T_RI_POLICY_ALLOC_LAYER
      const layerRes = await connection.execute<RiPolicyAllocLayerRecord>(
        `SELECT LAYER_ORDER, LAYER_TYPE, LAYER_NAME, REINSURER_NAME, SHARE_PCT, RI_COMMISSION_PCT
         FROM T_RI_POLICY_ALLOC_LAYER
         WHERE ALLOC_NO = :allocNo
         ORDER BY LAYER_ORDER ASC`,
        { allocNo: polAlloc.ALLOC_NO },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      const policyLayers = layerRes.rows || [];
      if (policyLayers.length === 0) return null;

      // 4. Generate sequence & PREM_ALLOC_NO
      const seqRes = await connection.execute<{ NEXT_ID: number }>(
        `SELECT SEQ_RI_PREM_ALLOC_ID.NEXTVAL AS NEXT_ID FROM DUAL`,
        {},
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      const nextId = Number(seqRes.rows![0].NEXT_ID);
      const ym = new Date().toISOString().slice(0, 7).replace('-', '');
      const premAllocNo = `RIP-${ym}-${nextId}`;

      // 5. Compute layer-wise premium retention / cession
      let retainedPrem = 0;
      let grossCededPrem = 0;
      let totalRiComm = 0;
      let netCededPrem = 0;
      let runningPrem = 0;

      const computedLayers = policyLayers.map((lyr, idx) => {
        const sharePct = Number(lyr.SHARE_PCT || 0);
        const commPct = Number(lyr.RI_COMMISSION_PCT || 0);
        const isLast = idx === policyLayers.length - 1;
        const allocPrem = isLast
          ? Number((collectedPremium - runningPrem).toFixed(2))
          : Number(((collectedPremium * sharePct) / 100).toFixed(2));
        runningPrem = Number((runningPrem + allocPrem).toFixed(2));

        const isRetention = String(lyr.LAYER_TYPE || '').toUpperCase() === 'RETENTION';
        const commAmt = isRetention ? 0 : Number(((allocPrem * commPct) / 100).toFixed(2));
        const netPayable = isRetention ? 0 : Number((allocPrem - commAmt).toFixed(2));

        if (isRetention) {
          retainedPrem = Number((retainedPrem + allocPrem).toFixed(2));
        } else {
          grossCededPrem = Number((grossCededPrem + allocPrem).toFixed(2));
          totalRiComm = Number((totalRiComm + commAmt).toFixed(2));
          netCededPrem = Number((netCededPrem + netPayable).toFixed(2));
        }

        return {
          layerOrder: Number(lyr.LAYER_ORDER),
          layerType: lyr.LAYER_TYPE,
          layerName: lyr.LAYER_NAME,
          reinsurerName: lyr.REINSURER_NAME,
          sharePct,
          allocPrem,
          commPct: isRetention ? 0 : commPct,
          commAmt,
          netPayable
        };
      });

      const rcptDate = payload.receiptDate
        ? String(payload.receiptDate).slice(0, 10)
        : new Date().toISOString().slice(0, 10);

      // 6. Insert Header & Layers
      await connection.execute(
        `INSERT INTO T_RI_PREMIUM_ALLOCATION (
           PREM_ALLOC_ID, PREM_ALLOC_NO, POL_NO, RECEIPT_NO, RECEIPT_TYPE, RECEIPT_DATE,
           POLICY_ALLOC_NO, TREATY_ID, TREATY_CODE,
           COLLECTED_PREMIUM, RETAINED_PREMIUM, GROSS_CEDED_PREMIUM, TOTAL_RI_COMMISSION, NET_CEDED_PREMIUM,
           ALLOC_STATUS, IS_ACTIVE, CREATED_BY, CREATED_ON
         ) VALUES (
           :nextId, :premAllocNo, :polNo, :receiptNo, :receiptType, TO_DATE(:rcptDate, 'YYYY-MM-DD'),
           :polAllocNo, :treatyId, :treatyCode,
           :collectedPrem, :retainedPrem, :grossCededPrem, :totalRiComm, :netCededPrem,
           'ALLOCATED', 'Y', :appUser, SYSDATE
         )`,
        {
          nextId,
          premAllocNo,
          polNo,
          receiptNo,
          receiptType: payload.receiptType || 'RPR',
          rcptDate,
          polAllocNo: polAlloc.ALLOC_NO,
          treatyId: Number(polAlloc.TREATY_ID),
          treatyCode: polAlloc.TREATY_CODE,
          collectedPrem: collectedPremium,
          retainedPrem,
          grossCededPrem,
          totalRiComm,
          netCededPrem,
          appUser: user
        },
        { autoCommit: false }
      );

      for (const cl of computedLayers) {
        await connection.execute(
          `INSERT INTO T_RI_PREMIUM_ALLOC_LAYER (
             PREM_ALLOC_LAYER_ID, PREM_ALLOC_NO, POL_NO, RECEIPT_NO,
             LAYER_ORDER, LAYER_TYPE, LAYER_NAME, REINSURER_NAME,
             SHARE_PCT, ALLOCATED_PREMIUM, RI_COMMISSION_PCT, RI_COMMISSION_AMT, NET_PAYABLE_RI
           ) VALUES (
             SEQ_RI_PREM_ALLOC_LYR_ID.NEXTVAL, :premAllocNo, :polNo, :receiptNo,
             :layerOrder, :layerType, :layerName, :reinsurerName,
             :sharePct, :allocPrem, :commPct, :commAmt, :netPayable
           )`,
          {
            premAllocNo,
            polNo,
            receiptNo,
            layerOrder: cl.layerOrder,
            layerType: cl.layerType,
            layerName: cl.layerName,
            reinsurerName: cl.reinsurerName,
            sharePct: cl.sharePct,
            allocPrem: cl.allocPrem,
            commPct: cl.commPct,
            commAmt: cl.commAmt,
            netPayable: cl.netPayable
          },
          { autoCommit: false }
        );
      }

      await connection.commit();
      return await this.findPremiumAllocationByNo(premAllocNo);
    } catch (err) {
      if (connection) {
        try { await connection.rollback(); } catch (_) {}
      }
      throw err;
    } finally {
      await releaseConnection(connection);
    }
  },

  /**
   * Sync any unallocated active premium receipts (FPR via PROP_NO, RPR / REINSTATE via POL_NO)
   * into T_RI_PREMIUM_ALLOCATION for a given Policy Number.
   */
  async syncPremiumRiForPolicy(polNo: string, user: string = 'SYSTEM'): Promise<number> {
    const code = String(polNo || '').trim();
    if (!code) return 0;
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const polRes = await connection.execute<{ POL_NO: string; PROP_NO: string | null }>(
        `SELECT POL_NO, PROP_NO FROM T_POLICY_INFO WHERE POL_NO = :code`,
        { code },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      if (!polRes.rows || polRes.rows.length === 0) return 0;
      const propNo = polRes.rows[0].PROP_NO;

      const rcptRes = await connection.execute<{
        RECEIPT_NO: string;
        RECEIPT_TYPE: string;
        RECEIPT_DATE: string;
        PREMIUM_AMOUNT: number;
        TOTAL_PAID: number;
      }>(
        `SELECT r.RECEIPT_NO, r.RECEIPT_TYPE,
                TO_CHAR(r.RECEIPT_DATE, 'YYYY-MM-DD') AS RECEIPT_DATE,
                NVL(r.PREMIUM_AMOUNT, 0) AS PREMIUM_AMOUNT,
                NVL(r.TOTAL_PAID, 0) AS TOTAL_PAID
         FROM T_POLICY_PREMIUM_RECEIPT r
         WHERE r.IS_ACTIVE = 'Y'
           AND NVL(r.STATUS, 'ACTIVE') = 'ACTIVE'
           AND (r.POL_NO = :polNo OR (:propNo IS NOT NULL AND r.PROP_NO = :propNo AND r.RECEIPT_TYPE = 'FPR'))
           AND NOT EXISTS (
             SELECT 1 FROM T_RI_PREMIUM_ALLOCATION pa
             WHERE pa.POL_NO = :polNo AND pa.RECEIPT_NO = r.RECEIPT_NO AND pa.IS_ACTIVE = 'Y'
           )
         ORDER BY r.RECEIPT_ID ASC`,
        { polNo: code, propNo: propNo || null },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );

      let count = 0;
      for (const r of rcptRes.rows || []) {
        const amt = Number(r.PREMIUM_AMOUNT || r.TOTAL_PAID || 0);
        if (amt <= 0) continue;
        const created = await this.allocatePremiumRi(
          {
            polNo: code,
            receiptNo: r.RECEIPT_NO,
            receiptType: r.RECEIPT_TYPE,
            receiptDate: r.RECEIPT_DATE,
            collectedPremium: amt
          },
          user
        );
        if (created) count++;
      }
      return count;
    } finally {
      await releaseConnection(connection);
    }
  },

  async findPremiumAllocationByNo(premAllocNo: string): Promise<RiPremiumAllocationDetail | null> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const hdrRes = await connection.execute<RiPremiumAllocationRecord>(
        `SELECT
           PREM_ALLOC_ID, PREM_ALLOC_NO, POL_NO, RECEIPT_NO, RECEIPT_TYPE,
           TO_CHAR(RECEIPT_DATE, 'YYYY-MM-DD') AS RECEIPT_DATE,
           POLICY_ALLOC_NO, TREATY_ID, TREATY_CODE,
           COLLECTED_PREMIUM, RETAINED_PREMIUM, GROSS_CEDED_PREMIUM,
           TOTAL_RI_COMMISSION, NET_CEDED_PREMIUM, ALLOC_STATUS,
           IS_ACTIVE, CREATED_BY,
           TO_CHAR(CREATED_ON, 'YYYY-MM-DD HH24:MI:SS') AS CREATED_ON
         FROM T_RI_PREMIUM_ALLOCATION
         WHERE PREM_ALLOC_NO = :premAllocNo`,
        { premAllocNo },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      if (!hdrRes.rows || hdrRes.rows.length === 0) return null;

      const lyrRes = await connection.execute<RiPremiumAllocLayerRecord>(
        `SELECT
           PREM_ALLOC_LAYER_ID, PREM_ALLOC_NO, POL_NO, RECEIPT_NO,
           LAYER_ORDER, LAYER_TYPE, LAYER_NAME, REINSURER_NAME,
           SHARE_PCT, ALLOCATED_PREMIUM, RI_COMMISSION_PCT, RI_COMMISSION_AMT, NET_PAYABLE_RI
         FROM T_RI_PREMIUM_ALLOC_LAYER
         WHERE PREM_ALLOC_NO = :premAllocNo
         ORDER BY LAYER_ORDER ASC`,
        { premAllocNo },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );

      return {
        allocation: hdrRes.rows[0],
        layers: lyrRes.rows || []
      };
    } finally {
      await releaseConnection(connection);
    }
  },

  /**
   * List Premium Collection RI Allocations (optionally filtered by Policy Number or Search)
   */
  async listPremiumAllocations(filters?: { polNo?: string; search?: string }): Promise<RiPremiumAllocationRecord[]> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      let sql = `
        SELECT
          PREM_ALLOC_ID, PREM_ALLOC_NO, POL_NO, RECEIPT_NO, RECEIPT_TYPE,
          TO_CHAR(RECEIPT_DATE, 'YYYY-MM-DD') AS RECEIPT_DATE,
          POLICY_ALLOC_NO, TREATY_ID, TREATY_CODE,
          COLLECTED_PREMIUM, RETAINED_PREMIUM, GROSS_CEDED_PREMIUM,
          TOTAL_RI_COMMISSION, NET_CEDED_PREMIUM, ALLOC_STATUS,
          IS_ACTIVE, CREATED_BY,
          TO_CHAR(CREATED_ON, 'YYYY-MM-DD HH24:MI:SS') AS CREATED_ON
        FROM T_RI_PREMIUM_ALLOCATION
        WHERE IS_ACTIVE = 'Y'
      `;
      const binds: Record<string, any> = {};
      if (filters?.polNo && filters.polNo.trim()) {
        sql += ` AND UPPER(POL_NO) = UPPER(:polNo)`;
        binds.polNo = filters.polNo.trim();
      }
      if (filters?.search && filters.search.trim()) {
        sql += ` AND (UPPER(POL_NO) LIKE :search OR UPPER(RECEIPT_NO) LIKE :search OR UPPER(PREM_ALLOC_NO) LIKE :search OR UPPER(TREATY_CODE) LIKE :search)`;
        binds.search = `%${filters.search.trim().toUpperCase()}%`;
      }
      sql += ` ORDER BY PREM_ALLOC_ID DESC`;

      const res = await connection.execute<RiPremiumAllocationRecord>(sql, binds, {
        outFormat: oracledb.OUT_FORMAT_OBJECT
      });
      return res.rows || [];
    } finally {
      await releaseConnection(connection);
    }
  },

  /**
   * Query complete read-only Reinsurance view for a Policy Number:
   * - Policy Summary + Configured Treaty
   * - Policy RI Allocation (Sum Assured & Annualized Premium + Layer Breakdown + GL)
   * - Premium Collection RI Allocations (every FPR/RPR/REINSTATE receipt + Layer Breakdown)
   */
  async queryByPolicyNo(polNo: string): Promise<RiPolicyQueryResult> {
    const code = String(polNo || '').trim().toUpperCase();
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();

      // 1. Lookup Policy Summary
      const polRes = await connection.execute<any>(
        `SELECT p.POL_NO, p.PROP_NO, p.POL_PROD_CODE, p.POL_STATUS,
                NVL(p.POL_SUM_ASSURED, 0) AS POL_SUM_ASSURED,
                NVL(p.RI_TREATY_ID, pr.RI_TREATY_ID) AS RI_TREATY_ID,
                NVL(p.RI_TREATY_CODE, pr.RI_TREATY_CODE) AS RI_TREATY_CODE,
                NVL(a.PAS_NAME, 'Policyholder') AS INSURED_NAME,
                NVL(s.PPS_NET_ANNUAL_PREM, NVL(s.PPS_TOTAL_PAYABLE, 0)) AS ANNUAL_PREMIUM
         FROM T_POLICY_INFO p
         LEFT JOIN T_PROPOSAL_INFO pr ON pr.PROP_NO = p.PROP_NO
         LEFT JOIN T_POLICY_ASSURED a ON a.POL_NO = p.POL_NO
         LEFT JOIN T_POLICY_PREMIUM_SUMMARY s ON s.POL_NO = p.POL_NO
         WHERE UPPER(p.POL_NO) = :code`,
        { code },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );

      const polRow = polRes.rows?.[0] || null;
      const exactPolNo = polRow ? polRow.POL_NO : code;

      // Sync any unallocated receipts for this policy if it has a treaty or policy allocation
      if (polRow) {
        try {
          await this.syncPremiumRiForPolicy(exactPolNo, 'SYSTEM');
        } catch (_) {}
      }

      // 2. Policy RI Allocation (latest non-rejected, or latest)
      const allocHdrRes = await connection.execute<{ ALLOC_NO: string }>(
        `SELECT ALLOC_NO FROM (
           SELECT ALLOC_NO FROM T_RI_POLICY_ALLOCATION
           WHERE UPPER(POL_NO) = UPPER(:polNo) AND IS_ACTIVE = 'Y'
           ORDER BY CASE WHEN ALLOC_STATUS = 'APPROVED' THEN 0 WHEN ALLOC_STATUS = 'PENDING_RI_APPROVAL' THEN 1 ELSE 2 END, ALLOC_ID DESC
         ) WHERE ROWNUM = 1`,
        { polNo: exactPolNo },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      const policyAllocation =
        allocHdrRes.rows && allocHdrRes.rows.length > 0
          ? await this.findAllocationByNo(allocHdrRes.rows[0].ALLOC_NO)
          : null;

      // 3. Premium Collection RI Allocations + Layer Breakdowns
      const premHdrRes = await connection.execute<RiPremiumAllocationRecord>(
        `SELECT
           PREM_ALLOC_ID, PREM_ALLOC_NO, POL_NO, RECEIPT_NO, RECEIPT_TYPE,
           TO_CHAR(RECEIPT_DATE, 'YYYY-MM-DD') AS RECEIPT_DATE,
           POLICY_ALLOC_NO, TREATY_ID, TREATY_CODE,
           COLLECTED_PREMIUM, RETAINED_PREMIUM, GROSS_CEDED_PREMIUM,
           TOTAL_RI_COMMISSION, NET_CEDED_PREMIUM, ALLOC_STATUS,
           IS_ACTIVE, CREATED_BY,
           TO_CHAR(CREATED_ON, 'YYYY-MM-DD HH24:MI:SS') AS CREATED_ON
         FROM T_RI_PREMIUM_ALLOCATION
         WHERE UPPER(POL_NO) = UPPER(:polNo) AND IS_ACTIVE = 'Y'
         ORDER BY RECEIPT_DATE ASC, PREM_ALLOC_ID ASC`,
        { polNo: exactPolNo },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );

      const premLyrRes = await connection.execute<RiPremiumAllocLayerRecord>(
        `SELECT
           PREM_ALLOC_LAYER_ID, PREM_ALLOC_NO, POL_NO, RECEIPT_NO,
           LAYER_ORDER, LAYER_TYPE, LAYER_NAME, REINSURER_NAME,
           SHARE_PCT, ALLOCATED_PREMIUM, RI_COMMISSION_PCT, RI_COMMISSION_AMT, NET_PAYABLE_RI
         FROM T_RI_PREMIUM_ALLOC_LAYER
         WHERE UPPER(POL_NO) = UPPER(:polNo)
         ORDER BY PREM_ALLOC_NO, LAYER_ORDER ASC`,
        { polNo: exactPolNo },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );

      const layersByNo = new Map<string, RiPremiumAllocLayerRecord[]>();
      for (const l of premLyrRes.rows || []) {
        if (!layersByNo.has(l.PREM_ALLOC_NO)) layersByNo.set(l.PREM_ALLOC_NO, []);
        layersByNo.get(l.PREM_ALLOC_NO)!.push(l);
      }

      const premiumAllocations: RiPremiumAllocationDetail[] = (premHdrRes.rows || []).map((a) => ({
        allocation: a,
        layers: layersByNo.get(a.PREM_ALLOC_NO) || []
      }));

      const totals = premiumAllocations.reduce(
        (acc, item) => ({
          receiptCount: acc.receiptCount + 1,
          totalCollectedPremium: Number((acc.totalCollectedPremium + Number(item.allocation.COLLECTED_PREMIUM || 0)).toFixed(2)),
          totalRetainedPremium: Number((acc.totalRetainedPremium + Number(item.allocation.RETAINED_PREMIUM || 0)).toFixed(2)),
          totalGrossCededPremium: Number((acc.totalGrossCededPremium + Number(item.allocation.GROSS_CEDED_PREMIUM || 0)).toFixed(2)),
          totalRiCommission: Number((acc.totalRiCommission + Number(item.allocation.TOTAL_RI_COMMISSION || 0)).toFixed(2)),
          totalNetCededPremium: Number((acc.totalNetCededPremium + Number(item.allocation.NET_CEDED_PREMIUM || 0)).toFixed(2))
        }),
        {
          receiptCount: 0,
          totalCollectedPremium: 0,
          totalRetainedPremium: 0,
          totalGrossCededPremium: 0,
          totalRiCommission: 0,
          totalNetCededPremium: 0
        }
      );

      return {
        polNo: exactPolNo,
        found: Boolean(polRow || policyAllocation || premiumAllocations.length > 0),
        policySummary: polRow
          ? {
              polNo: polRow.POL_NO,
              propNo: polRow.PROP_NO,
              insuredName: polRow.INSURED_NAME,
              prodCode: polRow.POL_PROD_CODE,
              polStatus: polRow.POL_STATUS,
              sumAssured: Number(polRow.POL_SUM_ASSURED || 0),
              annualPremium: Number(polRow.ANNUAL_PREMIUM || 0),
              riTreatyId: polRow.RI_TREATY_ID ? Number(polRow.RI_TREATY_ID) : null,
              riTreatyCode: polRow.RI_TREATY_CODE || null
            }
          : null,
        policyAllocation,
        premiumAllocations,
        totals
      };
    } finally {
      await releaseConnection(connection);
    }
  }
};

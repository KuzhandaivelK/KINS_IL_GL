import oracledb from 'oracledb';
import crypto from 'crypto';
import { getConnection, releaseConnection } from '../config/database';
import { numberGenRepository } from './numberGenRepository';
import { customerRepository } from './customerRepository';
import { workflowAuthService } from '../services/workflowAuthService';
import {
  ProposalInfoRecord,
  ProposalAssuredRecord,
  ProposalRiderRecord,
  ProposalDiscLoadRecord,
  ProposalBeneficiaryRecord,
  ProposalExclusionRecord,
  ProposalPremiumSummaryRecord,
  ProposalDetail,
  CreateProposalInput,
  TariffRateCalculationInput,
  TariffRateCalculationResponse,
  WorkflowActionLogRecord
} from '../types/proposal';

export const proposalRepository = {
  /**
   * List all proposals with search and status filters
   */
  async findAll(status?: string, search?: string): Promise<ProposalInfoRecord[]> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();

      let sql = `
        SELECT 
          p.PROP_ID,
          p.PROP_NO,
          p.PROP_UID,
          TO_CHAR(p.PROP_DATE, 'YYYY-MM-DD') AS PROP_DATE,
          p.PROP_PROD_CODE,
          pr.PROD_NAME,
          p.PROP_PLAN_TYPE,
          p.PROP_TERM,
          p.PROP_PREM_PAY_TERM,
          p.PROP_SUM_ASSURED,
          p.PROP_PAY_FREQ,
          p.PROP_MOP,
          p.RI_TREATY_ID,
          p.RI_TREATY_CODE,
          NVL(p.RI_APPROVAL_STATUS, 'NOT_REQUIRED') AS RI_APPROVAL_STATUS,
          p.RI_APPROVED_BY,
          TO_CHAR(p.RI_APPROVED_ON, 'YYYY-MM-DD HH24:MI:SS') AS RI_APPROVED_ON,
          p.RI_APPROVAL_REMARKS,
          p.FPR_STATUS,
          p.FPR_RECEIPT_NO,
          p.FPR_AMOUNT,
          TO_CHAR(p.FPR_DATE, 'YYYY-MM-DD') AS FPR_DATE,
          p.PROP_STATUS,
          p.PROP_CURRENT_LEVEL,
          p.PROP_ASSIGNED_ROLE,
          p.PROP_UW_DECISION,
          p.PROP_UW_REMARKS,
          p.IS_ACTIVE,
          p.CREATED_BY,
          TO_CHAR(p.CREATED_ON, 'YYYY-MM-DD HH24:MI:SS') AS CREATED_ON,
          p.MODIFIED_BY,
          TO_CHAR(p.MODIFIED_ON, 'YYYY-MM-DD HH24:MI:SS') AS MODIFIED_ON,
          a.PAS_NAME,
          a.PAS_AGE,
          a.PAS_GENDER,
          s.PPS_TOTAL_PAYABLE AS TOTAL_PAYABLE
        FROM T_PROPOSAL_INFO p
        LEFT JOIN T_PROPOSAL_ASSURED a ON a.PROP_NO = p.PROP_NO
        LEFT JOIN MTBL_PRODUCT pr ON pr.PROD_CODE = p.PROP_PROD_CODE
        LEFT JOIN T_PROPOSAL_PREMIUM_SUMMARY s ON s.PROP_NO = p.PROP_NO
        WHERE 1=1
      `;

      const binds: Record<string, any> = {};

      if (status && status.trim() !== '' && status.trim().toUpperCase() !== 'ALL') {
        sql += ` AND p.PROP_STATUS = :status`;
        binds.status = status.trim().toUpperCase();
      }

      if (search && search.trim() !== '') {
        sql += ` AND (UPPER(p.PROP_NO) LIKE :search OR UPPER(p.PROP_UID) LIKE :search OR UPPER(a.PAS_NAME) LIKE :search OR UPPER(pr.PROD_NAME) LIKE :search)`;
        binds.search = `%${search.trim().toUpperCase()}%`;
      }

      sql += ` ORDER BY p.PROP_ID DESC`;

      const result = await connection.execute<ProposalInfoRecord>(sql, binds, {
        outFormat: oracledb.OUT_FORMAT_OBJECT
      });

      return result.rows || [];
    } finally {
      await releaseConnection(connection);
    }
  },

  /**
   * Fetch complete aggregate proposal details by Proposal No or UID
   */
  async findByProposalNo(propNoOrUid: string): Promise<ProposalDetail | null> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const identifier = propNoOrUid.trim();

      // 1. Header Info
      const infoSql = `
        SELECT 
          p.PROP_ID,
          p.PROP_NO,
          p.PROP_UID,
          TO_CHAR(p.PROP_DATE, 'YYYY-MM-DD') AS PROP_DATE,
          p.PROP_PROD_CODE,
          pr.PROD_NAME,
          p.PROP_PLAN_TYPE,
          p.PROP_TERM,
          p.PROP_PREM_PAY_TERM,
          p.PROP_SUM_ASSURED,
          p.PROP_PAY_FREQ,
          p.PROP_MOP,
          p.RI_TREATY_ID,
          p.RI_TREATY_CODE,
          NVL(p.RI_APPROVAL_STATUS, 'NOT_REQUIRED') AS RI_APPROVAL_STATUS,
          p.RI_APPROVED_BY,
          TO_CHAR(p.RI_APPROVED_ON, 'YYYY-MM-DD HH24:MI:SS') AS RI_APPROVED_ON,
          p.RI_APPROVAL_REMARKS,
          p.FPR_STATUS,
          p.FPR_RECEIPT_NO,
          p.FPR_AMOUNT,
          TO_CHAR(p.FPR_DATE, 'YYYY-MM-DD') AS FPR_DATE,
          p.PROP_STATUS,
          p.PROP_CURRENT_LEVEL,
          p.PROP_ASSIGNED_ROLE,
          p.PROP_UW_DECISION,
          p.PROP_UW_REMARKS,
          p.IS_ACTIVE,
          p.CREATED_BY,
          TO_CHAR(p.CREATED_ON, 'YYYY-MM-DD HH24:MI:SS') AS CREATED_ON,
          p.MODIFIED_BY,
          TO_CHAR(p.MODIFIED_ON, 'YYYY-MM-DD HH24:MI:SS') AS MODIFIED_ON
        FROM T_PROPOSAL_INFO p
        LEFT JOIN MTBL_PRODUCT pr ON pr.PROD_CODE = p.PROP_PROD_CODE
        WHERE p.PROP_NO = :identifier OR p.PROP_UID = :identifier
      `;

      const infoRes = await connection.execute<ProposalInfoRecord>(
        infoSql,
        { identifier },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );

      if (!infoRes.rows || infoRes.rows.length === 0) {
        return null;
      }

      const info = infoRes.rows[0];
      const exactPropNo = info.PROP_NO;

      // 2. Assured Details
      const assuredSql = `
        SELECT 
          a.PAS_ID,
          a.PROP_NO,
          a.PROP_UID,
          a.PAS_NAME,
          TO_CHAR(a.PAS_DOB, 'YYYY-MM-DD') AS PAS_DOB,
          a.PAS_AGE,
          a.PAS_GENDER,
          a.PAS_OCCUPATION,
          a.PAS_ANN_INCOME,
          a.PAS_ID_TYPE,
          a.PAS_ID_NO,
          a.PAS_MOBILE,
          a.PAS_EMAIL,
          a.PAS_ADDRESS,
          a.PAS_SMOKER_YN,
          a.PAS_HIV_YN,
          a.PAS_HEIGHT_CM,
          a.PAS_WEIGHT_KG,
          a.PAS_BMI,
          a.PAS_MEDICAL_HISTORY,
          a.PAS_PAYROLL_CODE,
          a.IS_ACTIVE,
          a.CREATED_BY,
          TO_CHAR(a.CREATED_ON, 'YYYY-MM-DD HH24:MI:SS') AS CREATED_ON,
          a.MODIFIED_BY,
          TO_CHAR(a.MODIFIED_ON, 'YYYY-MM-DD HH24:MI:SS') AS MODIFIED_ON
        FROM T_PROPOSAL_ASSURED a
        WHERE a.PROP_NO = :exactPropNo
      `;
      const assuredRes = await connection.execute<ProposalAssuredRecord>(
        assuredSql,
        { exactPropNo },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );

      // 3. Riders
      const riderSql = `
        SELECT 
          r.PRD_ID,
          r.PROP_NO,
          r.PROP_UID,
          r.PRD_RIDER_CODE,
          r.PRD_RIDER_NAME,
          r.PRD_SUM_ASSURED,
          r.PRD_RATE,
          r.PRD_PREMIUM,
          r.IS_ACTIVE,
          r.CREATED_BY,
          TO_CHAR(r.CREATED_ON, 'YYYY-MM-DD HH24:MI:SS') AS CREATED_ON
        FROM T_PROPOSAL_RIDER r
        WHERE r.PROP_NO = :exactPropNo
        ORDER BY r.PRD_ID ASC
      `;
      const riderRes = await connection.execute<ProposalRiderRecord>(
        riderSql,
        { exactPropNo },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );

      // 4. Discounts & Loadings
      const discLoadSql = `
        SELECT 
          d.PDL_ID,
          d.PROP_NO,
          d.PROP_UID,
          d.PDL_TYPE,
          d.PDL_REASON,
          d.PDL_CALC_TYPE,
          d.PDL_RATE_VALUE,
          d.PDL_AMOUNT,
          d.PDL_REMARKS,
          d.IS_ACTIVE,
          d.CREATED_BY,
          TO_CHAR(d.CREATED_ON, 'YYYY-MM-DD HH24:MI:SS') AS CREATED_ON
        FROM T_PROPOSAL_DISC_LOAD d
        WHERE d.PROP_NO = :exactPropNo
        ORDER BY d.PDL_ID ASC
      `;
      const discLoadRes = await connection.execute<ProposalDiscLoadRecord>(
        discLoadSql,
        { exactPropNo },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );

      // 5. Beneficiaries
      const benSql = `
        SELECT 
          b.PBEN_ID,
          b.PROP_NO,
          b.PROP_UID,
          b.PBEN_NAME,
          b.PBEN_RELATION,
          TO_CHAR(b.PBEN_DOB, 'YYYY-MM-DD') AS PBEN_DOB,
          b.PBEN_SHARE_PCT,
          b.PBEN_ID_TYPE,
          b.PBEN_ID_NO,
          b.PBEN_CONTACT,
          b.PBEN_GUARDIAN_NAME,
          b.PBEN_GUARDIAN_RELATION,
          b.IS_ACTIVE,
          b.CREATED_BY,
          TO_CHAR(b.CREATED_ON, 'YYYY-MM-DD HH24:MI:SS') AS CREATED_ON
        FROM T_PROPOSAL_BENEFICIARY b
        WHERE b.PROP_NO = :exactPropNo
        ORDER BY b.PBEN_ID ASC
      `;
      const benRes = await connection.execute<ProposalBeneficiaryRecord>(
        benSql,
        { exactPropNo },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );

      // 6. Exclusions
      const exSql = `
        SELECT 
          e.PEX_ID,
          e.PROP_NO,
          e.PROP_UID,
          e.PEX_CODE,
          e.PEX_DESC,
          e.PEX_REASON,
          e.IS_ACTIVE,
          e.CREATED_BY,
          TO_CHAR(e.CREATED_ON, 'YYYY-MM-DD HH24:MI:SS') AS CREATED_ON
        FROM T_PROPOSAL_EXCLUSION e
        WHERE e.PROP_NO = :exactPropNo
        ORDER BY e.PEX_ID ASC
      `;
      const exRes = await connection.execute<ProposalExclusionRecord>(
        exSql,
        { exactPropNo },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );

      // 7. Premium Summary
      const sumSql = `
        SELECT 
          s.PPS_ID,
          s.PROP_NO,
          s.PROP_UID,
          s.PPS_MTH_CODE,
          s.PPS_BASE_RATE,
          s.PPS_BASIC_SUM_ASSURED,
          s.PPS_BASIC_PREMIUM,
          s.PPS_TOTAL_RIDER_PREMIUM,
          s.PPS_TOTAL_LOADING,
          s.PPS_TOTAL_DISCOUNT,
          s.PPS_NET_ANNUAL_PREM,
          s.PPS_MODAL_FACTOR,
          s.PPS_INSTALLMENT_PREM,
          s.PPS_TAX_AMOUNT,
          s.PPS_TOTAL_PAYABLE,
          s.IS_ACTIVE,
          s.CREATED_BY,
          TO_CHAR(s.CREATED_ON, 'YYYY-MM-DD HH24:MI:SS') AS CREATED_ON
        FROM T_PROPOSAL_PREMIUM_SUMMARY s
        WHERE s.PROP_NO = :exactPropNo
      `;
      const sumRes = await connection.execute<ProposalPremiumSummaryRecord>(
        sumSql,
        { exactPropNo },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );

      // 8. Workflow Action Logs
      const logSql = `
        SELECT 
          WFLOG_ID,
          WF_CODE,
          WFL_LEVEL_NO,
          REF_TRANS_NO,
          ACTION_TYPE,
          ACTION_BY,
          TO_CHAR(ACTION_DATE, 'YYYY-MM-DD HH24:MI:SS') AS ACTION_DATE,
          COMMENTS,
          AMOUNT
        FROM TTBL_WORKFLOW_LOG
        WHERE REF_TRANS_NO = :exactPropNo
        ORDER BY WFLOG_ID DESC
      `;
      const logRes = await connection.execute<WorkflowActionLogRecord>(
        logSql,
        { exactPropNo },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );

      return {
        info,
        assured: assuredRes.rows && assuredRes.rows.length > 0 ? assuredRes.rows[0] : ({} as any),
        riders: riderRes.rows || [],
        discLoads: discLoadRes.rows || [],
        beneficiaries: benRes.rows || [],
        exclusions: exRes.rows || [],
        premiumSummary: sumRes.rows && sumRes.rows.length > 0 ? sumRes.rows[0] : ({} as any),
        workflowLogs: logRes.rows || []
      };
    } finally {
      await releaseConnection(connection);
    }
  },

  /**
   * Resolve Basic Cover / Tariff Code for a Product from MTBL_PROD_COVER + MTBL_COVER
   */
  async resolveBasicCoverCode(
    connection: oracledb.Connection,
    prodCode?: string,
    requestedMthCode?: string
  ): Promise<string> {
    const reqCode = (requestedMthCode || '').trim();
    if (reqCode && reqCode.toUpperCase() !== 'MORT_TERM_01') {
      return reqCode;
    }

    if (prodCode && prodCode.trim()) {
      const pcRes = await connection.execute<{ COVER_CODE: string }>(
        `SELECT pc.MPC_COVER_CODE AS COVER_CODE
         FROM MTBL_PROD_COVER pc
         LEFT JOIN MTBL_COVER c ON c.COVER_CODE = pc.MPC_COVER_CODE
         WHERE pc.MPC_PROD_CODE = :prodCode
         ORDER BY
           CASE WHEN UPPER(NVL(c.COVER_TYPE, '')) IN ('D', 'B', 'BASIC') THEN 0 ELSE 1 END,
           CASE WHEN UPPER(NVL(pc.MPC_DEFAULT_YN, 'N')) = 'Y' THEN 0 ELSE 1 END,
           pc.MPC_COVER_CODE ASC`,
        { prodCode: prodCode.trim() },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );

      if (pcRes.rows && pcRes.rows.length > 0) {
        return pcRes.rows[0].COVER_CODE;
      }

      return prodCode.trim();
    }

    if (reqCode) return reqCode;
    throw new Error('No Basic Cover or Product Code selected for tariff calculation.');
  },

  /**
   * Calculate premium using Oracle Database package PKG_PROPOSAL_TARIFF
   * Strictly resolves rates by selected Basic Cover & Rider Covers; throws error if no tariff rate exists.
   */
  async calculateTariff(params: TariffRateCalculationInput): Promise<TariffRateCalculationResponse> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();

      const mthCode = await this.resolveBasicCoverCode(connection, params.prodCode, params.mthCode);
      const age = params.age;
      const term = params.term;
      const gender = params.gender;
      const sumAssured = params.sumAssured;
      const payFreq = params.payFreq || 'ANNUAL';

      const plsql = `
        BEGIN
          PKG_PROPOSAL_TARIFF.GET_PROPOSAL_RATE(
            P_MTH_CODE    => :mthCode,
            P_MTH_TYPE    => :mthType,
            P_AGE         => :age,
            P_TERM        => :term,
            P_GENDER      => :gender,
            P_EFF_DT      => SYSDATE,
            P_RATE        => :rate,
            P_RATE_PER    => :ratePer,
            P_SUM_ASSURED => :sumAssured
          );
          :premium := PKG_PROPOSAL_TARIFF.CALC_PREMIUM(:sumAssured, :rate, :ratePer);
        END;
      `;

      const extractOraErr = (err: any): Error => {
        const msg = String(err?.message || 'Tariff calculation failed');
        const m = msg.match(/ORA-206\d\d:\s*([^\n]+)/);
        return new Error(m ? m[1].trim() : msg);
      };

      // 1. Basic Cover Tariff Rate Lookup & Premium Calculation via Oracle PKG_PROPOSAL_TARIFF
      let tariffRate: number;
      let ratePer: number;
      let basicPremium: number;
      try {
        const result = await connection.execute<{ rate: number; ratePer: number; premium: number }>(plsql, {
          mthCode,
          mthType: 'BASE',
          age,
          term,
          gender,
          sumAssured,
          rate: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
          ratePer: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
          premium: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER }
        });
        tariffRate = Number(result.outBinds?.rate || 0);
        ratePer = Number(result.outBinds?.ratePer || 1000);
        if (!tariffRate || tariffRate <= 0) {
          throw new Error(
            `No tariff rate defined for Basic Cover [${mthCode}] (Age=${age}, Term=${term}, Gender=${gender}). Please configure the tariff rate in Rating Engine.`
          );
        }
        // Per 1 Unit (Fixed Premium) = Rate / RatePer; SA-based (1000 / 100) = (SA / RatePer) * Rate
        basicPremium =
          result.outBinds?.premium !== undefined && result.outBinds?.premium !== null
            ? Number(result.outBinds.premium)
            : ratePer === 1
              ? Math.round((tariffRate / ratePer) * 100) / 100
              : Math.round(((sumAssured / ratePer) * tariffRate) * 100) / 100;
      } catch (err: any) {
        throw extractOraErr(err);
      }

      // 2. Rider Cover Tariff Rate Lookup from Oracle PKG_PROPOSAL_TARIFF (throws error if missing)
      const calculatedRiders: Array<{ riderCode: string; rate: number; ratePer: number; premium: number }> = [];
      for (const r of params.riders || []) {
        try {
          const rRes = await connection.execute<{ rate: number; ratePer: number; premium: number }>(plsql, {
            mthCode: r.riderCode,
            mthType: 'RIDER',
            age,
            term,
            gender,
            sumAssured: r.sumAssured,
            rate: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
            ratePer: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
            premium: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER }
          });
          const rRate = Number(rRes.outBinds?.rate || 0);
          const rRatePer = Number(rRes.outBinds?.ratePer || 1000);
          if (!rRate || rRate <= 0) {
            throw new Error(
              `No tariff rate defined for Rider Cover [${r.riderCode}] (Age=${age}, Term=${term}, Gender=${gender}). Please configure the tariff rate in Rating Engine.`
            );
          }
          const rPrem =
            rRes.outBinds?.premium !== undefined && rRes.outBinds?.premium !== null
              ? Number(rRes.outBinds.premium)
              : rRatePer === 1
                ? Math.round((rRate / rRatePer) * 100) / 100
                : Math.round(((r.sumAssured / rRatePer) * rRate) * 100) / 100;
          calculatedRiders.push({
            riderCode: r.riderCode,
            rate: rRate,
            ratePer: rRatePer,
            premium: rPrem
          });
        } catch (err: any) {
          throw extractOraErr(err);
        }
      }

      const totalRiderPremium = calculatedRiders.reduce((acc, curr) => acc + curr.premium, 0);

      // Discounts & Loadings calculation
      let totalLoading = 0;
      let totalDiscount = 0;

      (params.discLoads || []).forEach(dl => {
        let amount = 0;
        if (dl.calcType === 'PERCENTAGE') {
          amount = Math.round((basicPremium * (dl.rateValue / 100)) * 100) / 100;
        } else if (dl.calcType === 'PER_MILLE') {
          amount = Math.round(((sumAssured / 1000) * dl.rateValue) * 100) / 100;
        } else {
          amount = dl.rateValue;
        }

        if (dl.type === 'LOADING') {
          totalLoading += amount;
        } else {
          totalDiscount += amount;
        }
      });

      // Net annual premium
      const netAnnualPremium = Math.max(0, Math.round((basicPremium + totalRiderPremium + totalLoading - totalDiscount) * 100) / 100);

      // Modal factors
      const modalFactors: Record<string, number> = {
        ANNUAL: 1.0,
        SEMI_ANNUAL: 0.52,
        QUARTERLY: 0.265,
        MONTHLY: 0.088,
        SINGLE: 1.0
      };
      const modalFactor = modalFactors[payFreq] || 1.0;
      const installmentPremium = Math.round((netAnnualPremium * modalFactor) * 100) / 100;

      // Standard tax / stamp duty (e.g., 0% for life insurance core)
      const taxAmount = 0;
      const totalPayable = installmentPremium + taxAmount;

      return {
        mthCode,
        tariffRate,
        ratePer,
        basicPremium,
        riders: calculatedRiders,
        totalRiderPremium,
        totalLoading,
        totalDiscount,
        netAnnualPremium,
        modalFactor,
        installmentPremium,
        taxAmount,
        totalPayable
      };
    } finally {
      await releaseConnection(connection);
    }
  },

  /**
   * Create a new proposal with all related child tables & audit log
   */
  async create(data: CreateProposalInput, username: string = 'ADMIN'): Promise<ProposalDetail> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();

      // 1. Generate Gap-Free Sequential Proposal Number from Number Generation Setup
      const propNo = await numberGenRepository.generateNextNumber(connection, 'PROPOSAL');
      const propUid = crypto.randomUUID();

      // Calculate tariff rate and premium summary strictly from the selected Product Basic Cover & Riders
      const calcResult = await this.calculateTariff({
        prodCode: data.info.PROP_PROD_CODE,
        mthCode: data.premiumSummary?.PPS_MTH_CODE,
        age: data.assured.PAS_AGE,
        term: data.info.PROP_TERM,
        gender: data.assured.PAS_GENDER,
        sumAssured: data.info.PROP_SUM_ASSURED,
        payFreq: data.info.PROP_PAY_FREQ || 'ANNUAL',
        riders: data.riders?.map(r => ({ riderCode: r.PRD_RIDER_CODE, sumAssured: r.PRD_SUM_ASSURED })),
        discLoads: data.discLoads?.map(d => ({
          type: d.PDL_TYPE,
          calcType: d.PDL_CALC_TYPE || 'PERCENTAGE',
          rateValue: d.PDL_RATE_VALUE || 0,
          reason: d.PDL_REASON
        }))
      });

      // 2. Insert Header (T_PROPOSAL_INFO)
      let riTreatyId: number | null = data.info.RI_TREATY_ID ? Number(data.info.RI_TREATY_ID) : null;
      let riTreatyCode: string | null = data.info.RI_TREATY_CODE ? String(data.info.RI_TREATY_CODE).trim().toUpperCase() : null;
      if (riTreatyCode && !riTreatyId) {
        const tRes = await connection.execute<any>(
          `SELECT TREATY_ID FROM T_RI_TREATY_MASTER WHERE UPPER(TREATY_CODE) = :tc AND IS_ACTIVE = 'Y'`,
          { tc: riTreatyCode },
          { outFormat: oracledb.OUT_FORMAT_OBJECT }
        );
        if (tRes.rows?.[0]?.TREATY_ID) riTreatyId = Number(tRes.rows[0].TREATY_ID);
      } else if (riTreatyId && !riTreatyCode) {
        const tRes = await connection.execute<any>(
          `SELECT TREATY_CODE FROM T_RI_TREATY_MASTER WHERE TREATY_ID = :tid AND IS_ACTIVE = 'Y'`,
          { tid: riTreatyId },
          { outFormat: oracledb.OUT_FORMAT_OBJECT }
        );
        if (tRes.rows?.[0]?.TREATY_CODE) riTreatyCode = String(tRes.rows[0].TREATY_CODE);
      }
      const riApprovalStatus = riTreatyCode ? 'PENDING' : 'NOT_REQUIRED';

      const infoSql = `
        INSERT INTO T_PROPOSAL_INFO (
          PROP_ID, PROP_NO, PROP_UID, PROP_DATE,
          PROP_PROD_CODE, PROP_PLAN_TYPE, PROP_TERM, PROP_PREM_PAY_TERM,
          PROP_SUM_ASSURED, PROP_PAY_FREQ, PROP_MOP,
          RI_TREATY_ID, RI_TREATY_CODE, RI_APPROVAL_STATUS,
          PROP_STATUS, PROP_CURRENT_LEVEL,
          PROP_ASSIGNED_ROLE, IS_ACTIVE, CREATED_BY, CREATED_ON
        )
        VALUES (
          SEQ_PROP_ID.NEXTVAL, :propNo, :propUid, SYSDATE,
          :prodCode, :planType, :term, :premPayTerm,
          :sumAssured, :payFreq, :mop,
          :riTreatyId, :riTreatyCode, :riApprovalStatus,
          'DRAFT', 1,
          'MAKER', 'Y', :createdBy, SYSDATE
        )
      `;
      await connection.execute(infoSql, {
        propNo,
        propUid,
        prodCode: data.info.PROP_PROD_CODE,
        planType: data.info.PROP_PLAN_TYPE || 'TERM',
        term: data.info.PROP_TERM,
        premPayTerm: data.info.PROP_PREM_PAY_TERM || data.info.PROP_TERM,
        sumAssured: data.info.PROP_SUM_ASSURED,
        payFreq: data.info.PROP_PAY_FREQ || 'ANNUAL',
        mop: data.info.PROP_MOP || 'Y',
        riTreatyId,
        riTreatyCode,
        riApprovalStatus,
        createdBy: username.substring(0, 26)
      });

      // 3. Insert Assured (T_PROPOSAL_ASSURED)
      const ass = data.assured;
      const height = ass.PAS_HEIGHT_CM ? Number(ass.PAS_HEIGHT_CM) : null;
      const weight = ass.PAS_WEIGHT_KG ? Number(ass.PAS_WEIGHT_KG) : null;
      let bmi: number | null = null;
      if (height && weight && height > 0) {
        const heightM = height / 100;
        bmi = Math.round((weight / (heightM * heightM)) * 10) / 10;
      }

      const assuredSql = `
        INSERT INTO T_PROPOSAL_ASSURED (
          PAS_ID, PROP_NO, PROP_UID, CUST_CODE, PAS_NAME, PAS_DOB, PAS_AGE,
          PAS_GENDER, PAS_OCCUPATION, PAS_ANN_INCOME, PAS_ID_TYPE, PAS_ID_NO,
          PAS_MOBILE, PAS_EMAIL, PAS_ADDRESS, PAS_SMOKER_YN, PAS_HIV_YN,
          PAS_HEIGHT_CM, PAS_WEIGHT_KG, PAS_BMI, PAS_MEDICAL_HISTORY, PAS_PAYROLL_CODE,
          IS_ACTIVE, CREATED_BY, CREATED_ON
        )
        VALUES (
          SEQ_PAS_ID.NEXTVAL, :propNo, :propUid, :custCode, :pasName, TO_DATE(:dob, 'YYYY-MM-DD'), :age,
          :gender, :occupation, :income, :idType, :idNo,
          :mobile, :email, :address, :smokerYn, :hivYn,
          :heightCm, :weightKg, :bmi, :medHistory, :payrollCode,
          'Y', :createdBy, SYSDATE
        )
      `;
      await connection.execute(assuredSql, {
        propNo,
        propUid,
        custCode: (ass as any).CUST_CODE ? String((ass as any).CUST_CODE).trim().toUpperCase() : null,
        pasName: ass.PAS_NAME.trim(),
        dob: ass.PAS_DOB ? ass.PAS_DOB.split('T')[0] : '1995-01-01',
        age: ass.PAS_AGE,
        gender: ass.PAS_GENDER,
        occupation: ass.PAS_OCCUPATION || null,
        income: ass.PAS_ANN_INCOME || 0,
        idType: ass.PAS_ID_TYPE || 'NATIONAL_ID',
        idNo: ass.PAS_ID_NO || null,
        mobile: ass.PAS_MOBILE || null,
        email: ass.PAS_EMAIL || null,
        address: ass.PAS_ADDRESS || null,
        smokerYn: ass.PAS_SMOKER_YN === 'Y' ? 'Y' : 'N',
        hivYn: ass.PAS_HIV_YN === 'Y' ? 'Y' : 'N',
        heightCm: height,
        weightKg: weight,
        bmi,
        medHistory: ass.PAS_MEDICAL_HISTORY || null,
        payrollCode: ass.PAS_PAYROLL_CODE ? ass.PAS_PAYROLL_CODE.trim().toUpperCase() : null,
        createdBy: username.substring(0, 26)
      });

      // 4. Insert Riders (T_PROPOSAL_RIDER)
      if (data.riders && data.riders.length > 0) {
        const riderInsertSql = `
          INSERT INTO T_PROPOSAL_RIDER (
            PRD_ID, PROP_NO, PROP_UID, PRD_RIDER_CODE, PRD_RIDER_NAME,
            PRD_SUM_ASSURED, PRD_RATE, PRD_PREMIUM, IS_ACTIVE, CREATED_BY, CREATED_ON
          )
          VALUES (
            SEQ_PRD_ID.NEXTVAL, :propNo, :propUid, :rCode, :rName,
            :sumAssured, :rRate, :prem, 'Y', :createdBy, SYSDATE
          )
        `;
        for (const r of data.riders) {
          await connection.execute(riderInsertSql, {
            propNo,
            propUid,
            rCode: r.PRD_RIDER_CODE,
            rName: r.PRD_RIDER_NAME,
            sumAssured: r.PRD_SUM_ASSURED,
            rRate: r.PRD_RATE || 0.45,
            prem: r.PRD_PREMIUM,
            createdBy: username.substring(0, 26)
          });
        }
      }

      // 5. Insert Discounts and Loadings (T_PROPOSAL_DISC_LOAD)
      if (data.discLoads && data.discLoads.length > 0) {
        const discLoadInsertSql = `
          INSERT INTO T_PROPOSAL_DISC_LOAD (
            PDL_ID, PROP_NO, PROP_UID, PDL_TYPE, PDL_REASON,
            PDL_CALC_TYPE, PDL_RATE_VALUE, PDL_AMOUNT, PDL_REMARKS,
            IS_ACTIVE, CREATED_BY, CREATED_ON
          )
          VALUES (
            SEQ_PDL_ID.NEXTVAL, :propNo, :propUid, :pdlType, :pdlReason,
            :pdlCalc, :pdlRate, :pdlAmt, :remarks,
            'Y', :createdBy, SYSDATE
          )
        `;
        for (const d of data.discLoads) {
          await connection.execute(discLoadInsertSql, {
            propNo,
            propUid,
            pdlType: d.PDL_TYPE,
            pdlReason: d.PDL_REASON,
            pdlCalc: d.PDL_CALC_TYPE || 'PERCENTAGE',
            pdlRate: d.PDL_RATE_VALUE || 0,
            pdlAmt: d.PDL_AMOUNT,
            remarks: d.PDL_REMARKS || null,
            createdBy: username.substring(0, 26)
          });
        }
      }

      // 6. Insert Beneficiaries (T_PROPOSAL_BENEFICIARY)
      if (data.beneficiaries && data.beneficiaries.length > 0) {
        const benInsertSql = `
          INSERT INTO T_PROPOSAL_BENEFICIARY (
            PBEN_ID, PROP_NO, PROP_UID, PBEN_NAME, PBEN_RELATION,
            PBEN_DOB, PBEN_SHARE_PCT, PBEN_ID_TYPE, PBEN_ID_NO, PBEN_CONTACT,
            PBEN_GUARDIAN_NAME, PBEN_GUARDIAN_RELATION, IS_ACTIVE, CREATED_BY, CREATED_ON
          )
          VALUES (
            SEQ_PBEN_ID.NEXTVAL, :propNo, :propUid, :bName, :bRel,
            TO_DATE(:bDob, 'YYYY-MM-DD'), :sharePct, :idType, :idNo, :contact,
            :gName, :gRel, 'Y', :createdBy, SYSDATE
          )
        `;
        for (const b of data.beneficiaries) {
          if (!b.PBEN_NAME || !b.PBEN_NAME.trim()) continue;
          await connection.execute(benInsertSql, {
            propNo,
            propUid,
            bName: b.PBEN_NAME.trim(),
            bRel: b.PBEN_RELATION || 'SPOUSE',
            bDob: b.PBEN_DOB ? b.PBEN_DOB.split('T')[0] : null,
            sharePct: b.PBEN_SHARE_PCT || 100,
            idType: b.PBEN_ID_TYPE || null,
            idNo: b.PBEN_ID_NO || null,
            contact: b.PBEN_CONTACT || null,
            gName: b.PBEN_GUARDIAN_NAME || null,
            gRel: b.PBEN_GUARDIAN_RELATION || null,
            createdBy: username.substring(0, 26)
          });
        }
      }

      // 7. Insert Exclusions (T_PROPOSAL_EXCLUSION)
      if (data.exclusions && data.exclusions.length > 0) {
        const exInsertSql = `
          INSERT INTO T_PROPOSAL_EXCLUSION (
            PEX_ID, PROP_NO, PROP_UID, PEX_CODE, PEX_DESC, PEX_REASON,
            IS_ACTIVE, CREATED_BY, CREATED_ON
          )
          VALUES (
            SEQ_PEX_ID.NEXTVAL, :propNo, :propUid, :exCode, :exDesc, :exReason,
            'Y', :createdBy, SYSDATE
          )
        `;
        for (const ex of data.exclusions) {
          await connection.execute(exInsertSql, {
            propNo,
            propUid,
            exCode: ex.PEX_CODE,
            exDesc: ex.PEX_DESC,
            exReason: ex.PEX_REASON || null,
            createdBy: username.substring(0, 26)
          });
        }
      }

      // 8. Insert Premium Summary (T_PROPOSAL_PREMIUM_SUMMARY) — always use authoritative Oracle tariff calculation
      const summary = {
        PPS_MTH_CODE: calcResult.mthCode,
        PPS_BASE_RATE: calcResult.tariffRate,
        PPS_BASIC_SUM_ASSURED: data.info.PROP_SUM_ASSURED,
        PPS_BASIC_PREMIUM: calcResult.basicPremium,
        PPS_TOTAL_RIDER_PREMIUM: calcResult.totalRiderPremium,
        PPS_TOTAL_LOADING: calcResult.totalLoading,
        PPS_TOTAL_DISCOUNT: calcResult.totalDiscount,
        PPS_NET_ANNUAL_PREM: calcResult.netAnnualPremium,
        PPS_MODAL_FACTOR: calcResult.modalFactor,
        PPS_INSTALLMENT_PREM: calcResult.installmentPremium,
        PPS_TAX_AMOUNT: calcResult.taxAmount,
        PPS_TOTAL_PAYABLE: calcResult.totalPayable
      };

      const sumInsertSql = `
        INSERT INTO T_PROPOSAL_PREMIUM_SUMMARY (
          PPS_ID, PROP_NO, PROP_UID, PPS_MTH_CODE, PPS_BASE_RATE,
          PPS_BASIC_SUM_ASSURED, PPS_BASIC_PREMIUM, PPS_TOTAL_RIDER_PREMIUM,
          PPS_TOTAL_LOADING, PPS_TOTAL_DISCOUNT, PPS_NET_ANNUAL_PREM,
          PPS_MODAL_FACTOR, PPS_INSTALLMENT_PREM, PPS_TAX_AMOUNT, PPS_TOTAL_PAYABLE,
          IS_ACTIVE, CREATED_BY, CREATED_ON
        )
        VALUES (
          SEQ_PPS_ID.NEXTVAL, :propNo, :propUid, :mthCode, :baseRate,
          :sa, :basicPrem, :riderPrem,
          :totLoading, :totDisc, :netAnnual,
          :modalFactor, :instPrem, :tax, :totPayable,
          'Y', :createdBy, SYSDATE
        )
      `;
      await connection.execute(sumInsertSql, {
        propNo,
        propUid,
        mthCode: summary.PPS_MTH_CODE,
        baseRate: summary.PPS_BASE_RATE,
        sa: summary.PPS_BASIC_SUM_ASSURED,
        basicPrem: summary.PPS_BASIC_PREMIUM,
        riderPrem: summary.PPS_TOTAL_RIDER_PREMIUM,
        totLoading: summary.PPS_TOTAL_LOADING,
        totDisc: summary.PPS_TOTAL_DISCOUNT,
        netAnnual: summary.PPS_NET_ANNUAL_PREM,
        modalFactor: summary.PPS_MODAL_FACTOR,
        instPrem: summary.PPS_INSTALLMENT_PREM,
        tax: summary.PPS_TAX_AMOUNT || 0,
        totPayable: summary.PPS_TOTAL_PAYABLE,
        createdBy: username.substring(0, 26)
      });

      // 9. Workflow Action Log
      const logSql = `
        INSERT INTO TTBL_WORKFLOW_LOG (
          WFLOG_ID, WF_CODE, WFL_LEVEL_NO, REF_TRANS_NO,
          ACTION_TYPE, ACTION_BY, ACTION_DATE, COMMENTS, AMOUNT
        )
        VALUES (
          SEQ_WFLOG_ID.NEXTVAL, 'WF_PROP_CREATE', 1, :propNo,
          'DRAFT_CREATED', :actionBy, SYSDATE, 'Proposal draft created with PKG_TARIFF calculation', :amount
        )
      `;
      await connection.execute(logSql, {
        propNo,
        actionBy: username.substring(0, 26),
        amount: summary.PPS_TOTAL_PAYABLE
      });

      await connection.commit();

      const created = await this.findByProposalNo(propNo);
      if (!created) {
        throw new Error('Failed to retrieve newly created proposal.');
      }
      return created;
    } catch (err) {
      if (connection) {
        try {
          await connection.rollback();
        } catch (_) { }
      }
      throw err;
    } finally {
      await releaseConnection(connection);
    }
  },

  /**
   * Update entire proposal
   */
  async update(propNo: string, data: CreateProposalInput, username: string = 'ADMIN'): Promise<ProposalDetail> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const code = propNo.trim();

      const existing = await this.findByProposalNo(code);
      if (!existing) {
        throw new Error(`Proposal '${code}' not found.`);
      }

      // Immutability Guard: Only DRAFT or REWORK proposals can be edited
      if (existing.info.PROP_STATUS !== 'DRAFT' && existing.info.PROP_STATUS !== 'REWORK') {
        throw new Error(`Proposal '${code}' is in status '${existing.info.PROP_STATUS}' and cannot be modified. Once approved, underwritten, or converted, proposal records are locked.`);
      }

      const propUid = existing.info.PROP_UID;

      // 1. Recalculate Tariff strictly from selected Product Basic Cover & Riders
      const calcResult = await this.calculateTariff({
        prodCode: data.info.PROP_PROD_CODE,
        mthCode: data.premiumSummary?.PPS_MTH_CODE,
        age: data.assured.PAS_AGE,
        term: data.info.PROP_TERM,
        gender: data.assured.PAS_GENDER,
        sumAssured: data.info.PROP_SUM_ASSURED,
        payFreq: data.info.PROP_PAY_FREQ || 'ANNUAL',
        riders: data.riders?.map(r => ({ riderCode: r.PRD_RIDER_CODE, sumAssured: r.PRD_SUM_ASSURED })),
        discLoads: data.discLoads?.map(d => ({
          type: d.PDL_TYPE,
          calcType: d.PDL_CALC_TYPE || 'PERCENTAGE',
          rateValue: d.PDL_RATE_VALUE || 0,
          reason: d.PDL_REASON
        }))
      });

      // 2. Update Header (including RI Treaty setup; reset RI approval to PENDING if treaty changed)
      let riTreatyId: number | null = data.info.RI_TREATY_ID ? Number(data.info.RI_TREATY_ID) : null;
      let riTreatyCode: string | null = data.info.RI_TREATY_CODE ? String(data.info.RI_TREATY_CODE).trim().toUpperCase() : null;
      if (riTreatyCode && !riTreatyId) {
        const tRes = await connection.execute<any>(
          `SELECT TREATY_ID FROM T_RI_TREATY_MASTER WHERE UPPER(TREATY_CODE) = :tc AND IS_ACTIVE = 'Y'`,
          { tc: riTreatyCode },
          { outFormat: oracledb.OUT_FORMAT_OBJECT }
        );
        if (tRes.rows?.[0]?.TREATY_ID) riTreatyId = Number(tRes.rows[0].TREATY_ID);
      } else if (riTreatyId && !riTreatyCode) {
        const tRes = await connection.execute<any>(
          `SELECT TREATY_CODE FROM T_RI_TREATY_MASTER WHERE TREATY_ID = :tid AND IS_ACTIVE = 'Y'`,
          { tid: riTreatyId },
          { outFormat: oracledb.OUT_FORMAT_OBJECT }
        );
        if (tRes.rows?.[0]?.TREATY_CODE) riTreatyCode = String(tRes.rows[0].TREATY_CODE);
      }

      const prevRiCode = existing.info.RI_TREATY_CODE || null;
      const prevRiStatus = existing.info.RI_APPROVAL_STATUS || 'NOT_REQUIRED';
      const nextRiStatus = !riTreatyCode
        ? 'NOT_REQUIRED'
        : prevRiCode === riTreatyCode && prevRiStatus === 'APPROVED'
        ? 'APPROVED'
        : 'PENDING';

      const updateInfoSql = `
        UPDATE T_PROPOSAL_INFO
        SET 
          PROP_PROD_CODE = :prodCode,
          PROP_PLAN_TYPE = :planType,
          PROP_TERM = :term,
          PROP_PREM_PAY_TERM = :premPayTerm,
          PROP_SUM_ASSURED = :sumAssured,
          PROP_PAY_FREQ = :payFreq,
          PROP_MOP = :mop,
          RI_TREATY_ID = :riTreatyId,
          RI_TREATY_CODE = :riTreatyCode,
          RI_APPROVAL_STATUS = :riApprovalStatus,
          MODIFIED_BY = :modifiedBy,
          MODIFIED_ON = SYSDATE
        WHERE PROP_NO = :propNo
      `;
      await connection.execute(updateInfoSql, {
        propNo: code,
        prodCode: data.info.PROP_PROD_CODE,
        planType: data.info.PROP_PLAN_TYPE || 'TERM',
        term: data.info.PROP_TERM,
        premPayTerm: data.info.PROP_PREM_PAY_TERM || data.info.PROP_TERM,
        sumAssured: data.info.PROP_SUM_ASSURED,
        payFreq: data.info.PROP_PAY_FREQ || 'ANNUAL',
        mop: data.info.PROP_MOP || 'Y',
        riTreatyId,
        riTreatyCode,
        riApprovalStatus: nextRiStatus,
        modifiedBy: username.substring(0, 26)
      });

      // 3. Update Assured
      const ass = data.assured;
      const height = ass.PAS_HEIGHT_CM ? Number(ass.PAS_HEIGHT_CM) : null;
      const weight = ass.PAS_WEIGHT_KG ? Number(ass.PAS_WEIGHT_KG) : null;
      let bmi: number | null = null;
      if (height && weight && height > 0) {
        const heightM = height / 100;
        bmi = Math.round((weight / (heightM * heightM)) * 10) / 10;
      }

      const updateAssuredSql = `
        UPDATE T_PROPOSAL_ASSURED
        SET 
          CUST_CODE = :custCode,
          PAS_NAME = :pasName,
          PAS_DOB = TO_DATE(:dob, 'YYYY-MM-DD'),
          PAS_AGE = :age,
          PAS_GENDER = :gender,
          PAS_OCCUPATION = :occupation,
          PAS_ANN_INCOME = :income,
          PAS_ID_TYPE = :idType,
          PAS_ID_NO = :idNo,
          PAS_MOBILE = :mobile,
          PAS_EMAIL = :email,
          PAS_ADDRESS = :address,
          PAS_SMOKER_YN = :smokerYn,
          PAS_HIV_YN = :hivYn,
          PAS_HEIGHT_CM = :heightCm,
          PAS_WEIGHT_KG = :weightKg,
          PAS_BMI = :bmi,
          PAS_MEDICAL_HISTORY = :medHistory,
          PAS_PAYROLL_CODE = :payrollCode,
          MODIFIED_BY = :modifiedBy,
          MODIFIED_ON = SYSDATE
        WHERE PROP_NO = :propNo
      `;
      await connection.execute(updateAssuredSql, {
        propNo: code,
        custCode: (ass as any).CUST_CODE ? String((ass as any).CUST_CODE).trim().toUpperCase() : null,
        pasName: ass.PAS_NAME.trim(),
        dob: ass.PAS_DOB ? ass.PAS_DOB.split('T')[0] : '1995-01-01',
        age: ass.PAS_AGE,
        gender: ass.PAS_GENDER,
        occupation: ass.PAS_OCCUPATION || null,
        income: ass.PAS_ANN_INCOME || 0,
        idType: ass.PAS_ID_TYPE || 'NATIONAL_ID',
        idNo: ass.PAS_ID_NO || null,
        mobile: ass.PAS_MOBILE || null,
        email: ass.PAS_EMAIL || null,
        address: ass.PAS_ADDRESS || null,
        smokerYn: ass.PAS_SMOKER_YN === 'Y' ? 'Y' : 'N',
        hivYn: ass.PAS_HIV_YN === 'Y' ? 'Y' : 'N',
        heightCm: height,
        weightKg: weight,
        bmi,
        medHistory: ass.PAS_MEDICAL_HISTORY || null,
        payrollCode: ass.PAS_PAYROLL_CODE ? ass.PAS_PAYROLL_CODE.trim().toUpperCase() : null,
        modifiedBy: username.substring(0, 26)
      });

      // 4. Replace Riders
      await connection.execute(`DELETE FROM T_PROPOSAL_RIDER WHERE PROP_NO = :propNo`, { propNo: code });
      if (data.riders && data.riders.length > 0) {
        const riderInsertSql = `
          INSERT INTO T_PROPOSAL_RIDER (
            PRD_ID, PROP_NO, PROP_UID, PRD_RIDER_CODE, PRD_RIDER_NAME,
            PRD_SUM_ASSURED, PRD_RATE, PRD_PREMIUM, IS_ACTIVE, CREATED_BY, CREATED_ON
          )
          VALUES (
            SEQ_PRD_ID.NEXTVAL, :propNo, :propUid, :rCode, :rName,
            :sumAssured, :rRate, :prem, 'Y', :createdBy, SYSDATE
          )
        `;
        for (const r of data.riders) {
          await connection.execute(riderInsertSql, {
            propNo: code,
            propUid,
            rCode: r.PRD_RIDER_CODE,
            rName: r.PRD_RIDER_NAME,
            sumAssured: r.PRD_SUM_ASSURED,
            rRate: r.PRD_RATE || 0.45,
            prem: r.PRD_PREMIUM,
            createdBy: username.substring(0, 26)
          });
        }
      }

      // 5. Replace Discounts & Loadings
      await connection.execute(`DELETE FROM T_PROPOSAL_DISC_LOAD WHERE PROP_NO = :propNo`, { propNo: code });
      if (data.discLoads && data.discLoads.length > 0) {
        const discLoadInsertSql = `
          INSERT INTO T_PROPOSAL_DISC_LOAD (
            PDL_ID, PROP_NO, PROP_UID, PDL_TYPE, PDL_REASON,
            PDL_CALC_TYPE, PDL_RATE_VALUE, PDL_AMOUNT, PDL_REMARKS,
            IS_ACTIVE, CREATED_BY, CREATED_ON
          )
          VALUES (
            SEQ_PDL_ID.NEXTVAL, :propNo, :propUid, :pdlType, :pdlReason,
            :pdlCalc, :pdlRate, :pdlAmt, :remarks,
            'Y', :createdBy, SYSDATE
          )
        `;
        for (const d of data.discLoads) {
          await connection.execute(discLoadInsertSql, {
            propNo: code,
            propUid,
            pdlType: d.PDL_TYPE,
            pdlReason: d.PDL_REASON,
            pdlCalc: d.PDL_CALC_TYPE || 'PERCENTAGE',
            pdlRate: d.PDL_RATE_VALUE || 0,
            pdlAmt: d.PDL_AMOUNT,
            remarks: d.PDL_REMARKS || null,
            createdBy: username.substring(0, 26)
          });
        }
      }

      // 6. Replace Beneficiaries
      await connection.execute(`DELETE FROM T_PROPOSAL_BENEFICIARY WHERE PROP_NO = :propNo`, { propNo: code });
      if (data.beneficiaries && data.beneficiaries.length > 0) {
        const benInsertSql = `
          INSERT INTO T_PROPOSAL_BENEFICIARY (
            PBEN_ID, PROP_NO, PROP_UID, PBEN_NAME, PBEN_RELATION,
            PBEN_DOB, PBEN_SHARE_PCT, PBEN_ID_TYPE, PBEN_ID_NO, PBEN_CONTACT,
            PBEN_GUARDIAN_NAME, PBEN_GUARDIAN_RELATION, IS_ACTIVE, CREATED_BY, CREATED_ON
          )
          VALUES (
            SEQ_PBEN_ID.NEXTVAL, :propNo, :propUid, :bName, :bRel,
            TO_DATE(:bDob, 'YYYY-MM-DD'), :sharePct, :idType, :idNo, :contact,
            :gName, :gRel, 'Y', :createdBy, SYSDATE
          )
        `;
        for (const b of data.beneficiaries) {
          if (!b.PBEN_NAME || !b.PBEN_NAME.trim()) continue;
          await connection.execute(benInsertSql, {
            propNo: code,
            propUid,
            bName: b.PBEN_NAME.trim(),
            bRel: b.PBEN_RELATION || 'SPOUSE',
            bDob: b.PBEN_DOB ? b.PBEN_DOB.split('T')[0] : null,
            sharePct: b.PBEN_SHARE_PCT || 100,
            idType: b.PBEN_ID_TYPE || null,
            idNo: b.PBEN_ID_NO || null,
            contact: b.PBEN_CONTACT || null,
            gName: b.PBEN_GUARDIAN_NAME || null,
            gRel: b.PBEN_GUARDIAN_RELATION || null,
            createdBy: username.substring(0, 26)
          });
        }
      }

      // 7. Replace Exclusions
      await connection.execute(`DELETE FROM T_PROPOSAL_EXCLUSION WHERE PROP_NO = :propNo`, { propNo: code });
      if (data.exclusions && data.exclusions.length > 0) {
        const exInsertSql = `
          INSERT INTO T_PROPOSAL_EXCLUSION (
            PEX_ID, PROP_NO, PROP_UID, PEX_CODE, PEX_DESC, PEX_REASON,
            IS_ACTIVE, CREATED_BY, CREATED_ON
          )
          VALUES (
            SEQ_PEX_ID.NEXTVAL, :propNo, :propUid, :exCode, :exDesc, :exReason,
            'Y', :createdBy, SYSDATE
          )
        `;
        for (const ex of data.exclusions) {
          await connection.execute(exInsertSql, {
            propNo: code,
            propUid,
            exCode: ex.PEX_CODE,
            exDesc: ex.PEX_DESC,
            exReason: ex.PEX_REASON || null,
            createdBy: username.substring(0, 26)
          });
        }
      }

      // 8. Update Premium Summary — always use authoritative Oracle tariff calculation
      const summary = {
        PPS_MTH_CODE: calcResult.mthCode,
        PPS_BASE_RATE: calcResult.tariffRate,
        PPS_BASIC_SUM_ASSURED: data.info.PROP_SUM_ASSURED,
        PPS_BASIC_PREMIUM: calcResult.basicPremium,
        PPS_TOTAL_RIDER_PREMIUM: calcResult.totalRiderPremium,
        PPS_TOTAL_LOADING: calcResult.totalLoading,
        PPS_TOTAL_DISCOUNT: calcResult.totalDiscount,
        PPS_NET_ANNUAL_PREM: calcResult.netAnnualPremium,
        PPS_MODAL_FACTOR: calcResult.modalFactor,
        PPS_INSTALLMENT_PREM: calcResult.installmentPremium,
        PPS_TAX_AMOUNT: calcResult.taxAmount,
        PPS_TOTAL_PAYABLE: calcResult.totalPayable
      };

      const updateSumSql = `
        UPDATE T_PROPOSAL_PREMIUM_SUMMARY
        SET 
          PPS_MTH_CODE = :mthCode,
          PPS_BASE_RATE = :baseRate,
          PPS_BASIC_SUM_ASSURED = :sa,
          PPS_BASIC_PREMIUM = :basicPrem,
          PPS_TOTAL_RIDER_PREMIUM = :riderPrem,
          PPS_TOTAL_LOADING = :totLoading,
          PPS_TOTAL_DISCOUNT = :totDisc,
          PPS_NET_ANNUAL_PREM = :netAnnual,
          PPS_MODAL_FACTOR = :modalFactor,
          PPS_INSTALLMENT_PREM = :instPrem,
          PPS_TAX_AMOUNT = :tax,
          PPS_TOTAL_PAYABLE = :totPayable,
          MODIFIED_BY = :modifiedBy,
          MODIFIED_ON = SYSDATE
        WHERE PROP_NO = :propNo
      `;
      await connection.execute(updateSumSql, {
        propNo: code,
        mthCode: summary.PPS_MTH_CODE,
        baseRate: summary.PPS_BASE_RATE,
        sa: summary.PPS_BASIC_SUM_ASSURED,
        basicPrem: summary.PPS_BASIC_PREMIUM,
        riderPrem: summary.PPS_TOTAL_RIDER_PREMIUM,
        totLoading: summary.PPS_TOTAL_LOADING,
        totDisc: summary.PPS_TOTAL_DISCOUNT,
        netAnnual: summary.PPS_NET_ANNUAL_PREM,
        modalFactor: summary.PPS_MODAL_FACTOR,
        instPrem: summary.PPS_INSTALLMENT_PREM,
        tax: summary.PPS_TAX_AMOUNT || 0,
        totPayable: summary.PPS_TOTAL_PAYABLE,
        modifiedBy: username.substring(0, 26)
      });

      // 9. Workflow Log
      await connection.execute(
        `INSERT INTO TTBL_WORKFLOW_LOG (
          WFLOG_ID, WF_CODE, WFL_LEVEL_NO, REF_TRANS_NO,
          ACTION_TYPE, ACTION_BY, ACTION_DATE, COMMENTS, AMOUNT
        ) VALUES (
          SEQ_WFLOG_ID.NEXTVAL, 'WF_PROP_CREATE', :lvlNo, :propNo,
          'PROPOSAL_UPDATED', :actionBy, SYSDATE, 'Proposal details updated and recalculated', :amt
        )`,
        {
          lvlNo: existing.info.PROP_CURRENT_LEVEL,
          propNo: code,
          actionBy: username.substring(0, 26),
          amt: summary.PPS_TOTAL_PAYABLE
        }
      );

      await connection.commit();

      const updated = await this.findByProposalNo(code);
      if (!updated) {
        throw new Error('Failed to retrieve updated proposal.');
      }
      return updated;
    } catch (err) {
      if (connection) {
        try {
          await connection.rollback();
        } catch (_) { }
      }
      throw err;
    } finally {
      await releaseConnection(connection);
    }
  },

  /**
   * Delete proposal and all children
   */
  async delete(propNo: string): Promise<boolean> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const code = propNo.trim();

      const existing = await this.findByProposalNo(code);
      if (!existing) {
        return false;
      }

      if (existing.info.PROP_STATUS !== 'DRAFT' && existing.info.PROP_STATUS !== 'REWORK') {
        throw new Error(`Proposal '${code}' is in status '${existing.info.PROP_STATUS}' and cannot be deleted. Only DRAFT or REWORK proposals can be removed.`);
      }

      await connection.execute(`DELETE FROM T_PROPOSAL_PREMIUM_SUMMARY WHERE PROP_NO = :code`, { code });
      await connection.execute(`DELETE FROM T_PROPOSAL_EXCLUSION WHERE PROP_NO = :code`, { code });
      await connection.execute(`DELETE FROM T_PROPOSAL_BENEFICIARY WHERE PROP_NO = :code`, { code });
      await connection.execute(`DELETE FROM T_PROPOSAL_DISC_LOAD WHERE PROP_NO = :code`, { code });
      await connection.execute(`DELETE FROM T_PROPOSAL_RIDER WHERE PROP_NO = :code`, { code });
      await connection.execute(`DELETE FROM T_PROPOSAL_ASSURED WHERE PROP_NO = :code`, { code });
      const res = await connection.execute(`DELETE FROM T_PROPOSAL_INFO WHERE PROP_NO = :code`, { code });

      await connection.commit();
      return (res.rowsAffected || 0) > 0;
    } catch (err) {
      if (connection) {
        try {
          await connection.rollback();
        } catch (_) { }
      }
      throw err;
    } finally {
      await releaseConnection(connection);
    }
  },

  /**
   * Process a workflow action (Submit, Underwrite Decision: Approve, Reject, Rework)
   * Database-driven by MTBL_WORKFLOW_LEVEL, MTBL_WORKFLOW_LEVEL_UG_MAP, and MTBL_USER
   */
  async processWorkflowAction(
    propNo: string,
    action: 'SUBMIT' | 'APPROVE' | 'REJECT' | 'REWORK',
    comments: string,
    username: string = 'ADMIN',
    userRole: string = 'MAKER',
    userGroup?: string
  ): Promise<ProposalDetail> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const code = propNo.trim();

      const detail = await this.findByProposalNo(code);
      if (!detail) {
        throw new Error(`Proposal '${code}' not found.`);
      }

      // Business rule validation: DRAFT / REWORK proposal cannot be approved directly
      if (detail.info.PROP_STATUS === 'DRAFT' || detail.info.PROP_STATUS === 'REWORK') {
        if (action === 'APPROVE') {
          throw new Error('A draft proposal cannot be directly approved. Please submit for underwriting assessment first.');
        }
      }

      // Determine active workflow code and level for validation
      let activeWfCode = 'WF_PROP_CREATE';
      let activeLevelNo = detail.info.PROP_CURRENT_LEVEL || 1;

      if (detail.info.PROP_STATUS === 'UNDERWRITING' || detail.info.PROP_STATUS === 'SUBMITTED') {
        activeWfCode = 'WF_UNDERWRITING';
        activeLevelNo = detail.info.PROP_CURRENT_LEVEL || 1;
      } else {
        activeWfCode = 'WF_PROP_CREATE';
        activeLevelNo = 1;
      }

      // Check database-driven authorization!
      const effectiveGroup = userGroup || (await workflowAuthService.getUserGroup(username));
      const authCheck = await workflowAuthService.checkPermission({
        userId: username,
        userGroup: effectiveGroup,
        wfCode: activeWfCode,
        levelNo: activeLevelNo,
        action,
        amount: detail.info.PROP_SUM_ASSURED
      });

      if (!authCheck.allowed) {
        throw new Error(authCheck.reason || 'Action not permitted by workflow authority rules.');
      }

      let newStatus = detail.info.PROP_STATUS;
      let newLevel = detail.info.PROP_CURRENT_LEVEL;
      let newRole = detail.info.PROP_ASSIGNED_ROLE;
      let wfCode = activeWfCode;

      if (action === 'SUBMIT') {
        // Transition proposal directly to Underwriting for UWUSER review
        newStatus = 'UNDERWRITING';
        newLevel = 1;
        newRole = 'UW_OFFICER';
        wfCode = 'WF_UNDERWRITING';
      } else if (action === 'APPROVE') {
        // UWUSER or higher approves the underwritten proposal
        const sa = Number(detail.info.PROP_SUM_ASSURED || 0);

        // If sum assured exceeds UWUSER threshold ($2,500,000 limit), escalate to UWMGR
        if (sa > 2500000 && (detail.info.PROP_CURRENT_LEVEL || 1) < 2) {
          newStatus = 'UNDERWRITING';
          newLevel = 2;
          newRole = 'SR_UNDERWRITER';
          wfCode = 'WF_UNDERWRITING';
        } else {
          // Underwriting approved - ready for UWMGR FPR collection and policy conversion!
          newStatus = 'APPROVED';
          newLevel = 2;
          newRole = 'CHECKER';
          wfCode = 'WF_UNDERWRITING';
        }
      } else if (action === 'REWORK') {
        newStatus = 'REWORK';
        newLevel = 1;
        newRole = 'MAKER';
        wfCode = 'WF_PROP_CREATE';
      } else if (action === 'REJECT') {
        newStatus = 'REJECTED';
      }

      // Update proposal state
      const updateSql = `
        UPDATE T_PROPOSAL_INFO
        SET 
          PROP_STATUS = :status,
          PROP_CURRENT_LEVEL = :lvlNo,
          PROP_ASSIGNED_ROLE = :roleCode,
          PROP_UW_DECISION = :decision,
          PROP_UW_REMARKS = :remarks,
          MODIFIED_BY = :modifiedBy,
          MODIFIED_ON = SYSDATE
        WHERE PROP_NO = :propNo
      `;
      await connection.execute(updateSql, {
        propNo: code,
        status: newStatus,
        lvlNo: newLevel,
        roleCode: newRole,
        decision: action,
        remarks: comments || null,
        modifiedBy: username.substring(0, 26)
      });

      // Insert workflow action audit log
      const logSql = `
        INSERT INTO TTBL_WORKFLOW_LOG (
          WFLOG_ID, WF_CODE, WFL_LEVEL_NO, REF_TRANS_NO,
          ACTION_TYPE, ACTION_BY, ACTION_DATE, COMMENTS, AMOUNT
        )
        VALUES (
          SEQ_WFLOG_ID.NEXTVAL, :wfCode, :lvlNo, :propNo,
          :actionType, :actionBy, SYSDATE, :comments, :amt
        )
      `;
      await connection.execute(logSql, {
        wfCode,
        lvlNo: newLevel,
        propNo: code,
        actionType: action,
        actionBy: username.substring(0, 26),
        comments: comments || `${action} action performed by ${username} (${userRole})`,
        amt: detail.premiumSummary?.PPS_TOTAL_PAYABLE || 0
      });

      await connection.commit();

      const updated = await this.findByProposalNo(code);
      if (!updated) {
        throw new Error('Failed to retrieve updated proposal.');
      }
      return updated;
    } catch (err) {
      if (connection) {
        try {
          await connection.rollback();
        } catch (_) { }
      }
      throw err;
    } finally {
      await releaseConnection(connection);
    }
  },

  /**
   * Fetch Mode of Payment (MOP) code list from STBL_CODE
   */
  async getMopCodes(): Promise<Array<{ codeSubCode: string; codeSubCodeDesc: string }>> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const sql = `
        SELECT CODE_SUB_CODE, CODE_SUB_CODE_DESC 
        FROM STBL_CODE 
        WHERE CODE = 'MOP'
        ORDER BY CODE_SUB_CODE
      `;
      const res = await connection.execute<{ CODE_SUB_CODE: string; CODE_SUB_CODE_DESC: string }>(
        sql,
        {},
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      if (!res.rows) return [];
      return res.rows.map(r => ({
        codeSubCode: r.CODE_SUB_CODE,
        codeSubCodeDesc: r.CODE_SUB_CODE_DESC
      }));
    } finally {
      await releaseConnection(connection);
    }
  },

  /**
   * Fetch all active Individual Life Medical Grid rules (Age Band x Sum Assured Band)
   */
  async getMedicalGridRules(): Promise<Array<{
    GRID_ID: number;
    AGE_FROM: number;
    AGE_TO: number;
    SA_FROM: number;
    SA_TO: number;
    MEDICAL_CODE: string;
    MEDICAL_CATEGORY: string;
    REQUIRED_TESTS: string;
    IS_MEDICAL_REQUIRED: 'Y' | 'N';
  }>> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const res = await connection.execute<any>(
        `SELECT GRID_ID, AGE_FROM, AGE_TO, SA_FROM, SA_TO, MEDICAL_CODE, MEDICAL_CATEGORY, REQUIRED_TESTS, IS_MEDICAL_REQUIRED
         FROM MTBL_IL_MEDICAL_GRID
         WHERE IS_ACTIVE = 'Y'
         ORDER BY AGE_FROM ASC, SA_FROM ASC`,
        {},
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      return res.rows || [];
    } finally {
      await releaseConnection(connection);
    }
  },

  /**
   * Read Individual Life Medical Document Storage Path from STBL_SYS_PARAM (SYS_PARAM_DESC)
   */
  async getMedicalDocStoragePath(): Promise<string | null> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const res = await connection.execute<{ SYS_PARAM_DESC: string | null }>(
        `SELECT SYS_PARAM_DESC
         FROM STBL_SYS_PARAM
         WHERE SYS_PARAM_CODE = 'IL_MED_DOC_PATH'
           AND SYS_SUB_PARAM = 'MED_UPLOAD'`,
        {},
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      const val = res.rows?.[0]?.SYS_PARAM_DESC;
      return val && val.trim() ? val.trim() : null;
    } finally {
      await releaseConnection(connection);
    }
  },

  /**
   * List Medical Exam Documents for a Proposal
   */
  async getMedicalDocuments(propNo: string): Promise<any[]> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const res = await connection.execute<any>(
        `SELECT
           MED_DOC_ID, PROP_NO, TEST_NAME, FILE_NAME, STORED_FILE_NAME, FILE_PATH,
           MIME_TYPE, FILE_SIZE, TO_CHAR(EXAM_DATE, 'YYYY-MM-DD') AS EXAM_DATE,
           CLINIC_NAME, REMARKS, IS_ACTIVE, UPLOADED_BY,
           TO_CHAR(UPLOADED_ON, 'YYYY-MM-DD HH24:MI:SS') AS UPLOADED_ON
         FROM T_PROPOSAL_MEDICAL_DOC
         WHERE PROP_NO = :propNo AND IS_ACTIVE = 'Y'
         ORDER BY MED_DOC_ID DESC`,
        { propNo },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      return res.rows || [];
    } finally {
      await releaseConnection(connection);
    }
  },

  /**
   * Get single Medical Document by ID
   */
  async getMedicalDocumentById(docId: number): Promise<any | null> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const res = await connection.execute<any>(
        `SELECT
           MED_DOC_ID, PROP_NO, TEST_NAME, FILE_NAME, STORED_FILE_NAME, FILE_PATH,
           MIME_TYPE, FILE_SIZE, TO_CHAR(EXAM_DATE, 'YYYY-MM-DD') AS EXAM_DATE,
           CLINIC_NAME, REMARKS, IS_ACTIVE, UPLOADED_BY,
           TO_CHAR(UPLOADED_ON, 'YYYY-MM-DD HH24:MI:SS') AS UPLOADED_ON
         FROM T_PROPOSAL_MEDICAL_DOC
         WHERE MED_DOC_ID = :docId AND IS_ACTIVE = 'Y'`,
        { docId },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      return res.rows?.[0] || null;
    } finally {
      await releaseConnection(connection);
    }
  },

  /**
   * Insert Medical Document metadata (including actual FILE_PATH) into T_PROPOSAL_MEDICAL_DOC
   */
  async addMedicalDocument(doc: {
    propNo: string;
    testName: string;
    fileName: string;
    storedFileName: string;
    filePath: string;
    mimeType?: string;
    fileSize: number;
    examDate?: string;
    clinicName?: string;
    remarks?: string;
    user: string;
  }): Promise<any> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const res = await connection.execute<{ outId: number[] }>(
        `INSERT INTO T_PROPOSAL_MEDICAL_DOC (
           MED_DOC_ID, PROP_NO, TEST_NAME, FILE_NAME, STORED_FILE_NAME, FILE_PATH,
           MIME_TYPE, FILE_SIZE, EXAM_DATE, CLINIC_NAME, REMARKS,
           IS_ACTIVE, UPLOADED_BY, UPLOADED_ON
         ) VALUES (
           SEQ_PROP_MED_DOC_ID.NEXTVAL, :propNo, :testName, :fileName, :storedFileName, :filePath,
           :mimeType, :fileSize, ${doc.examDate ? "TO_DATE(:examDate, 'YYYY-MM-DD')" : 'NULL'}, :clinicName, :remarks,
           'Y', :appUser, SYSDATE
         ) RETURNING MED_DOC_ID INTO :outId`,
        {
          propNo: doc.propNo,
          testName: doc.testName,
          fileName: doc.fileName,
          storedFileName: doc.storedFileName,
          filePath: doc.filePath,
          mimeType: doc.mimeType || 'application/octet-stream',
          fileSize: doc.fileSize,
          ...(doc.examDate ? { examDate: doc.examDate } : {}),
          clinicName: doc.clinicName || null,
          remarks: doc.remarks || null,
          appUser: doc.user,
          outId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER }
        },
        { autoCommit: true }
      );
      const insertedId = (res.outBinds as any)?.outId?.[0];
      return await this.getMedicalDocumentById(insertedId);
    } finally {
      await releaseConnection(connection);
    }
  },

  /**
   * Copy an existing proposal into a new DRAFT proposal for either the SAME_CUSTOMER or ANOTHER_CUSTOMER.
   * Preserves product, term, PPT, sum assured, payment frequency, MOP, riders, discounts/loadings,
   * exclusions, and premium summary; optionally populates Life Assured from targetCustomerCode.
   */
  async copyProposal(
    sourcePropNo: string,
    options: {
      copyMode: 'SAME_CUSTOMER' | 'ANOTHER_CUSTOMER';
      targetCustomerCode?: string;
      copyBeneficiaries?: boolean;
    },
    username: string
  ): Promise<ProposalDetail> {
    const src = await this.findByProposalNo(sourcePropNo.trim());
    if (!src) {
      throw new Error(`Source proposal '${sourcePropNo}' not found.`);
    }

    const isSameCustomer = options.copyMode === 'SAME_CUSTOMER';
    const includeBeneficiaries =
      options.copyBeneficiaries !== undefined ? Boolean(options.copyBeneficiaries) : isSameCustomer;

    let assuredPayload: CreateProposalInput['assured'] = {
      PAS_NAME: src.assured.PAS_NAME,
      PAS_DOB: src.assured.PAS_DOB ? String(src.assured.PAS_DOB).split('T')[0] : '1990-01-01',
      PAS_AGE: Number(src.assured.PAS_AGE || 30),
      PAS_GENDER: (src.assured.PAS_GENDER || 'M') as 'M' | 'F' | 'O',
      PAS_OCCUPATION: src.assured.PAS_OCCUPATION || null,
      PAS_ANN_INCOME: src.assured.PAS_ANN_INCOME ?? null,
      PAS_ID_TYPE: src.assured.PAS_ID_TYPE || null,
      PAS_ID_NO: src.assured.PAS_ID_NO || null,
      PAS_MOBILE: src.assured.PAS_MOBILE || null,
      PAS_EMAIL: src.assured.PAS_EMAIL || null,
      PAS_ADDRESS: src.assured.PAS_ADDRESS || null,
      PAS_SMOKER_YN: (src.assured.PAS_SMOKER_YN || 'N') as 'Y' | 'N',
      PAS_HIV_YN: (src.assured.PAS_HIV_YN || 'N') as 'Y' | 'N',
      PAS_HEIGHT_CM: src.assured.PAS_HEIGHT_CM ?? null,
      PAS_WEIGHT_KG: src.assured.PAS_WEIGHT_KG ?? null,
      PAS_BMI: src.assured.PAS_BMI ?? null,
      PAS_MEDICAL_HISTORY: src.assured.PAS_MEDICAL_HISTORY || null,
      PAS_PAYROLL_CODE: src.assured.PAS_PAYROLL_CODE || null
    };

    if (!isSameCustomer) {
      if (options.targetCustomerCode && options.targetCustomerCode.trim()) {
        const cust = await customerRepository.fetchCustomerForProposal(options.targetCustomerCode.trim());
        if (!cust) {
          throw new Error(`Target customer '${options.targetCustomerCode}' not found.`);
        }
        assuredPayload = {
          ...assuredPayload,
          PAS_NAME: cust.fullName || 'New Life Assured',
          PAS_DOB: cust.dob ? String(cust.dob).split('T')[0] : '1990-01-01',
          PAS_AGE: Number(cust.age || 30),
          PAS_GENDER: (cust.gender || 'M') as 'M' | 'F' | 'O',
          PAS_OCCUPATION: cust.occupation || null,
          PAS_ANN_INCOME: Number(cust.annualIncome || 0),
          PAS_ID_TYPE: cust.idType || 'NATIONAL_ID',
          PAS_ID_NO: cust.idNo || null,
          PAS_MOBILE: cust.mobile || null,
          PAS_EMAIL: cust.email || null,
          PAS_ADDRESS: cust.address || null
        };
      } else {
        assuredPayload = {
          ...assuredPayload,
          PAS_NAME: `Copy of ${src.assured.PAS_NAME || 'Life Assured'} (Update Customer)`,
          PAS_ID_NO: null,
          PAS_MOBILE: null,
          PAS_EMAIL: null,
          PAS_ADDRESS: null
        };
      }
    }

    const createPayload: CreateProposalInput = {
      info: {
        PROP_PROD_CODE: src.info.PROP_PROD_CODE,
        PROP_PLAN_TYPE: src.info.PROP_PLAN_TYPE,
        PROP_TERM: Number(src.info.PROP_TERM),
        PROP_PREM_PAY_TERM: Number(src.info.PROP_PREM_PAY_TERM),
        PROP_SUM_ASSURED: Number(src.info.PROP_SUM_ASSURED),
        PROP_PAY_FREQ: src.info.PROP_PAY_FREQ,
        PROP_MOP: src.info.PROP_MOP || 'Y',
        RI_TREATY_ID: src.info.RI_TREATY_ID ?? null,
        RI_TREATY_CODE: src.info.RI_TREATY_CODE || null
      },
      assured: assuredPayload,
      riders: (src.riders || []).map((r) => ({
        PRD_RIDER_CODE: r.PRD_RIDER_CODE,
        PRD_RIDER_NAME: r.PRD_RIDER_NAME,
        PRD_SUM_ASSURED: Number(r.PRD_SUM_ASSURED || 0),
        PRD_RATE: r.PRD_RATE ?? null,
        PRD_PREMIUM: Number(r.PRD_PREMIUM || 0)
      })),
      discLoads: (src.discLoads || []).map((d) => ({
        PDL_TYPE: d.PDL_TYPE,
        PDL_REASON: d.PDL_REASON,
        PDL_CALC_TYPE: d.PDL_CALC_TYPE,
        PDL_RATE_VALUE: d.PDL_RATE_VALUE ?? null,
        PDL_AMOUNT: Number(d.PDL_AMOUNT || 0),
        PDL_REMARKS: d.PDL_REMARKS || null
      })),
      beneficiaries: includeBeneficiaries
        ? (src.beneficiaries || []).map((b) => ({
            PBEN_NAME: b.PBEN_NAME,
            PBEN_RELATION: b.PBEN_RELATION,
            PBEN_DOB: b.PBEN_DOB ? String(b.PBEN_DOB).split('T')[0] : null,
            PBEN_SHARE_PCT: Number(b.PBEN_SHARE_PCT || 0),
            PBEN_ID_TYPE: b.PBEN_ID_TYPE || null,
            PBEN_ID_NO: b.PBEN_ID_NO || null,
            PBEN_CONTACT: b.PBEN_CONTACT || null,
            PBEN_GUARDIAN_NAME: b.PBEN_GUARDIAN_NAME || null,
            PBEN_GUARDIAN_RELATION: b.PBEN_GUARDIAN_RELATION || null
          }))
        : [],
      exclusions: (src.exclusions || []).map((e) => ({
        PEX_CODE: e.PEX_CODE,
        PEX_DESC: e.PEX_DESC,
        PEX_REASON: e.PEX_REASON || undefined
      })),
      premiumSummary: src.premiumSummary
        ? {
            PPS_MTH_CODE: src.premiumSummary.PPS_MTH_CODE || undefined,
            PPS_BASE_RATE: Number(src.premiumSummary.PPS_BASE_RATE || 0),
            PPS_BASIC_SUM_ASSURED: Number(src.premiumSummary.PPS_BASIC_SUM_ASSURED || src.info.PROP_SUM_ASSURED || 0),
            PPS_BASIC_PREMIUM: Number(src.premiumSummary.PPS_BASIC_PREMIUM || 0),
            PPS_TOTAL_RIDER_PREMIUM: Number(src.premiumSummary.PPS_TOTAL_RIDER_PREMIUM || 0),
            PPS_TOTAL_LOADING: Number(src.premiumSummary.PPS_TOTAL_LOADING || 0),
            PPS_TOTAL_DISCOUNT: Number(src.premiumSummary.PPS_TOTAL_DISCOUNT || 0),
            PPS_NET_ANNUAL_PREM: Number(src.premiumSummary.PPS_NET_ANNUAL_PREM || 0),
            PPS_MODAL_FACTOR: Number(src.premiumSummary.PPS_MODAL_FACTOR || 1),
            PPS_INSTALLMENT_PREM: Number(src.premiumSummary.PPS_INSTALLMENT_PREM || 0),
            PPS_TAX_AMOUNT: Number(src.premiumSummary.PPS_TAX_AMOUNT || 0),
            PPS_TOTAL_PAYABLE: Number(src.premiumSummary.PPS_TOTAL_PAYABLE || 0)
          }
        : undefined
    };

    return await this.create(createPayload, username);
  },

  /**
   * Process Reinsurance (RI) Approval or Rejection on a Proposal (required before FPR if RI Treaty selected)
   */
  async processRiApproval(
    propNo: string,
    decision: 'APPROVE' | 'REJECT',
    remarks: string | undefined,
    username: string
  ): Promise<ProposalDetail> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const code = propNo.trim();
      const existing = await this.findByProposalNo(code);
      if (!existing) {
        throw new Error(`Proposal '${code}' not found.`);
      }
      if (!existing.info.RI_TREATY_CODE) {
        throw new Error(`Proposal '${code}' does not have an RI Treaty selected.`);
      }

      const newStatus = decision === 'APPROVE' ? 'APPROVED' : 'REJECTED';
      await connection.execute(
        `UPDATE T_PROPOSAL_INFO
            SET RI_APPROVAL_STATUS = :status,
                RI_APPROVED_BY = :appUser,
                RI_APPROVED_ON = SYSDATE,
                RI_APPROVAL_REMARKS = :remarks,
                MODIFIED_BY = :modBy,
                MODIFIED_ON = SYSDATE
          WHERE PROP_NO = :propNo`,
        {
          status: newStatus,
          appUser: username.substring(0, 50),
          remarks: remarks || `RI Treaty ${existing.info.RI_TREATY_CODE} ${newStatus.toLowerCase()} by ${username}`,
          modBy: username.substring(0, 26),
          propNo: code
        },
        { autoCommit: false }
      );

      await connection.execute(
        `INSERT INTO TTBL_WORKFLOW_LOG (
           WFLOG_ID, WF_CODE, WFL_LEVEL_NO, REF_TRANS_NO,
           ACTION_TYPE, ACTION_BY, ACTION_DATE, COMMENTS, AMOUNT
         ) VALUES (
           SEQ_WFLOG_ID.NEXTVAL, 'WF_RI_PROPOSAL', 1, :propNo,
           :actionType, :actionBy, SYSDATE, :comments, :amt
         )`,
        {
          propNo: code,
          actionType: decision === 'APPROVE' ? 'RI_APPROVED' : 'RI_REJECTED',
          actionBy: username.substring(0, 26),
          comments: remarks || `RI Treaty ${existing.info.RI_TREATY_CODE} ${newStatus}`,
          amt: existing.info.PROP_SUM_ASSURED || 0
        },
        { autoCommit: false }
      );

      await connection.commit();
      return (await this.findByProposalNo(code))!;
    } catch (err) {
      if (connection) { try { await connection.rollback(); } catch {} }
      throw err;
    } finally {
      await releaseConnection(connection);
    }
  },

  /**
   * Soft-delete a Medical Document
   */
  async deleteMedicalDocument(docId: number): Promise<void> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      await connection.execute(
        `UPDATE T_PROPOSAL_MEDICAL_DOC SET IS_ACTIVE = 'N' WHERE MED_DOC_ID = :docId`,
        { docId },
        { autoCommit: true }
      );
    } finally {
      await releaseConnection(connection);
    }
  }
};

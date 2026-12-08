import oracledb from 'oracledb';
import { getConnection, releaseConnection } from '../config/database';
import {
  MedicalVendorRecord,
  MedicalUwRequestRecord,
  MedicalVendorInvoiceRecord,
  MedicalTestPaymentSummary,
  MedicalUwDecision
} from '../types/medicalTestPayment';

async function generateRefNo(
  connection: oracledb.Connection,
  seqName: string,
  prefix: string
): Promise<string> {
  const res = await connection.execute<{ NEXTVAL: number }>(
    `SELECT ${seqName}.NEXTVAL AS NEXTVAL FROM DUAL`,
    {},
    { outFormat: oracledb.OUT_FORMAT_OBJECT }
  );
  const nextVal = res.rows?.[0]?.NEXTVAL || 10001;
  const d = new Date();
  const ym = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}`;
  return `${prefix}-${ym}-${String(nextVal).padStart(5, '0')}`;
}

export const medicalTestPaymentRepository = {
  // =========================================================================
  // 0. EMPANELED MEDICAL VENDORS & SUMMARY
  // =========================================================================

  async getVendors(): Promise<MedicalVendorRecord[]> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const res = await connection.execute<MedicalVendorRecord>(
        `SELECT
           VENDOR_ID, VENDOR_CODE, VENDOR_NAME, LICENSE_NO, CONTACT_PERSON,
           PHONE, EMAIL, CITY, BANK_NAME, BANK_ACCOUNT_NO, IBAN,
           STANDARD_FEE_MER, STANDARD_FEE_BLOOD, STANDARD_FEE_CARDIAC, IS_ACTIVE
         FROM MTBL_MEDICAL_VENDOR
         WHERE IS_ACTIVE = 'Y'
         ORDER BY VENDOR_NAME ASC`,
        {},
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      return res.rows || [];
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  async createVendor(
    payload: {
      vendorName: string;
      licenseNo?: string;
      contactPerson?: string;
      phone?: string;
      email?: string;
      city?: string;
      bankName?: string;
      bankAccountNo?: string;
      iban?: string;
      standardFeeMer?: number;
      standardFeeBlood?: number;
      standardFeeCardiac?: number;
    },
    appUser: string = 'ADMIN'
  ): Promise<MedicalVendorRecord> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const vendorName = String(payload.vendorName || '').trim();
      if (!vendorName) throw new Error('Vendor Name is required.');

      const seqRes = await connection.execute<{ NEXTVAL: number }>(
        `SELECT SEQ_MED_VENDOR_ID.NEXTVAL AS NEXTVAL FROM DUAL`,
        {},
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      const vendorId = Number(seqRes.rows?.[0]?.NEXTVAL || 101);
      const vendorCode = `MV-${String(vendorId).padStart(3, '0')}`;

      await connection.execute(
        `INSERT INTO MTBL_MEDICAL_VENDOR (
           VENDOR_ID, VENDOR_CODE, VENDOR_NAME, LICENSE_NO, CONTACT_PERSON,
           PHONE, EMAIL, CITY, BANK_NAME, BANK_ACCOUNT_NO, IBAN,
           STANDARD_FEE_MER, STANDARD_FEE_BLOOD, STANDARD_FEE_CARDIAC,
           IS_ACTIVE, CREATED_BY, CREATED_ON
         ) VALUES (
           :vendorId, :vendorCode, :vendorName, :licenseNo, :contactPerson,
           :phone, :email, :city, :bankName, :bankAccountNo, :iban,
           :feeMer, :feeBlood, :feeCardiac,
           'Y', :appUser, SYSDATE
         )`,
        {
          vendorId,
          vendorCode,
          vendorName,
          licenseNo: payload.licenseNo?.trim() || null,
          contactPerson: payload.contactPerson?.trim() || null,
          phone: payload.phone?.trim() || null,
          email: payload.email?.trim() || null,
          city: payload.city?.trim() || null,
          bankName: payload.bankName?.trim() || null,
          bankAccountNo: payload.bankAccountNo?.trim() || null,
          iban: payload.iban?.trim() || null,
          feeMer: Number(payload.standardFeeMer ?? 25),
          feeBlood: Number(payload.standardFeeBlood ?? 45),
          feeCardiac: Number(payload.standardFeeCardiac ?? 85),
          appUser
        },
        { autoCommit: true }
      );

      const res = await connection.execute<MedicalVendorRecord>(
        `SELECT
           VENDOR_ID, VENDOR_CODE, VENDOR_NAME, LICENSE_NO, CONTACT_PERSON,
           PHONE, EMAIL, CITY, BANK_NAME, BANK_ACCOUNT_NO, IBAN,
           STANDARD_FEE_MER, STANDARD_FEE_BLOOD, STANDARD_FEE_CARDIAC, IS_ACTIVE
         FROM MTBL_MEDICAL_VENDOR
         WHERE VENDOR_ID = :vendorId`,
        { vendorId },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      return res.rows![0];
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  async getSummary(): Promise<MedicalTestPaymentSummary> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const uwRes = await connection.execute<any>(
        `SELECT
           COUNT(1) AS TOTAL,
           SUM(CASE WHEN UW_STAGE = 'MEDICAL_REQUESTED' THEN 1 ELSE 0 END) AS MEDICAL_REQUESTED,
           SUM(CASE WHEN UW_STAGE = 'TEST_COMPLETED' THEN 1 ELSE 0 END) AS TEST_COMPLETED,
           SUM(CASE WHEN UW_STAGE = 'REPORT_RECEIVED' THEN 1 ELSE 0 END) AS REPORT_RECEIVED,
           SUM(CASE WHEN UW_STAGE = 'UW_DECIDED' THEN 1 ELSE 0 END) AS UW_DECIDED
         FROM T_MEDICAL_UW_REQUEST
         WHERE IS_ACTIVE = 'Y'`,
        {},
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );

      const invRes = await connection.execute<any>(
        `SELECT
           COUNT(1) AS TOTAL,
           SUM(CASE WHEN PAYMENT_STAGE = 'INVOICE_RECEIVED' THEN 1 ELSE 0 END) AS INVOICE_RECEIVED,
           SUM(CASE WHEN PAYMENT_STAGE = 'VERIFIED' THEN 1 ELSE 0 END) AS VERIFIED,
           SUM(CASE WHEN PAYMENT_STAGE = 'APPROVED' THEN 1 ELSE 0 END) AS APPROVED,
           SUM(CASE WHEN PAYMENT_STAGE = 'PAYMENT_PROCESSING' THEN 1 ELSE 0 END) AS PAYMENT_PROCESSING,
           SUM(CASE WHEN PAYMENT_STAGE = 'PAYMENT_COMPLETED' THEN 1 ELSE 0 END) AS PAYMENT_COMPLETED,
           SUM(CASE WHEN PAYMENT_STAGE = 'REJECTED' THEN 1 ELSE 0 END) AS REJECTED,
           NVL(SUM(CASE WHEN PAYMENT_STAGE <> 'REJECTED' THEN INVOICE_AMOUNT + TAX_AMOUNT ELSE 0 END), 0) AS TOTAL_BILLED,
           NVL(SUM(CASE WHEN PAYMENT_STAGE IN ('APPROVED', 'PAYMENT_PROCESSING', 'PAYMENT_COMPLETED') THEN TOTAL_PAYABLE ELSE 0 END), 0) AS TOTAL_APPROVED,
           NVL(SUM(CASE WHEN PAYMENT_STAGE = 'PAYMENT_COMPLETED' THEN TOTAL_PAYABLE ELSE 0 END), 0) AS TOTAL_PAID
         FROM T_MEDICAL_VENDOR_INVOICE
         WHERE IS_ACTIVE = 'Y'`,
        {},
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );

      const uw = uwRes.rows?.[0] || {};
      const inv = invRes.rows?.[0] || {};

      return {
        underwriting: {
          total: Number(uw.TOTAL || 0),
          medicalRequested: Number(uw.MEDICAL_REQUESTED || 0),
          testCompleted: Number(uw.TEST_COMPLETED || 0),
          reportReceived: Number(uw.REPORT_RECEIVED || 0),
          uwDecided: Number(uw.UW_DECIDED || 0)
        },
        vendorPayment: {
          total: Number(inv.TOTAL || 0),
          invoiceReceived: Number(inv.INVOICE_RECEIVED || 0),
          verified: Number(inv.VERIFIED || 0),
          approved: Number(inv.APPROVED || 0),
          paymentProcessing: Number(inv.PAYMENT_PROCESSING || 0),
          paymentCompleted: Number(inv.PAYMENT_COMPLETED || 0),
          rejected: Number(inv.REJECTED || 0),
          totalBilledAmount: Number(inv.TOTAL_BILLED || 0),
          totalApprovedAmount: Number(inv.TOTAL_APPROVED || 0),
          totalPaidAmount: Number(inv.TOTAL_PAID || 0)
        }
      };
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  // =========================================================================
  // 1. WORKFLOW 1: MEDICAL UNDERWRITING WORKFLOW
  //    Medical Request -> Test Completion -> Report Received -> Underwriting Decision
  // =========================================================================

  async getMedicalRequests(stage?: string, search?: string): Promise<MedicalUwRequestRecord[]> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      let sql = `
        SELECT
          r.MED_REQ_ID,
          r.REQ_NO,
          r.PROP_NO,
          r.POL_NO,
          r.ASSURED_NAME,
          r.ASSURED_AGE,
          r.SUM_ASSURED,
          r.VENDOR_ID,
          r.VENDOR_NAME,
          r.REQUIRED_TESTS,
          r.ESTIMATED_FEE,
          r.UW_STAGE,
          TO_CHAR(r.SCHEDULED_DATE, 'YYYY-MM-DD') AS SCHEDULED_DATE,
          r.REQUESTED_BY,
          TO_CHAR(r.REQUESTED_ON, 'YYYY-MM-DD HH24:MI:SS') AS REQUESTED_ON,
          TO_CHAR(r.EXAM_DATE, 'YYYY-MM-DD') AS EXAM_DATE,
          r.CLINIC_REF_NO,
          r.TEST_COMPLETED_BY,
          TO_CHAR(r.TEST_COMPLETED_ON, 'YYYY-MM-DD HH24:MI:SS') AS TEST_COMPLETED_ON,
          r.REPORT_REF_NO,
          r.REPORT_SUMMARY,
          r.MEDICAL_FINDINGS,
          r.REPORT_RECEIVED_BY,
          TO_CHAR(r.REPORT_RECEIVED_ON, 'YYYY-MM-DD HH24:MI:SS') AS REPORT_RECEIVED_ON,
          r.UW_DECISION,
          r.EMR_LOADING_PCT,
          r.UW_DECISION_REMARKS,
          r.UW_DECIDED_BY,
          TO_CHAR(r.UW_DECIDED_ON, 'YYYY-MM-DD HH24:MI:SS') AS UW_DECIDED_ON,
          r.REMARKS,
          (SELECT i.INVOICE_REF_NO FROM T_MEDICAL_VENDOR_INVOICE i WHERE i.MED_REQ_ID = r.MED_REQ_ID AND i.IS_ACTIVE = 'Y' AND ROWNUM = 1) AS LINKED_INVOICE_NO,
          (SELECT i.PAYMENT_STAGE FROM T_MEDICAL_VENDOR_INVOICE i WHERE i.MED_REQ_ID = r.MED_REQ_ID AND i.IS_ACTIVE = 'Y' AND ROWNUM = 1) AS LINKED_PAYMENT_STAGE
        FROM T_MEDICAL_UW_REQUEST r
        WHERE r.IS_ACTIVE = 'Y'
      `;
      const binds: Record<string, any> = {};
      if (stage && stage !== 'ALL') {
        sql += ` AND r.UW_STAGE = :stage`;
        binds.stage = stage;
      }
      if (search && search.trim()) {
        sql += ` AND (
          UPPER(r.REQ_NO) LIKE UPPER(:search) OR
          UPPER(r.PROP_NO) LIKE UPPER(:search) OR
          UPPER(r.ASSURED_NAME) LIKE UPPER(:search) OR
          UPPER(r.VENDOR_NAME) LIKE UPPER(:search) OR
          UPPER(r.REQUIRED_TESTS) LIKE UPPER(:search)
        )`;
        binds.search = `%${search.trim()}%`;
      }
      sql += ` ORDER BY r.MED_REQ_ID DESC`;

      const res = await connection.execute<MedicalUwRequestRecord>(sql, binds, {
        outFormat: oracledb.OUT_FORMAT_OBJECT
      });
      return res.rows || [];
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  async getMedicalRequestByNo(reqNo: string): Promise<MedicalUwRequestRecord | null> {
    const list = await this.getMedicalRequests(undefined, reqNo);
    return list.find((r) => r.REQ_NO === reqNo) || null;
  },

  async createMedicalRequest(
    payload: {
      propNo: string;
      polNo?: string;
      assuredName?: string;
      assuredAge?: number;
      sumAssured?: number;
      vendorId: number;
      requiredTests: string;
      estimatedFee?: number;
      scheduledDate?: string;
      remarks?: string;
    },
    appUser: string = 'ADMIN'
  ): Promise<MedicalUwRequestRecord> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const propNo = String(payload.propNo || '').trim();
      const requiredTests = String(payload.requiredTests || '').trim();
      const vendorId = Number(payload.vendorId);

      if (!propNo) throw new Error('Proposal Number is required.');
      if (!vendorId) throw new Error('Medical Vendor / Diagnostic Center is required.');
      if (!requiredTests) throw new Error('Required Medical Tests must be specified.');

      // Lookup vendor
      const vRes = await connection.execute<{ VENDOR_NAME: string; STANDARD_FEE_MER: number }>(
        `SELECT VENDOR_NAME, STANDARD_FEE_MER FROM MTBL_MEDICAL_VENDOR WHERE VENDOR_ID = :vendorId AND IS_ACTIVE = 'Y'`,
        { vendorId },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      if (!vRes.rows || vRes.rows.length === 0) {
        throw new Error('Selected Medical Vendor not found.');
      }
      const vendorName = vRes.rows[0].VENDOR_NAME;

      // Lookup proposal details if assuredName/sumAssured not passed
      let assuredName = String(payload.assuredName || '').trim();
      let assuredAge = payload.assuredAge ?? null;
      let sumAssured = Number(payload.sumAssured ?? 0);

      if (!assuredName || sumAssured === 0) {
        const pRes = await connection.execute<any>(
          `SELECT a.PAS_NAME, a.PAS_AGE, p.PROP_SUM_ASSURED
           FROM T_PROPOSAL_INFO p
           LEFT JOIN T_PROPOSAL_ASSURED a ON a.PROP_NO = p.PROP_NO
           WHERE p.PROP_NO = :propNo`,
          { propNo },
          { outFormat: oracledb.OUT_FORMAT_OBJECT }
        );
        const p = pRes.rows?.[0];
        if (p) {
          if (!assuredName) assuredName = p.PAS_NAME || 'Life Assured';
          if (assuredAge === null && p.PAS_AGE != null) assuredAge = Number(p.PAS_AGE);
          if (sumAssured === 0 && p.PROP_SUM_ASSURED != null) sumAssured = Number(p.PROP_SUM_ASSURED);
        }
      }
      if (!assuredName) assuredName = 'Life Assured';

      const reqNo = await generateRefNo(connection, 'SEQ_MED_REQ_ID', 'MREQ');
      const seqIdRes = await connection.execute<{ NEXTVAL: number }>(
        `SELECT SEQ_MED_REQ_ID.NEXTVAL AS NEXTVAL FROM DUAL`,
        {},
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      const medReqId = Number(seqIdRes.rows?.[0]?.NEXTVAL || 10001);
      const estimatedFee = Number(payload.estimatedFee ?? vRes.rows[0].STANDARD_FEE_MER ?? 25);
      const scheduledDate = payload.scheduledDate ? payload.scheduledDate.slice(0, 10) : new Date().toISOString().slice(0, 10);

      await connection.execute(
        `INSERT INTO T_MEDICAL_UW_REQUEST (
           MED_REQ_ID, REQ_NO, PROP_NO, POL_NO, ASSURED_NAME, ASSURED_AGE, SUM_ASSURED,
           VENDOR_ID, VENDOR_NAME, REQUIRED_TESTS, ESTIMATED_FEE,
           UW_STAGE, SCHEDULED_DATE, REQUESTED_BY, REQUESTED_ON,
           REMARKS, IS_ACTIVE, CREATED_BY, CREATED_ON
         ) VALUES (
           :medReqId, :reqNo, :propNo, :polNo, :assuredName, :assuredAge, :sumAssured,
           :vendorId, :vendorName, :requiredTests, :estimatedFee,
           'MEDICAL_REQUESTED', TO_DATE(:scheduledDate, 'YYYY-MM-DD'), :appUser, SYSDATE,
           :remarks, 'Y', :appUser, SYSDATE
         )`,
        {
          medReqId,
          reqNo,
          propNo,
          polNo: payload.polNo?.trim() || null,
          assuredName,
          assuredAge,
          sumAssured,
          vendorId,
          vendorName,
          requiredTests,
          estimatedFee,
          scheduledDate,
          remarks: payload.remarks?.trim() || null,
          appUser
        },
        { autoCommit: true }
      );

      return (await this.getMedicalRequestByNo(reqNo))!;
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  async markTestCompleted(
    reqNo: string,
    payload: { examDate?: string; clinicRefNo?: string; remarks?: string },
    appUser: string = 'ADMIN'
  ): Promise<MedicalUwRequestRecord> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const cur = await connection.execute<{ UW_STAGE: string }>(
        `SELECT UW_STAGE FROM T_MEDICAL_UW_REQUEST WHERE REQ_NO = :reqNo AND IS_ACTIVE = 'Y'`,
        { reqNo },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      if (!cur.rows || cur.rows.length === 0) throw new Error(`Medical Request '${reqNo}' not found.`);
      if (cur.rows[0].UW_STAGE !== 'MEDICAL_REQUESTED') {
        throw new Error(`Cannot mark test completed: Request '${reqNo}' is currently in '${cur.rows[0].UW_STAGE}' stage.`);
      }

      const examDate = payload.examDate ? payload.examDate.slice(0, 10) : new Date().toISOString().slice(0, 10);
      await connection.execute(
        `UPDATE T_MEDICAL_UW_REQUEST
         SET UW_STAGE = 'TEST_COMPLETED',
             EXAM_DATE = TO_DATE(:examDate, 'YYYY-MM-DD'),
             CLINIC_REF_NO = :clinicRefNo,
             TEST_COMPLETED_BY = :appUser,
             TEST_COMPLETED_ON = SYSDATE,
             REMARKS = NVL(:remarks, REMARKS),
             MODIFIED_BY = :appUser,
             MODIFIED_ON = SYSDATE
         WHERE REQ_NO = :reqNo`,
        {
          examDate,
          clinicRefNo: payload.clinicRefNo?.trim() || null,
          remarks: payload.remarks?.trim() || null,
          appUser,
          reqNo
        },
        { autoCommit: true }
      );

      return (await this.getMedicalRequestByNo(reqNo))!;
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  async recordReportReceived(
    reqNo: string,
    payload: { reportRefNo?: string; reportSummary: string; medicalFindings?: string },
    appUser: string = 'ADMIN'
  ): Promise<MedicalUwRequestRecord> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const cur = await connection.execute<{ UW_STAGE: string }>(
        `SELECT UW_STAGE FROM T_MEDICAL_UW_REQUEST WHERE REQ_NO = :reqNo AND IS_ACTIVE = 'Y'`,
        { reqNo },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      if (!cur.rows || cur.rows.length === 0) throw new Error(`Medical Request '${reqNo}' not found.`);
      if (cur.rows[0].UW_STAGE !== 'TEST_COMPLETED') {
        throw new Error(`Cannot record report received: Request '${reqNo}' must be in 'TEST_COMPLETED' stage (currently '${cur.rows[0].UW_STAGE}').`);
      }

      const reportSummary = String(payload.reportSummary || '').trim();
      if (!reportSummary) throw new Error('Medical Report Summary is required.');

      await connection.execute(
        `UPDATE T_MEDICAL_UW_REQUEST
         SET UW_STAGE = 'REPORT_RECEIVED',
             REPORT_REF_NO = :reportRefNo,
             REPORT_SUMMARY = :reportSummary,
             MEDICAL_FINDINGS = :medicalFindings,
             REPORT_RECEIVED_BY = :appUser,
             REPORT_RECEIVED_ON = SYSDATE,
             MODIFIED_BY = :appUser,
             MODIFIED_ON = SYSDATE
         WHERE REQ_NO = :reqNo`,
        {
          reportRefNo: payload.reportRefNo?.trim() || null,
          reportSummary,
          medicalFindings: payload.medicalFindings?.trim() || null,
          appUser,
          reqNo
        },
        { autoCommit: true }
      );

      return (await this.getMedicalRequestByNo(reqNo))!;
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  async recordUnderwritingDecision(
    reqNo: string,
    payload: { uwDecision: MedicalUwDecision; emrLoadingPct?: number; uwDecisionRemarks: string },
    appUser: string = 'ADMIN'
  ): Promise<MedicalUwRequestRecord> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const cur = await connection.execute<{ UW_STAGE: string }>(
        `SELECT UW_STAGE FROM T_MEDICAL_UW_REQUEST WHERE REQ_NO = :reqNo AND IS_ACTIVE = 'Y'`,
        { reqNo },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      if (!cur.rows || cur.rows.length === 0) throw new Error(`Medical Request '${reqNo}' not found.`);
      if (cur.rows[0].UW_STAGE !== 'REPORT_RECEIVED') {
        throw new Error(`Cannot finalize underwriting decision: Request '${reqNo}' must be in 'REPORT_RECEIVED' stage (currently '${cur.rows[0].UW_STAGE}').`);
      }

      const validDecisions: MedicalUwDecision[] = ['STANDARD', 'LOADED', 'POSTPONED', 'DECLINED', 'FURTHER_TESTS'];
      if (!validDecisions.includes(payload.uwDecision)) {
        throw new Error('Invalid Underwriting Decision.');
      }
      const uwDecisionRemarks = String(payload.uwDecisionRemarks || '').trim();
      if (!uwDecisionRemarks) throw new Error('Underwriting Decision Remarks are required.');

      const emrLoadingPct = payload.uwDecision === 'LOADED' ? Number(payload.emrLoadingPct || 0) : 0;

      await connection.execute(
        `UPDATE T_MEDICAL_UW_REQUEST
         SET UW_STAGE = 'UW_DECIDED',
             UW_DECISION = :uwDecision,
             EMR_LOADING_PCT = :emrLoadingPct,
             UW_DECISION_REMARKS = :uwDecisionRemarks,
             UW_DECIDED_BY = :appUser,
             UW_DECIDED_ON = SYSDATE,
             MODIFIED_BY = :appUser,
             MODIFIED_ON = SYSDATE
         WHERE REQ_NO = :reqNo`,
        {
          uwDecision: payload.uwDecision,
          emrLoadingPct,
          uwDecisionRemarks,
          appUser,
          reqNo
        },
        { autoCommit: true }
      );

      return (await this.getMedicalRequestByNo(reqNo))!;
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  // =========================================================================
  // 2. WORKFLOW 2: MEDICAL VENDOR PAYMENT WORKFLOW
  //    Invoice Received -> Verification -> Approval -> Payment Processing -> Payment Completed
  // =========================================================================

  async getVendorInvoices(stage?: string, vendorId?: number, search?: string): Promise<MedicalVendorInvoiceRecord[]> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      let sql = `
        SELECT
          i.MED_INV_ID,
          i.INVOICE_REF_NO,
          i.VENDOR_INVOICE_NO,
          TO_CHAR(i.INVOICE_DATE, 'YYYY-MM-DD') AS INVOICE_DATE,
          i.MED_REQ_ID,
          i.REQ_NO,
          i.PROP_NO,
          i.VENDOR_ID,
          i.VENDOR_NAME,
          i.TESTS_BILLED,
          i.INVOICE_AMOUNT,
          i.TAX_AMOUNT,
          i.APPROVED_AMOUNT,
          i.TOTAL_PAYABLE,
          i.PAYMENT_STAGE,
          i.RECEIVED_BY,
          TO_CHAR(i.RECEIVED_ON, 'YYYY-MM-DD HH24:MI:SS') AS RECEIVED_ON,
          i.VERIFIED_BY,
          TO_CHAR(i.VERIFIED_ON, 'YYYY-MM-DD HH24:MI:SS') AS VERIFIED_ON,
          i.VERIFICATION_REMARKS,
          i.APPROVED_BY,
          TO_CHAR(i.APPROVED_ON, 'YYYY-MM-DD HH24:MI:SS') AS APPROVED_ON,
          i.APPROVAL_REMARKS,
          i.PAYMENT_MODE,
          i.PAYMENT_REF_NO,
          i.PROCESSING_BY,
          TO_CHAR(i.PROCESSING_ON, 'YYYY-MM-DD HH24:MI:SS') AS PROCESSING_ON,
          i.PAYMENT_REMARKS,
          i.PAID_BY,
          TO_CHAR(i.PAID_ON, 'YYYY-MM-DD HH24:MI:SS') AS PAID_ON,
          i.GL_VOUCHER_NO,
          i.REJECTION_REASON,
          v.BANK_NAME,
          v.IBAN,
          r.UW_STAGE,
          r.ASSURED_NAME
        FROM T_MEDICAL_VENDOR_INVOICE i
        LEFT JOIN MTBL_MEDICAL_VENDOR v ON v.VENDOR_ID = i.VENDOR_ID
        LEFT JOIN T_MEDICAL_UW_REQUEST r ON r.MED_REQ_ID = i.MED_REQ_ID
        WHERE i.IS_ACTIVE = 'Y'
      `;
      const binds: Record<string, any> = {};
      if (stage && stage !== 'ALL') {
        sql += ` AND i.PAYMENT_STAGE = :stage`;
        binds.stage = stage;
      }
      if (vendorId) {
        sql += ` AND i.VENDOR_ID = :vendorId`;
        binds.vendorId = vendorId;
      }
      if (search && search.trim()) {
        sql += ` AND (
          UPPER(i.INVOICE_REF_NO) LIKE UPPER(:search) OR
          UPPER(i.VENDOR_INVOICE_NO) LIKE UPPER(:search) OR
          UPPER(i.REQ_NO) LIKE UPPER(:search) OR
          UPPER(i.PROP_NO) LIKE UPPER(:search) OR
          UPPER(i.VENDOR_NAME) LIKE UPPER(:search) OR
          UPPER(i.GL_VOUCHER_NO) LIKE UPPER(:search)
        )`;
        binds.search = `%${search.trim()}%`;
      }
      sql += ` ORDER BY i.MED_INV_ID DESC`;

      const res = await connection.execute<MedicalVendorInvoiceRecord>(sql, binds, {
        outFormat: oracledb.OUT_FORMAT_OBJECT
      });
      return res.rows || [];
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  async getVendorInvoiceByNo(invoiceRefNo: string): Promise<MedicalVendorInvoiceRecord | null> {
    const list = await this.getVendorInvoices(undefined, undefined, invoiceRefNo);
    return list.find((i) => i.INVOICE_REF_NO === invoiceRefNo) || null;
  },

  async createVendorInvoice(
    payload: {
      vendorInvoiceNo: string;
      invoiceDate?: string;
      medReqId?: number;
      vendorId?: number;
      propNo?: string;
      testsBilled?: string;
      invoiceAmount: number;
      taxAmount?: number;
    },
    appUser: string = 'ADMIN'
  ): Promise<MedicalVendorInvoiceRecord> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const vendorInvoiceNo = String(payload.vendorInvoiceNo || '').trim();
      if (!vendorInvoiceNo) throw new Error('Vendor Invoice Number is required.');

      const invoiceAmount = Number(payload.invoiceAmount || 0);
      const taxAmount = Number(payload.taxAmount || 0);
      if (invoiceAmount <= 0) throw new Error('Invoice Amount must be greater than zero.');

      let medReqId: number | null = payload.medReqId ? Number(payload.medReqId) : null;
      let reqNo: string | null = null;
      let propNo: string | null = payload.propNo?.trim() || null;
      let vendorId: number = Number(payload.vendorId || 0);
      let vendorName = '';
      let testsBilled = String(payload.testsBilled || '').trim();

      if (medReqId) {
        const reqRes = await connection.execute<any>(
          `SELECT MED_REQ_ID, REQ_NO, PROP_NO, VENDOR_ID, VENDOR_NAME, REQUIRED_TESTS
           FROM T_MEDICAL_UW_REQUEST
           WHERE MED_REQ_ID = :medReqId AND IS_ACTIVE = 'Y'`,
          { medReqId },
          { outFormat: oracledb.OUT_FORMAT_OBJECT }
        );
        const r = reqRes.rows?.[0];
        if (!r) throw new Error('Linked Medical Request not found.');
        reqNo = r.REQ_NO;
        if (!propNo) propNo = r.PROP_NO;
        if (!vendorId) vendorId = Number(r.VENDOR_ID);
        vendorName = r.VENDOR_NAME;
        if (!testsBilled) testsBilled = r.REQUIRED_TESTS;
      }

      if (!vendorId) throw new Error('Medical Vendor is required.');
      if (!vendorName) {
        const vRes = await connection.execute<{ VENDOR_NAME: string }>(
          `SELECT VENDOR_NAME FROM MTBL_MEDICAL_VENDOR WHERE VENDOR_ID = :vendorId AND IS_ACTIVE = 'Y'`,
          { vendorId },
          { outFormat: oracledb.OUT_FORMAT_OBJECT }
        );
        if (!vRes.rows || vRes.rows.length === 0) throw new Error('Medical Vendor not found.');
        vendorName = vRes.rows[0].VENDOR_NAME;
      }

      if (!testsBilled) throw new Error('Tests Billed description is required.');

      const invoiceRefNo = await generateRefNo(connection, 'SEQ_MED_INV_ID', 'MINV');
      const seqIdRes = await connection.execute<{ NEXTVAL: number }>(
        `SELECT SEQ_MED_INV_ID.NEXTVAL AS NEXTVAL FROM DUAL`,
        {},
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      const medInvId = Number(seqIdRes.rows?.[0]?.NEXTVAL || 10001);
      const invoiceDate = payload.invoiceDate ? payload.invoiceDate.slice(0, 10) : new Date().toISOString().slice(0, 10);
      const totalPayable = Math.round((invoiceAmount + taxAmount) * 100) / 100;

      await connection.execute(
        `INSERT INTO T_MEDICAL_VENDOR_INVOICE (
           MED_INV_ID, INVOICE_REF_NO, VENDOR_INVOICE_NO, INVOICE_DATE,
           MED_REQ_ID, REQ_NO, PROP_NO, VENDOR_ID, VENDOR_NAME,
           TESTS_BILLED, INVOICE_AMOUNT, TAX_AMOUNT, APPROVED_AMOUNT, TOTAL_PAYABLE,
           PAYMENT_STAGE, RECEIVED_BY, RECEIVED_ON, IS_ACTIVE, CREATED_BY, CREATED_ON
         ) VALUES (
           :medInvId, :invoiceRefNo, :vendorInvoiceNo, TO_DATE(:invoiceDate, 'YYYY-MM-DD'),
           :medReqId, :reqNo, :propNo, :vendorId, :vendorName,
           :testsBilled, :invoiceAmount, :taxAmount, :invoiceAmount, :totalPayable,
           'INVOICE_RECEIVED', :appUser, SYSDATE, 'Y', :appUser, SYSDATE
         )`,
        {
          medInvId,
          invoiceRefNo,
          vendorInvoiceNo,
          invoiceDate,
          medReqId,
          reqNo,
          propNo,
          vendorId,
          vendorName,
          testsBilled,
          invoiceAmount,
          taxAmount,
          totalPayable,
          appUser
        },
        { autoCommit: true }
      );

      return (await this.getVendorInvoiceByNo(invoiceRefNo))!;
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  async verifyVendorInvoice(
    invoiceRefNo: string,
    payload: { action: 'VERIFY' | 'REJECT'; verificationRemarks: string },
    appUser: string = 'ADMIN'
  ): Promise<MedicalVendorInvoiceRecord> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const cur = await connection.execute<{ PAYMENT_STAGE: string }>(
        `SELECT PAYMENT_STAGE FROM T_MEDICAL_VENDOR_INVOICE WHERE INVOICE_REF_NO = :invoiceRefNo AND IS_ACTIVE = 'Y'`,
        { invoiceRefNo },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      if (!cur.rows || cur.rows.length === 0) throw new Error(`Vendor Invoice '${invoiceRefNo}' not found.`);
      if (cur.rows[0].PAYMENT_STAGE !== 'INVOICE_RECEIVED') {
        throw new Error(`Invoice '${invoiceRefNo}' cannot be verified from '${cur.rows[0].PAYMENT_STAGE}' stage.`);
      }

      const remarks = String(payload.verificationRemarks || '').trim();
      if (!remarks) throw new Error('Verification remarks are required.');

      if (payload.action === 'REJECT') {
        await connection.execute(
          `UPDATE T_MEDICAL_VENDOR_INVOICE
           SET PAYMENT_STAGE = 'REJECTED',
               VERIFIED_BY = :appUser,
               VERIFIED_ON = SYSDATE,
               VERIFICATION_REMARKS = :remarks,
               REJECTION_REASON = :remarks,
               MODIFIED_BY = :appUser,
               MODIFIED_ON = SYSDATE
           WHERE INVOICE_REF_NO = :invoiceRefNo`,
          { appUser, remarks, invoiceRefNo },
          { autoCommit: true }
        );
      } else {
        await connection.execute(
          `UPDATE T_MEDICAL_VENDOR_INVOICE
           SET PAYMENT_STAGE = 'VERIFIED',
               VERIFIED_BY = :appUser,
               VERIFIED_ON = SYSDATE,
               VERIFICATION_REMARKS = :remarks,
               MODIFIED_BY = :appUser,
               MODIFIED_ON = SYSDATE
           WHERE INVOICE_REF_NO = :invoiceRefNo`,
          { appUser, remarks, invoiceRefNo },
          { autoCommit: true }
        );
      }

      return (await this.getVendorInvoiceByNo(invoiceRefNo))!;
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  async approveVendorInvoice(
    invoiceRefNo: string,
    payload: { action: 'APPROVE' | 'REJECT'; approvedAmount?: number; approvalRemarks: string },
    appUser: string = 'ADMIN'
  ): Promise<MedicalVendorInvoiceRecord> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const cur = await connection.execute<{ PAYMENT_STAGE: string; INVOICE_AMOUNT: number; TAX_AMOUNT: number }>(
        `SELECT PAYMENT_STAGE, INVOICE_AMOUNT, TAX_AMOUNT
         FROM T_MEDICAL_VENDOR_INVOICE
         WHERE INVOICE_REF_NO = :invoiceRefNo AND IS_ACTIVE = 'Y'`,
        { invoiceRefNo },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      if (!cur.rows || cur.rows.length === 0) throw new Error(`Vendor Invoice '${invoiceRefNo}' not found.`);
      if (cur.rows[0].PAYMENT_STAGE !== 'VERIFIED') {
        throw new Error(`Invoice '${invoiceRefNo}' must be in 'VERIFIED' stage before approval (currently '${cur.rows[0].PAYMENT_STAGE}').`);
      }

      const remarks = String(payload.approvalRemarks || '').trim();
      if (!remarks) throw new Error('Approval remarks are required.');

      if (payload.action === 'REJECT') {
        await connection.execute(
          `UPDATE T_MEDICAL_VENDOR_INVOICE
           SET PAYMENT_STAGE = 'REJECTED',
               APPROVED_BY = :appUser,
               APPROVED_ON = SYSDATE,
               APPROVAL_REMARKS = :remarks,
               REJECTION_REASON = :remarks,
               MODIFIED_BY = :appUser,
               MODIFIED_ON = SYSDATE
           WHERE INVOICE_REF_NO = :invoiceRefNo`,
          { appUser, remarks, invoiceRefNo },
          { autoCommit: true }
        );
      } else {
        const approvedAmount = Number(payload.approvedAmount ?? cur.rows[0].INVOICE_AMOUNT);
        if (approvedAmount <= 0) throw new Error('Approved Amount must be greater than zero.');
        const totalPayable = Math.round((approvedAmount + Number(cur.rows[0].TAX_AMOUNT || 0)) * 100) / 100;

        await connection.execute(
          `UPDATE T_MEDICAL_VENDOR_INVOICE
           SET PAYMENT_STAGE = 'APPROVED',
               APPROVED_AMOUNT = :approvedAmount,
               TOTAL_PAYABLE = :totalPayable,
               APPROVED_BY = :appUser,
               APPROVED_ON = SYSDATE,
               APPROVAL_REMARKS = :remarks,
               MODIFIED_BY = :appUser,
               MODIFIED_ON = SYSDATE
           WHERE INVOICE_REF_NO = :invoiceRefNo`,
          { approvedAmount, totalPayable, appUser, remarks, invoiceRefNo },
          { autoCommit: true }
        );
      }

      return (await this.getVendorInvoiceByNo(invoiceRefNo))!;
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  async initiateVendorPayment(
    invoiceRefNo: string,
    payload: { paymentMode: string; paymentRefNo?: string; paymentRemarks?: string },
    appUser: string = 'ADMIN'
  ): Promise<MedicalVendorInvoiceRecord> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const cur = await connection.execute<{ PAYMENT_STAGE: string }>(
        `SELECT PAYMENT_STAGE FROM T_MEDICAL_VENDOR_INVOICE WHERE INVOICE_REF_NO = :invoiceRefNo AND IS_ACTIVE = 'Y'`,
        { invoiceRefNo },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      if (!cur.rows || cur.rows.length === 0) throw new Error(`Vendor Invoice '${invoiceRefNo}' not found.`);
      if (cur.rows[0].PAYMENT_STAGE !== 'APPROVED') {
        throw new Error(`Invoice '${invoiceRefNo}' must be in 'APPROVED' stage to initiate payment processing (currently '${cur.rows[0].PAYMENT_STAGE}').`);
      }

      const paymentMode = String(payload.paymentMode || 'BANK_TRANSFER').trim();
      await connection.execute(
        `UPDATE T_MEDICAL_VENDOR_INVOICE
         SET PAYMENT_STAGE = 'PAYMENT_PROCESSING',
             PAYMENT_MODE = :paymentMode,
             PAYMENT_REF_NO = :paymentRefNo,
             PAYMENT_REMARKS = :paymentRemarks,
             PROCESSING_BY = :appUser,
             PROCESSING_ON = SYSDATE,
             MODIFIED_BY = :appUser,
             MODIFIED_ON = SYSDATE
         WHERE INVOICE_REF_NO = :invoiceRefNo`,
        {
          paymentMode,
          paymentRefNo: payload.paymentRefNo?.trim() || null,
          paymentRemarks: payload.paymentRemarks?.trim() || null,
          appUser,
          invoiceRefNo
        },
        { autoCommit: true }
      );

      return (await this.getVendorInvoiceByNo(invoiceRefNo))!;
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  async completeVendorPayment(
    invoiceRefNo: string,
    payload: { paymentRefNo?: string; paymentRemarks?: string },
    appUser: string = 'ADMIN'
  ): Promise<{ invoice: MedicalVendorInvoiceRecord; glVoucherNo: string }> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const cur = await connection.execute<any>(
        `SELECT PAYMENT_STAGE, TOTAL_PAYABLE, VENDOR_NAME, VENDOR_INVOICE_NO, REQ_NO, PROP_NO, PAYMENT_REF_NO
         FROM T_MEDICAL_VENDOR_INVOICE
         WHERE INVOICE_REF_NO = :invoiceRefNo AND IS_ACTIVE = 'Y'`,
        { invoiceRefNo },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      if (!cur.rows || cur.rows.length === 0) throw new Error(`Vendor Invoice '${invoiceRefNo}' not found.`);
      const inv = cur.rows[0];
      if (inv.PAYMENT_STAGE !== 'PAYMENT_PROCESSING') {
        throw new Error(`Invoice '${invoiceRefNo}' must be in 'PAYMENT_PROCESSING' stage to complete payment (currently '${inv.PAYMENT_STAGE}').`);
      }

      const glVoucherNo = await generateRefNo(connection, 'SEQ_VOUCHER_ID', 'MV');
      const amount = Math.round(Number(inv.TOTAL_PAYABLE || 0) * 100) / 100;
      const finalPaymentRef = payload.paymentRefNo?.trim() || inv.PAYMENT_REF_NO || glVoucherNo;

      // Post balanced General Ledger Journal Entries (DR Medical Exam Expense / CR Bank Clearing)
      const insertGlSql = `
        INSERT INTO T_GL_JOURNAL_ENTRY (
          ENTRY_ID, JOURNAL_VOUCHER_NO, VOUCHER_DATE, TXN_SOURCE, SOURCE_REF_NO,
          GL_ACCOUNT_CODE, GL_ACCOUNT_NAME, DR_CR_FLAG, AMOUNT, NARRATION, CREATED_BY, CREATED_ON
        ) VALUES (
          SEQ_VOUCHER_ID.NEXTVAL, :voucherNo, SYSDATE, 'MEDICAL_VENDOR_PAYMENT', :sourceRefNo,
          :glCode, :glName, :drCr, :amount, :narration, :appUser, SYSDATE
        )
      `;

      const narration = `Medical Vendor Payment to ${inv.VENDOR_NAME} (Inv ${inv.VENDOR_INVOICE_NO}${inv.PROP_NO ? `, Prop ${inv.PROP_NO}` : ''})`;

      await connection.execute(
        insertGlSql,
        {
          voucherNo: glVoucherNo,
          sourceRefNo: invoiceRefNo,
          glCode: '5201-MED-EXAM-EXPENSE',
          glName: 'Medical Underwriting Examination Expense',
          drCr: 'D',
          amount,
          narration,
          appUser
        },
        { autoCommit: false }
      );

      await connection.execute(
        insertGlSql,
        {
          voucherNo: glVoucherNo,
          sourceRefNo: invoiceRefNo,
          glCode: '1101-BANK-CLEARING',
          glName: 'Cash / Bank Disbursement Account',
          drCr: 'C',
          amount,
          narration,
          appUser
        },
        { autoCommit: false }
      );

      await connection.execute(
        `UPDATE T_MEDICAL_VENDOR_INVOICE
         SET PAYMENT_STAGE = 'PAYMENT_COMPLETED',
             PAYMENT_REF_NO = :finalPaymentRef,
             PAYMENT_REMARKS = NVL(:paymentRemarks, PAYMENT_REMARKS),
             PAID_BY = :appUser,
             PAID_ON = SYSDATE,
             GL_VOUCHER_NO = :glVoucherNo,
             MODIFIED_BY = :appUser,
             MODIFIED_ON = SYSDATE
         WHERE INVOICE_REF_NO = :invoiceRefNo`,
        {
          finalPaymentRef,
          paymentRemarks: payload.paymentRemarks?.trim() || null,
          appUser,
          glVoucherNo,
          invoiceRefNo
        },
        { autoCommit: false }
      );

      await connection.commit();
      const updated = (await this.getVendorInvoiceByNo(invoiceRefNo))!;
      return { invoice: updated, glVoucherNo };
    } catch (err) {
      if (connection) await connection.rollback();
      throw err;
    } finally {
      if (connection) await releaseConnection(connection);
    }
  }
};

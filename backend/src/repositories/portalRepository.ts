import oracledb from 'oracledb';
import bcrypt from 'bcrypt';
import crypto from 'crypto';
import { getConnection, releaseConnection } from '../config/database';
import { getSystemCurrency } from '../config/currency';
import { emailService } from '../utils/emailService';
import {
  OrgApprovalStatus,
  PartnerType,
  PortalBranchRecord,
  PortalCustomerProfile,
  PortalNotificationRecord,
  PortalOrganizationRecord,
  PortalServiceRequestRecord,
  PortalSupportTicketRecord,
  PortalType
} from '../types/portal';

const BCRYPT_ROUNDS = 10;

export const portalRepository = {
  // ===========================================================================
  // 1. B2C CUSTOMER REGISTRATION, OTP (PKG_PORTAL_SECURITY) & LOGIN
  // ===========================================================================

  async registerB2CCustomer(input: {
    fullName: string;
    email: string;
    mobile?: string;
    password: string;
    dob?: string;
    gender?: string;
    nationalId?: string;
    address?: string;
    countryCode?: string;
  }): Promise<{ customer: PortalCustomerProfile; otpCode: string }> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const email = input.email.trim().toLowerCase();

      const dup = await connection.execute<{ CNT: number }>(
        `SELECT COUNT(1) AS CNT FROM T_PORTAL_CUSTOMER_AUTH WHERE LOWER(EMAIL) = :email`,
        { email },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      if (Number(dup.rows?.[0]?.CNT || 0) > 0) {
        throw new Error(`An account with email '${email}' is already registered.`);
      }

      const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
      const seqRes = await connection.execute<{ NEXTVAL: number }>(
        `SELECT SEQ_PORTAL_CUST_AUTH_ID.NEXTVAL AS NEXTVAL FROM DUAL`,
        {},
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      const custAuthId = Number(seqRes.rows?.[0]?.NEXTVAL || 1);

      await connection.execute(
        `INSERT INTO T_PORTAL_CUSTOMER_AUTH (
           CUST_AUTH_ID, EMAIL, MOBILE, PASSWORD_HASH, FULL_NAME,
           DOB, GENDER, NATIONAL_ID, ADDRESS, COUNTRY_CODE,
           KYC_STATUS, OTP_VERIFIED_YN, STATUS, TENANT_ID, CREATED_BY, CREATED_AT
         ) VALUES (
           :custAuthId, :email, :mobile, :passwordHash, :fullName,
           ${input.dob ? "TO_DATE(:dob, 'YYYY-MM-DD')" : 'NULL'},
           :gender, :nationalId, :address, :countryCode,
           'PENDING', 'N', 'ACTIVE', 'KINS_DEFAULT', 'SELF', SYSDATE
         )`,
        {
          custAuthId,
          email,
          mobile: input.mobile?.trim() || null,
          passwordHash,
          fullName: input.fullName.trim(),
          ...(input.dob ? { dob: input.dob.slice(0, 10) } : {}),
          gender: input.gender || null,
          nationalId: input.nationalId?.trim() || null,
          address: input.address?.trim() || null,
          countryCode: (input.countryCode || 'OM').toUpperCase()
        },
        { autoCommit: false }
      );

      // Link any existing IL policies whose assured email matches this registered customer
      await connection.execute(
        `UPDATE T_POLICY_INFO p
            SET p.CUST_AUTH_ID = :custAuthId
          WHERE p.CUST_AUTH_ID IS NULL
            AND EXISTS (
              SELECT 1 FROM T_POLICY_ASSURED a
               WHERE a.POL_NO = p.POL_NO
                 AND LOWER(TRIM(a.PAS_EMAIL)) = :email
            )`,
        { custAuthId, email },
        { autoCommit: false }
      );

      // Generate 6-digit OTP via Oracle PL/SQL Package PKG_PORTAL_SECURITY
      const otpRes = await connection.execute<{ otpCode: string }>(
        `BEGIN
           PKG_PORTAL_SECURITY.SP_GENERATE_OTP(
             p_channel     => 'EMAIL',
             p_destination => :email,
             p_purpose     => 'REGISTER',
             p_ttl_minutes => 15,
             p_otp_code    => :otpCode
           );
         END;`,
        {
          email,
          otpCode: { dir: oracledb.BIND_OUT, type: oracledb.STRING, maxSize: 12 }
        },
        { autoCommit: false }
      );
      const otpCode = String(otpRes.outBinds?.otpCode || '');

      await connection.execute(
        `INSERT INTO T_PORTAL_NOTIFICATION (
           NOTIF_ID, PORTAL_TYPE, RECIPIENT_ID, CATEGORY, TITLE, MESSAGE, IS_READ_YN, CREATED_BY, CREATED_AT
         ) VALUES (
           SEQ_PORTAL_NOTIF_ID.NEXTVAL, 'B2C', TO_CHAR(:custAuthId), 'SECURITY',
           'Welcome to KINSURE LIFE Customer Portal',
           'Your registration was received. Complete OTP verification and KYC to unlock full online servicing.',
           'N', 'SYSTEM', SYSDATE
         )`,
        { custAuthId },
        { autoCommit: false }
      );

      await connection.commit();
      const customer = await this.getB2CProfileById(custAuthId);
      return { customer: customer!, otpCode };
    } catch (err) {
      if (connection) await connection.rollback();
      throw err;
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  async verifyB2COtp(email: string, otpCode: string, purpose: string = 'REGISTER'): Promise<{ valid: boolean; message: string }> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const normalizedEmail = email.trim().toLowerCase();

      const res = await connection.execute<{ validYn: string; msg: string }>(
        `BEGIN
           PKG_PORTAL_SECURITY.SP_VERIFY_OTP(
             p_destination => :email,
             p_purpose     => :purpose,
             p_otp_code    => :otpCode,
             p_valid_yn    => :validYn,
             p_message     => :msg
           );
         END;`,
        {
          email: normalizedEmail,
          purpose: purpose.toUpperCase(),
          otpCode: otpCode.trim(),
          validYn: { dir: oracledb.BIND_OUT, type: oracledb.STRING, maxSize: 4 },
          msg: { dir: oracledb.BIND_OUT, type: oracledb.STRING, maxSize: 300 }
        },
        { autoCommit: false }
      );

      const valid = res.outBinds?.validYn === 'Y';
      const message = String(res.outBinds?.msg || 'OTP check completed.');

      if (valid) {
        await connection.execute(
          `UPDATE T_PORTAL_CUSTOMER_AUTH
              SET OTP_VERIFIED_YN = 'Y', UPDATED_BY = 'SELF', UPDATED_AT = SYSDATE
            WHERE LOWER(EMAIL) = :email`,
          { email: normalizedEmail },
          { autoCommit: false }
        );
      }

      await connection.commit();
      return { valid, message };
    } catch (err) {
      if (connection) await connection.rollback();
      throw err;
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  async resendB2COtp(email: string, purpose: string = 'REGISTER'): Promise<{ otpCode: string }> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const normalizedEmail = email.trim().toLowerCase();
      const otpRes = await connection.execute<{ otpCode: string }>(
        `BEGIN
           PKG_PORTAL_SECURITY.SP_GENERATE_OTP(
             p_channel     => 'EMAIL',
             p_destination => :email,
             p_purpose     => :purpose,
             p_ttl_minutes => 15,
             p_otp_code    => :otpCode
           );
         END;`,
        {
          email: normalizedEmail,
          purpose: purpose.toUpperCase(),
          otpCode: { dir: oracledb.BIND_OUT, type: oracledb.STRING, maxSize: 12 }
        },
        { autoCommit: true }
      );
      return { otpCode: String(otpRes.outBinds?.otpCode || '') };
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  async authenticateB2CCustomer(email: string, password: string): Promise<PortalCustomerProfile> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const normalizedEmail = email.trim().toLowerCase();
      const res = await connection.execute<any>(
        `SELECT CUST_AUTH_ID, CUST_CODE, EMAIL, MOBILE, PASSWORD_HASH, FULL_NAME,
                TO_CHAR(DOB, 'YYYY-MM-DD') AS DOB, GENDER, NATIONAL_ID, ADDRESS,
                COUNTRY_CODE, KYC_STATUS, OTP_VERIFIED_YN, STATUS, TENANT_ID,
                TO_CHAR(LAST_LOGIN_AT, 'YYYY-MM-DD HH24:MI:SS') AS LAST_LOGIN_AT,
                LOGIN_COUNT, TO_CHAR(CREATED_AT, 'YYYY-MM-DD HH24:MI:SS') AS CREATED_AT
           FROM T_PORTAL_CUSTOMER_AUTH
          WHERE LOWER(EMAIL) = :email`,
        { email: normalizedEmail },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );

      if (!res.rows || res.rows.length === 0) {
        throw new Error('Invalid email or password.');
      }

      const row = res.rows[0];
      if (row.STATUS !== 'ACTIVE') {
        throw new Error('Your customer portal account is currently inactive. Please contact support.');
      }

      const ok = await bcrypt.compare(password, row.PASSWORD_HASH);
      if (!ok) {
        throw new Error('Invalid email or password.');
      }

      if (row.OTP_VERIFIED_YN !== 'Y') {
        throw new Error('OTP_REQUIRED: Please verify your OTP code before signing in.');
      }

      await connection.execute(
        `UPDATE T_PORTAL_CUSTOMER_AUTH
            SET LAST_LOGIN_AT = SYSDATE, LOGIN_COUNT = NVL(LOGIN_COUNT, 0) + 1
          WHERE CUST_AUTH_ID = :id`,
        { id: row.CUST_AUTH_ID },
        { autoCommit: true }
      );

      const { PASSWORD_HASH, ...safe } = row;
      return safe as PortalCustomerProfile;
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  async getB2CProfileById(custAuthId: number): Promise<PortalCustomerProfile | null> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const res = await connection.execute<PortalCustomerProfile>(
        `SELECT CUST_AUTH_ID, CUST_CODE, EMAIL, MOBILE, FULL_NAME,
                TO_CHAR(DOB, 'YYYY-MM-DD') AS DOB, GENDER, NATIONAL_ID, ADDRESS,
                COUNTRY_CODE, KYC_STATUS, OTP_VERIFIED_YN, STATUS, TENANT_ID,
                TO_CHAR(LAST_LOGIN_AT, 'YYYY-MM-DD HH24:MI:SS') AS LAST_LOGIN_AT,
                LOGIN_COUNT, TO_CHAR(CREATED_AT, 'YYYY-MM-DD HH24:MI:SS') AS CREATED_AT
           FROM T_PORTAL_CUSTOMER_AUTH
          WHERE CUST_AUTH_ID = :custAuthId`,
        { custAuthId },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      return res.rows?.[0] || null;
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  async updateB2CProfile(
    custAuthId: number,
    input: { fullName?: string; mobile?: string; dob?: string; gender?: string; nationalId?: string; address?: string; submitKyc?: boolean }
  ): Promise<PortalCustomerProfile> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      await connection.execute(
        `UPDATE T_PORTAL_CUSTOMER_AUTH
            SET FULL_NAME   = NVL(:fullName, FULL_NAME),
                MOBILE      = NVL(:mobile, MOBILE),
                DOB         = ${input.dob ? "TO_DATE(:dob, 'YYYY-MM-DD')" : 'DOB'},
                GENDER      = NVL(:gender, GENDER),
                NATIONAL_ID = NVL(:nationalId, NATIONAL_ID),
                ADDRESS     = NVL(:address, ADDRESS),
                KYC_STATUS  = CASE WHEN :submitKyc = 'Y' AND KYC_STATUS = 'PENDING' THEN 'SUBMITTED' ELSE KYC_STATUS END,
                UPDATED_BY  = 'SELF',
                UPDATED_AT  = SYSDATE
          WHERE CUST_AUTH_ID = :custAuthId`,
        {
          custAuthId,
          fullName: input.fullName?.trim() || null,
          mobile: input.mobile?.trim() || null,
          ...(input.dob ? { dob: input.dob.slice(0, 10) } : {}),
          gender: input.gender || null,
          nationalId: input.nationalId?.trim() || null,
          address: input.address?.trim() || null,
          submitKyc: input.submitKyc ? 'Y' : 'N'
        },
        { autoCommit: true }
      );
      return (await this.getB2CProfileById(custAuthId))!;
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  // ===========================================================================
  // 2. B2C LIVE DASHBOARD & SELF-SERVICE (STRICTLY SCOPED TO CUST_AUTH_ID)
  // ===========================================================================

  async getB2CDashboard(custAuthId: number, email: string) {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const normEmail = (email || '').trim().toLowerCase();

      // Strictly customer-scoped policies (by CUST_AUTH_ID or verified assured email)
      const polRes = await connection.execute<any>(
        `SELECT p.POL_NO, p.PROP_NO, p.POL_STATUS, p.POL_PROD_CODE,
                NVL(pr.PROD_NAME, p.POL_PROD_CODE) AS PROD_NAME,
                p.POL_PLAN_TYPE, p.POL_TERM, p.POL_PREM_PAY_TERM,
                NVL(p.POL_SUM_ASSURED, 0) AS SUM_ASSURED,
                NVL(p.POL_PAIDUP_SA, 0) AS PAIDUP_SA,
                p.POL_PAY_FREQ,
                NVL(p.POL_INSTALLMENT_PREM, NVL(s.PPS_INSTALLMENT_PREM, 0)) AS INSTALLMENT_PREM,
                NVL(p.POL_TOTAL_PREM_PAID, 0) AS TOTAL_PREM_PAID,
                TO_CHAR(p.POL_INCEPTION_DATE, 'YYYY-MM-DD') AS INCEPTION_DATE,
                TO_CHAR(p.POL_MATURITY_DATE, 'YYYY-MM-DD') AS MATURITY_DATE,
                TO_CHAR(
                  NVL(p.POL_NEXT_DUE_DATE,
                    ADD_MONTHS(NVL(p.POL_INCEPTION_DATE, p.POL_DATE),
                      CASE p.POL_PAY_FREQ WHEN 'MONTHLY' THEN 1 WHEN 'QUARTERLY' THEN 3 WHEN 'SEMI_ANNUAL' THEN 6 ELSE 12 END)
                  ),
                  'YYYY-MM-DD'
                ) AS NEXT_DUE_DATE,
                a.PAS_NAME
           FROM T_POLICY_INFO p
           LEFT JOIN T_POLICY_ASSURED a ON a.POL_NO = p.POL_NO
           LEFT JOIN MTBL_PRODUCT pr ON pr.PROD_CODE = p.POL_PROD_CODE
           LEFT JOIN T_POLICY_PREMIUM_SUMMARY s ON s.POL_NO = p.POL_NO
          WHERE p.CUST_AUTH_ID = :custAuthId
             OR (a.PAS_EMAIL IS NOT NULL AND LOWER(TRIM(a.PAS_EMAIL)) = :normEmail)
          ORDER BY p.POL_ID DESC`,
        { custAuthId, normEmail },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      const policies = polRes.rows || [];
      const polNos = policies.map((p: any) => p.POL_NO);

      // Recent payment receipts for these policies
      let recentTransactions: any[] = [];
      let claims: any[] = [];
      if (polNos.length > 0) {
        const inBinds: Record<string, any> = {};
        const placeholders = polNos.map((pn: string, idx: number) => {
          inBinds[`p${idx}`] = pn;
          return `:p${idx}`;
        });
        const recRes = await connection.execute<any>(
          `SELECT RECEIPT_NO, RECEIPT_TYPE, POL_NO,
                  TO_CHAR(RECEIPT_DATE, 'YYYY-MM-DD') AS PAID_DATE,
                  TO_CHAR(DUE_DATE, 'YYYY-MM-DD') AS DUE_DATE,
                  TOTAL_PAID, PAY_MODE, STATUS
             FROM T_POLICY_PREMIUM_RECEIPT
            WHERE POL_NO IN (${placeholders.join(',')})
              AND IS_ACTIVE = 'Y'
            ORDER BY RECEIPT_ID DESC
            FETCH FIRST 10 ROWS ONLY`,
          inBinds,
          { outFormat: oracledb.OUT_FORMAT_OBJECT }
        );
        recentTransactions = recRes.rows || [];

        const clmRes = await connection.execute<any>(
          `SELECT CLAIM_NO, POL_NO, CLAIM_TYPE, CLAIM_STATUS,
                  NVL(CLAIMED_AMOUNT, 0) AS CLAIMED_AMOUNT,
                  TO_CHAR(DATE_OF_INTIMATION, 'YYYY-MM-DD') AS INTIMATION_DATE
             FROM T_CLAIM_MASTER
            WHERE POL_NO IN (${placeholders.join(',')})
            ORDER BY CLAIM_ID DESC`,
          inBinds,
          { outFormat: oracledb.OUT_FORMAT_OBJECT }
        );
        claims = clmRes.rows || [];
      }

      const srRes = await connection.execute<PortalServiceRequestRecord>(
        `SELECT SR_ID, SR_NO, PORTAL_TYPE, CUST_AUTH_ID, ORG_ID, POL_NO, SR_TYPE,
                REQUEST_SUMMARY, STATUS, REVIEW_REMARKS, CREATED_BY,
                TO_CHAR(CREATED_AT, 'YYYY-MM-DD HH24:MI:SS') AS CREATED_AT
           FROM T_PORTAL_SERVICE_REQUEST
          WHERE CUST_AUTH_ID = :custAuthId
          ORDER BY SR_ID DESC`,
        { custAuthId },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      const serviceRequests = srRes.rows || [];

      const notifRes = await connection.execute<PortalNotificationRecord>(
        `SELECT NOTIF_ID, PORTAL_TYPE, RECIPIENT_ID, CATEGORY, TITLE, MESSAGE, REF_NO, IS_READ_YN,
                TO_CHAR(CREATED_AT, 'YYYY-MM-DD HH24:MI:SS') AS CREATED_AT
           FROM T_PORTAL_NOTIFICATION
          WHERE PORTAL_TYPE = 'B2C' AND RECIPIENT_ID = TO_CHAR(:custAuthId)
          ORDER BY NOTIF_ID DESC
          FETCH FIRST 10 ROWS ONLY`,
        { custAuthId },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );

      const activePolicies = policies.filter((p: any) => ['IN_FORCE', 'APPROVED', 'PAID_UP'].includes(p.POL_STATUS));
      const totalPremiumPaid = policies.reduce((s: number, p: any) => s + Number(p.TOTAL_PREM_PAID || 0), 0);
      const totalSumAssured = activePolicies.reduce((s: number, p: any) => s + Number(p.SUM_ASSURED || 0), 0);
      const upcomingDuePolicies = activePolicies
        .filter((p: any) => p.POL_STATUS === 'IN_FORCE' && p.NEXT_DUE_DATE)
        .sort((a: any, b: any) => String(a.NEXT_DUE_DATE).localeCompare(String(b.NEXT_DUE_DATE)));
      const nearestMaturity = activePolicies
        .filter((p: any) => p.MATURITY_DATE)
        .sort((a: any, b: any) => String(a.MATURITY_DATE).localeCompare(String(b.MATURITY_DATE)))[0];

      return {
        kpis: {
          totalActivePolicies: activePolicies.length,
          totalPolicies: policies.length,
          totalPremiumPaid: Math.round(totalPremiumPaid * 100) / 100,
          upcomingPremiumDue: upcomingDuePolicies[0] ? Number(upcomingDuePolicies[0].INSTALLMENT_PREM || 0) : 0,
          upcomingDueDate: upcomingDuePolicies[0]?.NEXT_DUE_DATE || null,
          nearestMaturityDate: nearestMaturity?.MATURITY_DATE || null,
          totalSumAssured: Math.round(totalSumAssured * 100) / 100,
          pendingServiceRequests: serviceRequests.filter(sr => ['SUBMITTED', 'IN_REVIEW'].includes(sr.STATUS)).length,
          activeClaimsCount: claims.length
        },
        policies,
        recentTransactions,
        serviceRequests,
        claims,
        notifications: notifRes.rows || []
      };
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  async getPublicProductCatalogue() {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const res = await connection.execute<any>(
        `SELECT PROD_CODE, PROD_NAME, PROD_TYPE, PROD_SHORT_DESC,
                MIN_AGE, MAX_AGE, MIN_TERM, MAX_TERM, MIN_SA, MAX_SA,
                CURRENCY_CODE, IS_ACTIVE
           FROM MTBL_PRODUCT
          WHERE NVL(IS_ACTIVE, 'Y') = 'Y'
          ORDER BY PROD_CODE ASC`,
        {},
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      return res.rows || [];
    } catch {
      // Fallback if optional columns differ
      const res2 = await connection!.execute<any>(
        `SELECT PROD_CODE, PROD_NAME FROM MTBL_PRODUCT ORDER BY PROD_CODE ASC`,
        {},
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      return res2.rows || [];
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  // ===========================================================================
  // 3. B2B PARTNER ORGANIZATION REGISTRATION, AUTH & DATA-ISOLATED DASHBOARD
  // ===========================================================================

  async registerB2BOrganization(input: {
    orgName: string;
    partnerType: PartnerType;
    licenseNo?: string;
    countryCode?: string;
    currencyCode?: string;
    contactName: string;
    contactEmail: string;
    contactPhone?: string;
    address?: string;
    adminUserId: string;
    adminPassword: string;
  }): Promise<{ organization: PortalOrganizationRecord; userId: string }> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const adminUserId = input.adminUserId.trim().toUpperCase();
      if (adminUserId.length > 20) {
        throw new Error('Partner Admin Login ID must be at most 20 characters.');
      }

      const dupUser = await connection.execute<{ CNT: number }>(
        `SELECT COUNT(1) AS CNT FROM MTBL_USER WHERE UPPER(USER_ID) = :adminUserId`,
        { adminUserId },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      if (Number(dupUser.rows?.[0]?.CNT || 0) > 0) {
        throw new Error(`Login ID '${adminUserId}' is already in use. Please choose another Login ID.`);
      }

      const seqRes = await connection.execute<{ NEXTVAL: number }>(
        `SELECT SEQ_PORTAL_ORG_ID.NEXTVAL AS NEXTVAL FROM DUAL`,
        {},
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      const orgId = Number(seqRes.rows?.[0]?.NEXTVAL || 1);
      const prefix = input.partnerType.slice(0, 3).toUpperCase();
      const orgCode = `ORG-${prefix}-${String(orgId).padStart(4, '0')}`;

      await connection.execute(
        `INSERT INTO T_PORTAL_ORGANIZATION (
           ORG_ID, ORG_CODE, ORG_NAME, PARTNER_TYPE, LICENSE_NO,
           COUNTRY_CODE, CURRENCY_CODE, CONTACT_NAME, CONTACT_EMAIL, CONTACT_PHONE,
           ADDRESS, APPROVAL_STATUS, STATUS, TENANT_ID, CREATED_BY, CREATED_AT
         ) VALUES (
           :orgId, :orgCode, :orgName, :partnerType, :licenseNo,
           :countryCode, :currencyCode, :contactName, :contactEmail, :contactPhone,
           :address, 'PENDING_APPROVAL', 'ACTIVE', 'KINS_DEFAULT', :createdBy, SYSDATE
         )`,
        {
          orgId,
          orgCode,
          orgName: input.orgName.trim(),
          partnerType: input.partnerType,
          licenseNo: input.licenseNo?.trim() || null,
          countryCode: (input.countryCode || 'OM').toUpperCase(),
          currencyCode: (input.currencyCode || (await getSystemCurrency()).code).toUpperCase(),
          contactName: input.contactName.trim(),
          contactEmail: input.contactEmail.trim().toLowerCase(),
          contactPhone: input.contactPhone?.trim() || null,
          address: input.address?.trim() || null,
          createdBy: adminUserId
        },
        { autoCommit: false }
      );

      // Default Head Office Branch
      const brSeq = await connection.execute<{ NEXTVAL: number }>(
        `SELECT SEQ_PORTAL_BRANCH_ID.NEXTVAL AS NEXTVAL FROM DUAL`,
        {},
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      const branchId = Number(brSeq.rows?.[0]?.NEXTVAL || 1);
      await connection.execute(
        `INSERT INTO T_PORTAL_ORG_BRANCH (
           BRANCH_ID, ORG_ID, BRANCH_CODE, BRANCH_NAME, COUNTRY_CODE,
           MANAGER_NAME, PHONE, EMAIL, STATUS, CREATED_BY, CREATED_AT
         ) VALUES (
           :branchId, :orgId, 'HQ-01', 'Head Office', :countryCode,
           :contactName, :contactPhone, :contactEmail, 'ACTIVE', :createdBy, SYSDATE
         )`,
        {
          branchId,
          orgId,
          countryCode: (input.countryCode || 'OM').toUpperCase(),
          contactName: input.contactName.trim(),
          contactPhone: input.contactPhone?.trim() || null,
          contactEmail: input.contactEmail.trim().toLowerCase(),
          createdBy: adminUserId
        },
        { autoCommit: false }
      );

      // Primary Organization Admin User in MTBL_USER (reusing existing user table!)
      const passwordHash = await bcrypt.hash(input.adminPassword, BCRYPT_ROUNDS);
      await connection.execute(
        `INSERT INTO MTBL_USER (
           USER_ID, USER_PASSWORD, USER_NAME, USER_L1_DESC, USER_DISABLE_FLAG,
           USER_LOGIN_COUNT, USER_CREATED_AT, USER_CREATED_BY, USER_GROUP,
           PORTAL_TYPE, ORG_ID, BRANCH_ID, EMAIL, MOBILE, TENANT_ID
         ) VALUES (
           :adminUserId, :passwordHash, :userName, :descText, 'N',
           0, SYSDATE, :createdBy, 'ORG_ADMIN',
           'B2B', :orgId, :branchId, :email, :mobile, 'KINS_DEFAULT'
         )`,
        {
          adminUserId,
          passwordHash,
          userName: input.contactName.trim(),
          descText: `B2B ${input.partnerType} Admin (${orgCode})`,
          createdBy: adminUserId,
          orgId,
          branchId,
          email: input.contactEmail.trim().toLowerCase(),
          mobile: input.contactPhone?.trim() || null
        },
        { autoCommit: false }
      );

      await connection.commit();
      const org = await this.getOrganizationById(orgId);
      return { organization: org!, userId: adminUserId };
    } catch (err) {
      if (connection) await connection.rollback();
      throw err;
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  async authenticateB2BUser(identifier: string, password: string) {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const key = identifier.trim();

      const res = await connection.execute<any>(
        `SELECT u.USER_ID, u.USER_PASSWORD, u.USER_NAME, u.USER_DISABLE_FLAG, u.USER_GROUP,
                u.PORTAL_TYPE, u.ORG_ID, u.BRANCH_ID, u.EMAIL, u.MOBILE, NVL(u.TENANT_ID, 'KINS_DEFAULT') AS TENANT_ID,
                o.ORG_CODE, o.ORG_NAME, o.PARTNER_TYPE, o.APPROVAL_STATUS, o.STATUS AS ORG_STATUS,
                o.INTERMEDIARY_ID, o.COUNTRY_CODE, o.CURRENCY_CODE,
                b.BRANCH_NAME
           FROM MTBL_USER u
          INNER JOIN T_PORTAL_ORGANIZATION o ON o.ORG_ID = u.ORG_ID
           LEFT JOIN T_PORTAL_ORG_BRANCH b ON b.BRANCH_ID = u.BRANCH_ID
          WHERE u.PORTAL_TYPE = 'B2B'
            AND (UPPER(u.USER_ID) = UPPER(:key) OR LOWER(u.EMAIL) = LOWER(:key))`,
        { key },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );

      if (!res.rows || res.rows.length === 0) {
        throw new Error('Invalid B2B partner credentials.');
      }

      const row = res.rows[0];
      if (row.USER_DISABLE_FLAG === 'Y') {
        throw new Error('Your B2B user account is disabled. Contact your organization administrator.');
      }

      const isBcrypt = typeof row.USER_PASSWORD === 'string' && row.USER_PASSWORD.startsWith('$2');
      const ok = isBcrypt
        ? await bcrypt.compare(password, row.USER_PASSWORD)
        : password === row.USER_PASSWORD;

      if (!ok) {
        throw new Error('Invalid B2B partner credentials.');
      }

      if (row.APPROVAL_STATUS !== 'APPROVED') {
        throw new Error(
          `Organization '${row.ORG_NAME}' is currently '${row.APPROVAL_STATUS.replace(/_/g, ' ')}'. Internal Insurance Admin approval is required before signing in.`
        );
      }
      if (row.ORG_STATUS !== 'ACTIVE') {
        throw new Error(`Organization '${row.ORG_NAME}' is not active.`);
      }

      await connection.execute(
        `UPDATE MTBL_USER SET USER_LOGIN_COUNT = NVL(USER_LOGIN_COUNT, 0) + 1 WHERE USER_ID = :targetUserId`,
        { targetUserId: row.USER_ID },
        { autoCommit: true }
      );

      return {
        userId: row.USER_ID,
        userName: row.USER_NAME || row.USER_ID,
        userGroup: row.USER_GROUP || 'ORG_ADMIN',
        email: row.EMAIL,
        mobile: row.MOBILE,
        tenantId: row.TENANT_ID,
        orgId: Number(row.ORG_ID),
        orgCode: row.ORG_CODE,
        orgName: row.ORG_NAME,
        partnerType: row.PARTNER_TYPE as PartnerType,
        branchId: row.BRANCH_ID ? Number(row.BRANCH_ID) : null,
        branchName: row.BRANCH_NAME || 'Head Office',
        intermediaryId: row.INTERMEDIARY_ID ? Number(row.INTERMEDIARY_ID) : null,
        countryCode: row.COUNTRY_CODE,
        currencyCode: row.CURRENCY_CODE
      };
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  async getB2BDashboard(orgId: number) {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const org = await this.getOrganizationById(orgId);
      if (!org) throw new Error('Organization not found.');

      // Policies initiated via B2B portal (ORG_ID) OR initiated in Life Core for this agent/intermediary
      const polRes = await connection.execute<any>(
        `SELECT p.POL_NO, p.PROP_NO, p.POL_STATUS, p.POL_PROD_CODE,
                NVL(pr.PROD_NAME, p.POL_PROD_CODE) AS PROD_NAME,
                NVL(p.POL_SUM_ASSURED, 0) AS SUM_ASSURED,
                NVL(p.POL_INSTALLMENT_PREM, NVL(s.PPS_INSTALLMENT_PREM, 0)) AS INSTALLMENT_PREM,
                NVL(p.POL_TOTAL_PREM_PAID, 0) AS TOTAL_PREM_PAID,
                TO_CHAR(p.POL_INCEPTION_DATE, 'YYYY-MM-DD') AS INCEPTION_DATE,
                TO_CHAR(p.POL_NEXT_DUE_DATE, 'YYYY-MM-DD') AS NEXT_DUE_DATE,
                a.PAS_NAME
           FROM T_POLICY_INFO p
           LEFT JOIN T_POLICY_ASSURED a ON a.POL_NO = p.POL_NO
           LEFT JOIN MTBL_PRODUCT pr ON pr.PROD_CODE = p.POL_PROD_CODE
           LEFT JOIN T_POLICY_PREMIUM_SUMMARY s ON s.POL_NO = p.POL_NO
          WHERE p.ORG_ID = :orgId
             OR EXISTS (
               SELECT 1
                 FROM T_POLICY_AGENCY_COMM pac
                 INNER JOIN T_PORTAL_ORGANIZATION po ON po.ORG_ID = :orgId
                WHERE pac.POL_NO = p.POL_NO
                  AND pac.IS_ACTIVE = 'Y'
                  AND po.INTERMEDIARY_ID IS NOT NULL
                  AND pac.AGENCY_ID = po.INTERMEDIARY_ID
             )
          ORDER BY p.POL_ID DESC`,
        { orgId },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      const policies = polRes.rows || [];

      // Proposals initiated via B2B portal (ORG_ID) OR initiated in Life Core for this agent/intermediary
      const propRes = await connection.execute<any>(
        `SELECT p.PROP_NO, p.PROP_STATUS, p.PROP_PROD_CODE,
                NVL(pr.PROD_NAME, p.PROP_PROD_CODE) AS PROD_NAME,
                NVL(p.PROP_SUM_ASSURED, 0) AS SUM_ASSURED,
                TO_CHAR(p.CREATED_ON, 'YYYY-MM-DD') AS CREATED_ON,
                a.PAS_NAME
           FROM T_PROPOSAL_INFO p
           LEFT JOIN T_PROPOSAL_ASSURED a ON a.PROP_NO = p.PROP_NO
           LEFT JOIN MTBL_PRODUCT pr ON pr.PROD_CODE = p.PROP_PROD_CODE
          WHERE p.ORG_ID = :orgId
             OR EXISTS (
               SELECT 1
                 FROM T_PROPOSAL_COMMISSION pc
                 INNER JOIN T_PORTAL_ORGANIZATION po ON po.ORG_ID = :orgId
                WHERE pc.PROP_NO = p.PROP_NO
                  AND pc.IS_ACTIVE = 'Y'
                  AND po.INTERMEDIARY_ID IS NOT NULL
                  AND pc.AGENCY_ID = po.INTERMEDIARY_ID
             )
          ORDER BY p.PROP_ID DESC`,
        { orgId },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      const proposals = propRes.rows || [];

      // Commissions linked to org's portal policies OR core-system policies written by this agent
      const commRes = await connection.execute<any>(
        `SELECT c.COMM_NO, c.POL_NO, c.PREM_TYPE, c.COMM_STATUS AS STATUS,
                NVL(c.BASE_PREMIUM, 0) AS PREMIUM_AMOUNT,
                NVL(c.TOTAL_COMM_AMOUNT, 0) AS TOTAL_COMM_AMOUNT,
                TO_CHAR(c.CREATED_ON, 'YYYY-MM-DD') AS CALC_DATE
           FROM T_POLICY_AGENCY_COMM c
          WHERE c.IS_ACTIVE = 'Y'
            AND (
              c.POL_NO IN (SELECT POL_NO FROM T_POLICY_INFO WHERE ORG_ID = :orgId)
              OR EXISTS (
                SELECT 1
                  FROM T_PORTAL_ORGANIZATION po
                 WHERE po.ORG_ID = :orgId
                   AND po.INTERMEDIARY_ID IS NOT NULL
                   AND c.AGENCY_ID = po.INTERMEDIARY_ID
              )
            )
          ORDER BY c.POL_COMM_ID DESC
          FETCH FIRST 20 ROWS ONLY`,
        { orgId },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      const commissions = commRes.rows || [];

      // Claims for org's portal & core-system policies
      const clmRes = await connection.execute<any>(
        `SELECT CLAIM_NO, POL_NO, CLAIM_TYPE, CLAIM_STATUS,
                NVL(CLAIMED_AMOUNT, 0) AS CLAIMED_AMOUNT,
                TO_CHAR(DATE_OF_INTIMATION, 'YYYY-MM-DD') AS INTIMATION_DATE
           FROM T_CLAIM_MASTER
          WHERE POL_NO IN (
            SELECT p.POL_NO
              FROM T_POLICY_INFO p
             WHERE p.ORG_ID = :orgId
                OR EXISTS (
                  SELECT 1
                    FROM T_POLICY_AGENCY_COMM pac
                    INNER JOIN T_PORTAL_ORGANIZATION po ON po.ORG_ID = :orgId
                   WHERE pac.POL_NO = p.POL_NO
                     AND pac.IS_ACTIVE = 'Y'
                     AND po.INTERMEDIARY_ID IS NOT NULL
                     AND pac.AGENCY_ID = po.INTERMEDIARY_ID
                )
          )
          ORDER BY CLAIM_ID DESC`,
        { orgId },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      const claims = clmRes.rows || [];

      const branches = await this.getOrgBranches(orgId);
      const users = await this.getOrgUsers(orgId);

      const totalBusinessGenerated = policies.reduce((s: number, p: any) => s + Number(p.SUM_ASSURED || 0), 0);
      const totalPremiumCollected = policies.reduce((s: number, p: any) => s + Number(p.TOTAL_PREM_PAID || 0), 0);
      const commissionPayable = commissions.reduce((s: number, c: any) => s + Number(c.TOTAL_COMM_AMOUNT || 0), 0);
      const renewalBusiness = policies
        .filter((p: any) => p.POL_STATUS === 'IN_FORCE')
        .reduce((s: number, p: any) => s + Number(p.INSTALLMENT_PREM || 0), 0);

      return {
        organization: org,
        kpis: {
          totalBusinessGenerated: Math.round(totalBusinessGenerated * 100) / 100,
          totalPoliciesIssued: policies.length,
          inForcePolicies: policies.filter((p: any) => p.POL_STATUS === 'IN_FORCE').length,
          pendingProposals: proposals.filter((p: any) => ['DRAFT', 'SUBMITTED', 'UNDERWRITING', 'REWORK'].includes(p.PROP_STATUS)).length,
          pendingApprovals: policies.filter((p: any) => p.POL_STATUS === 'PENDING_APPROVAL').length,
          totalPremiumCollected: Math.round(totalPremiumCollected * 100) / 100,
          commissionPayable: Math.round(commissionPayable * 100) / 100,
          renewalBusiness: Math.round(renewalBusiness * 100) / 100,
          totalClaims: claims.length,
          branchCount: branches.length,
          userCount: users.length
        },
        policies,
        proposals,
        commissions,
        claims,
        branches,
        users
      };
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  async getOrgBranches(orgId: number): Promise<PortalBranchRecord[]> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const res = await connection.execute<PortalBranchRecord>(
        `SELECT BRANCH_ID, ORG_ID, BRANCH_CODE, BRANCH_NAME, CITY, COUNTRY_CODE,
                MANAGER_NAME, PHONE, EMAIL, STATUS, CREATED_BY,
                TO_CHAR(CREATED_AT, 'YYYY-MM-DD HH24:MI:SS') AS CREATED_AT
           FROM T_PORTAL_ORG_BRANCH
          WHERE ORG_ID = :orgId
          ORDER BY BRANCH_ID ASC`,
        { orgId },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      return res.rows || [];
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  async createOrgBranch(
    orgId: number,
    input: { branchCode: string; branchName: string; city?: string; countryCode?: string; managerName?: string; phone?: string; email?: string },
    createdBy: string
  ): Promise<PortalBranchRecord> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const seqRes = await connection.execute<{ NEXTVAL: number }>(
        `SELECT SEQ_PORTAL_BRANCH_ID.NEXTVAL AS NEXTVAL FROM DUAL`,
        {},
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      const branchId = Number(seqRes.rows?.[0]?.NEXTVAL || 1);
      await connection.execute(
        `INSERT INTO T_PORTAL_ORG_BRANCH (
           BRANCH_ID, ORG_ID, BRANCH_CODE, BRANCH_NAME, CITY, COUNTRY_CODE,
           MANAGER_NAME, PHONE, EMAIL, STATUS, CREATED_BY, CREATED_AT
         ) VALUES (
           :branchId, :orgId, :branchCode, :branchName, :city, :countryCode,
           :managerName, :phone, :email, 'ACTIVE', :createdBy, SYSDATE
         )`,
        {
          branchId,
          orgId,
          branchCode: input.branchCode.trim().toUpperCase(),
          branchName: input.branchName.trim(),
          city: input.city?.trim() || null,
          countryCode: (input.countryCode || 'OM').toUpperCase(),
          managerName: input.managerName?.trim() || null,
          phone: input.phone?.trim() || null,
          email: input.email?.trim().toLowerCase() || null,
          createdBy: createdBy.substring(0, 40)
        },
        { autoCommit: true }
      );
      const branches = await this.getOrgBranches(orgId);
      return branches.find(b => b.BRANCH_ID === branchId)!;
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  async getOrgUsers(orgId: number) {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const res = await connection.execute<any>(
        `SELECT u.USER_ID, u.USER_NAME, u.USER_GROUP, u.USER_DISABLE_FLAG, u.EMAIL, u.MOBILE,
                u.BRANCH_ID, b.BRANCH_NAME, u.USER_LOGIN_COUNT,
                TO_CHAR(u.USER_CREATED_AT, 'YYYY-MM-DD') AS CREATED_AT
           FROM MTBL_USER u
           LEFT JOIN T_PORTAL_ORG_BRANCH b ON b.BRANCH_ID = u.BRANCH_ID
          WHERE u.PORTAL_TYPE = 'B2B' AND u.ORG_ID = :orgId
          ORDER BY u.USER_ID ASC`,
        { orgId },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      return res.rows || [];
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  async createOrgUser(
    orgId: number,
    input: { userId: string; userName: string; password: string; userGroup?: string; branchId?: number | null; email?: string; mobile?: string },
    createdBy: string
  ) {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const targetUserId = input.userId.trim().toUpperCase();
      if (targetUserId.length > 20) throw new Error('User ID must be at most 20 characters.');

      const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
      await connection.execute(
        `INSERT INTO MTBL_USER (
           USER_ID, USER_PASSWORD, USER_NAME, USER_L1_DESC, USER_DISABLE_FLAG,
           USER_LOGIN_COUNT, USER_CREATED_AT, USER_CREATED_BY, USER_GROUP,
           PORTAL_TYPE, ORG_ID, BRANCH_ID, EMAIL, MOBILE, TENANT_ID
         ) VALUES (
           :targetUserId, :passwordHash, :userName, 'B2B Organization Staff User', 'N',
           0, SYSDATE, :createdBy, :userGroup,
           'B2B', :orgId, :branchId, :email, :mobile, 'KINS_DEFAULT'
         )`,
        {
          targetUserId,
          passwordHash,
          userName: input.userName.trim(),
          createdBy: createdBy.substring(0, 20),
          userGroup: (input.userGroup || 'PRODUCER').toUpperCase(),
          orgId,
          branchId: input.branchId || null,
          email: input.email?.trim().toLowerCase() || null,
          mobile: input.mobile?.trim() || null
        },
        { autoCommit: true }
      );
      const list = await this.getOrgUsers(orgId);
      return list.find((u: any) => u.USER_ID === targetUserId);
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  // ===========================================================================
  // 4. SHARED PORTAL SERVICE REQUESTS & SUPPORT TICKETS (B2C + B2B)
  // ===========================================================================

  async createServiceRequest(input: {
    portalType: PortalType;
    custAuthId?: number;
    orgId?: number;
    polNo: string;
    srType: string;
    requestSummary: string;
    payloadJson?: string;
    createdBy: string;
  }): Promise<PortalServiceRequestRecord> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const seqRes = await connection.execute<{ NEXTVAL: number }>(
        `SELECT SEQ_PORTAL_SR_ID.NEXTVAL AS NEXTVAL FROM DUAL`,
        {},
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      const srId = Number(seqRes.rows?.[0]?.NEXTVAL || 1);
      const d = new Date();
      const ym = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}`;
      const srNo = `SR-${ym}-${String(srId).padStart(5, '0')}`;

      await connection.execute(
        `INSERT INTO T_PORTAL_SERVICE_REQUEST (
           SR_ID, SR_NO, PORTAL_TYPE, CUST_AUTH_ID, ORG_ID, POL_NO, SR_TYPE,
           REQUEST_SUMMARY, PAYLOAD_JSON, STATUS, CREATED_BY, CREATED_AT
         ) VALUES (
           :srId, :srNo, :portalType, :custAuthId, :orgId, :polNo, :srType,
           :summary, :payloadJson, 'SUBMITTED', :createdBy, SYSDATE
         )`,
        {
          srId,
          srNo,
          portalType: input.portalType,
          custAuthId: input.custAuthId || null,
          orgId: input.orgId || null,
          polNo: input.polNo.trim(),
          srType: input.srType.trim().toUpperCase(),
          summary: input.requestSummary.trim(),
          payloadJson: input.payloadJson || null,
          createdBy: input.createdBy.substring(0, 80)
        },
        { autoCommit: true }
      );

      const res = await connection.execute<PortalServiceRequestRecord>(
        `SELECT SR_ID, SR_NO, PORTAL_TYPE, CUST_AUTH_ID, ORG_ID, POL_NO, SR_TYPE,
                REQUEST_SUMMARY, STATUS, REVIEW_REMARKS, CREATED_BY,
                TO_CHAR(CREATED_AT, 'YYYY-MM-DD HH24:MI:SS') AS CREATED_AT
           FROM T_PORTAL_SERVICE_REQUEST WHERE SR_ID = :srId`,
        { srId },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      return res.rows![0];
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  async createSupportTicket(input: {
    portalType: PortalType;
    custAuthId?: number;
    orgId?: number;
    polNo?: string;
    category: string;
    priority?: string;
    subject: string;
    description: string;
    createdBy: string;
  }): Promise<PortalSupportTicketRecord> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const seqRes = await connection.execute<{ NEXTVAL: number }>(
        `SELECT SEQ_PORTAL_TICKET_ID.NEXTVAL AS NEXTVAL FROM DUAL`,
        {},
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      const ticketId = Number(seqRes.rows?.[0]?.NEXTVAL || 1);
      const d = new Date();
      const ym = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}`;
      const ticketNo = `TKT-${ym}-${String(ticketId).padStart(5, '0')}`;

      await connection.execute(
        `INSERT INTO T_PORTAL_SUPPORT_TICKET (
           TICKET_ID, TICKET_NO, PORTAL_TYPE, CUST_AUTH_ID, ORG_ID, POL_NO,
           CATEGORY, PRIORITY, SUBJECT, DESCRIPTION, STATUS, CREATED_BY, CREATED_AT
         ) VALUES (
           :ticketId, :ticketNo, :portalType, :custAuthId, :orgId, :polNo,
           :category, :priority, :subject, :description, 'OPEN', :createdBy, SYSDATE
         )`,
        {
          ticketId,
          ticketNo,
          portalType: input.portalType,
          custAuthId: input.custAuthId || null,
          orgId: input.orgId || null,
          polNo: input.polNo?.trim() || null,
          category: input.category.trim().toUpperCase(),
          priority: (input.priority || 'NORMAL').toUpperCase(),
          subject: input.subject.trim(),
          description: input.description.trim(),
          createdBy: input.createdBy.substring(0, 80)
        },
        { autoCommit: true }
      );

      const res = await connection.execute<PortalSupportTicketRecord>(
        `SELECT TICKET_ID, TICKET_NO, PORTAL_TYPE, CUST_AUTH_ID, ORG_ID, POL_NO,
                CATEGORY, PRIORITY, SUBJECT, DESCRIPTION, STATUS, RESOLUTION, CREATED_BY,
                TO_CHAR(CREATED_AT, 'YYYY-MM-DD HH24:MI:SS') AS CREATED_AT
           FROM T_PORTAL_SUPPORT_TICKET WHERE TICKET_ID = :ticketId`,
        { ticketId },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      return res.rows![0];
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  async getSupportTickets(filter: { custAuthId?: number; orgId?: number }): Promise<PortalSupportTicketRecord[]> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      let sql = `
        SELECT TICKET_ID, TICKET_NO, PORTAL_TYPE, CUST_AUTH_ID, ORG_ID, POL_NO,
               CATEGORY, PRIORITY, SUBJECT, DESCRIPTION, STATUS, RESOLUTION, CREATED_BY,
               TO_CHAR(CREATED_AT, 'YYYY-MM-DD HH24:MI:SS') AS CREATED_AT
          FROM T_PORTAL_SUPPORT_TICKET
         WHERE 1=1
      `;
      const binds: any = {};
      if (filter.custAuthId) {
        sql += ` AND CUST_AUTH_ID = :custAuthId`;
        binds.custAuthId = filter.custAuthId;
      }
      if (filter.orgId) {
        sql += ` AND ORG_ID = :orgId`;
        binds.orgId = filter.orgId;
      }
      sql += ` ORDER BY TICKET_ID DESC`;
      const res = await connection.execute<PortalSupportTicketRecord>(sql, binds, { outFormat: oracledb.OUT_FORMAT_OBJECT });
      return res.rows || [];
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  // ===========================================================================
  // 5. ADMIN GOVERNANCE — B2B PARTNER ORGANIZATIONS APPROVAL
  // ===========================================================================

  async getOrganizationById(orgId: number): Promise<PortalOrganizationRecord | null> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const res = await connection.execute<PortalOrganizationRecord>(
        `SELECT o.ORG_ID, o.ORG_CODE, o.ORG_NAME, o.PARTNER_TYPE, o.LICENSE_NO,
                TO_CHAR(o.LICENSE_EXPIRY, 'YYYY-MM-DD') AS LICENSE_EXPIRY,
                o.TAX_REG_NO, o.COUNTRY_CODE, o.CURRENCY_CODE,
                o.CONTACT_NAME, o.CONTACT_EMAIL, o.CONTACT_PHONE, o.ADDRESS,
                o.INTERMEDIARY_ID, o.APPROVAL_STATUS, o.APPROVED_BY,
                TO_CHAR(o.APPROVED_AT, 'YYYY-MM-DD HH24:MI:SS') AS APPROVED_AT,
                o.APPROVAL_REMARKS, o.STATUS, o.TENANT_ID, o.CREATED_BY,
                TO_CHAR(o.CREATED_AT, 'YYYY-MM-DD HH24:MI:SS') AS CREATED_AT,
                (SELECT COUNT(*) FROM T_PORTAL_ORG_BRANCH b WHERE b.ORG_ID = o.ORG_ID) AS BRANCH_COUNT,
                (SELECT COUNT(*) FROM MTBL_USER u WHERE u.ORG_ID = o.ORG_ID AND u.PORTAL_TYPE = 'B2B') AS USER_COUNT,
                (SELECT COUNT(*) FROM T_POLICY_INFO p WHERE p.ORG_ID = o.ORG_ID) AS POLICY_COUNT
           FROM T_PORTAL_ORGANIZATION o
          WHERE o.ORG_ID = :orgId`,
        { orgId },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      return res.rows?.[0] || null;
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  async getAllOrganizations(status?: string, partnerType?: string, search?: string): Promise<PortalOrganizationRecord[]> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      let sql = `
        SELECT o.ORG_ID, o.ORG_CODE, o.ORG_NAME, o.PARTNER_TYPE, o.LICENSE_NO,
               TO_CHAR(o.LICENSE_EXPIRY, 'YYYY-MM-DD') AS LICENSE_EXPIRY,
               o.TAX_REG_NO, o.COUNTRY_CODE, o.CURRENCY_CODE,
               o.CONTACT_NAME, o.CONTACT_EMAIL, o.CONTACT_PHONE, o.ADDRESS,
               o.INTERMEDIARY_ID, o.APPROVAL_STATUS, o.APPROVED_BY,
               TO_CHAR(o.APPROVED_AT, 'YYYY-MM-DD HH24:MI:SS') AS APPROVED_AT,
               o.APPROVAL_REMARKS, o.STATUS, o.TENANT_ID, o.CREATED_BY,
               TO_CHAR(o.CREATED_AT, 'YYYY-MM-DD HH24:MI:SS') AS CREATED_AT,
               (SELECT COUNT(*) FROM T_PORTAL_ORG_BRANCH b WHERE b.ORG_ID = o.ORG_ID) AS BRANCH_COUNT,
               (SELECT COUNT(*) FROM MTBL_USER u WHERE u.ORG_ID = o.ORG_ID AND u.PORTAL_TYPE = 'B2B') AS USER_COUNT,
               (SELECT COUNT(*) FROM T_POLICY_INFO p WHERE p.ORG_ID = o.ORG_ID) AS POLICY_COUNT
          FROM T_PORTAL_ORGANIZATION o
         WHERE 1=1
      `;
      const binds: any = {};
      if (status && status !== 'ALL') {
        sql += ` AND o.APPROVAL_STATUS = :status`;
        binds.status = status.toUpperCase();
      }
      if (partnerType && partnerType !== 'ALL') {
        sql += ` AND o.PARTNER_TYPE = :partnerType`;
        binds.partnerType = partnerType.toUpperCase();
      }
      if (search && search.trim()) {
        sql += ` AND (UPPER(o.ORG_CODE) LIKE UPPER(:s) OR UPPER(o.ORG_NAME) LIKE UPPER(:s) OR UPPER(o.CONTACT_EMAIL) LIKE UPPER(:s))`;
        binds.s = `%${search.trim()}%`;
      }
      sql += ` ORDER BY o.ORG_ID DESC`;
      const res = await connection.execute<PortalOrganizationRecord>(sql, binds, { outFormat: oracledb.OUT_FORMAT_OBJECT });
      return res.rows || [];
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  async decideOrganization(
    orgId: number,
    decision: OrgApprovalStatus,
    remarks: string | undefined,
    adminUser: string
  ): Promise<PortalOrganizationRecord> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const orgStatus = decision === 'APPROVED' ? 'ACTIVE' : decision === 'SUSPENDED' ? 'SUSPENDED' : 'INACTIVE';
      await connection.execute(
        `UPDATE T_PORTAL_ORGANIZATION
            SET APPROVAL_STATUS  = :decision,
                STATUS           = :orgStatus,
                APPROVED_BY      = :adminUser,
                APPROVED_AT      = SYSDATE,
                APPROVAL_REMARKS = :remarks,
                UPDATED_BY       = :adminUser,
                UPDATED_AT       = SYSDATE
          WHERE ORG_ID = :orgId`,
        {
          orgId,
          decision,
          orgStatus,
          adminUser: adminUser.substring(0, 40),
          remarks: remarks || `Decision ${decision} by ${adminUser}`
        },
        { autoCommit: true }
      );
      const updated = await this.getOrganizationById(orgId);
      if (!updated) throw new Error(`Organization #${orgId} not found.`);
      return updated;
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  /**
   * Auto-provisions a B2C Customer Portal login when a Proposal is converted to Policy
   * and the Policy is Approved, links the policy to the B2C account, updates MTBL_CUSTOMER,
   * and emails the login credentials to the customer's email address.
   */
  async provisionB2CLoginForApprovedPolicy(
    polNo: string,
    appUser: string = 'SYSTEM'
  ): Promise<{
    provisioned: boolean;
    isNewAccount: boolean;
    custAuthId?: number;
    loginEmail?: string;
    emailDeliveryStatus?: 'SENT' | 'QUEUED_LOCAL' | 'FAILED';
    mailId?: number;
    reason?: string;
  }> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();

      // 1. Read policy assured + linked customer master fallback
      const assRes = await connection.execute<any>(
        `SELECT
           a.CUST_CODE,
           a.PAS_NAME,
           TO_CHAR(a.PAS_DOB, 'YYYY-MM-DD') AS PAS_DOB,
           a.PAS_GENDER,
           a.PAS_ID_NO,
           COALESCE(NULLIF(TRIM(a.PAS_MOBILE), ''), c.CUST_MOBILE) AS MOBILE,
           COALESCE(NULLIF(TRIM(a.PAS_EMAIL), ''), c.CUST_EMAIL) AS EMAIL,
           COALESCE(NULLIF(TRIM(a.PAS_ADDRESS), ''), c.CUST_ADDRESS) AS ADDRESS,
           NVL(c.KYC_STATUS, 'VERIFIED') AS KYC_STATUS
         FROM T_POLICY_ASSURED a
         LEFT JOIN MTBL_CUSTOMER c ON UPPER(TRIM(c.CUST_CODE)) = UPPER(TRIM(a.CUST_CODE))
         WHERE a.POL_NO = :polNo AND ROWNUM = 1`,
        { polNo },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );

      const ass = assRes.rows?.[0];
      if (!ass || !ass.EMAIL || !String(ass.EMAIL).includes('@')) {
        return {
          provisioned: false,
          isNewAccount: false,
          reason: 'No valid customer email found on approved policy.'
        };
      }

      const email = String(ass.EMAIL).trim().toLowerCase();
      const fullName = String(ass.PAS_NAME || 'Valued Policyholder').trim();

      // 2. Check if B2C portal account already exists for this email
      const existRes = await connection.execute<{ CUST_AUTH_ID: number }>(
        `SELECT CUST_AUTH_ID FROM T_PORTAL_CUSTOMER_AUTH WHERE LOWER(EMAIL) = :email AND ROWNUM = 1`,
        { email },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );

      let custAuthId: number;
      let isNewAccount = false;
      let tempPassword: string | undefined;

      if (existRes.rows && existRes.rows.length > 0) {
        custAuthId = Number(existRes.rows[0].CUST_AUTH_ID);
      } else {
        isNewAccount = true;
        tempPassword = process.env.B2C_DEFAULT_PASSWORD || 'Portal@123';
        const passwordHash = await bcrypt.hash(tempPassword, BCRYPT_ROUNDS);

        const seqRes = await connection.execute<{ NEXTVAL: number }>(
          `SELECT SEQ_PORTAL_CUST_AUTH_ID.NEXTVAL AS NEXTVAL FROM DUAL`,
          {},
          { outFormat: oracledb.OUT_FORMAT_OBJECT }
        );
        custAuthId = Number(seqRes.rows?.[0]?.NEXTVAL || 1);

        await connection.execute(
          `INSERT INTO T_PORTAL_CUSTOMER_AUTH (
             CUST_AUTH_ID, EMAIL, MOBILE, PASSWORD_HASH, FULL_NAME,
             DOB, GENDER, NATIONAL_ID, ADDRESS, COUNTRY_CODE,
             KYC_STATUS, OTP_VERIFIED_YN, STATUS, TENANT_ID, CREATED_BY, CREATED_AT
           ) VALUES (
             :custAuthId, :email, :mobile, :passwordHash, :fullName,
             ${ass.PAS_DOB ? "TO_DATE(:dob, 'YYYY-MM-DD')" : 'NULL'},
             :gender, :nationalId, :address, 'IN',
             :kycStatus, 'Y', 'ACTIVE', 'KINS_DEFAULT', :createdBy, SYSDATE
           )`,
          {
            custAuthId,
            email,
            mobile: ass.MOBILE ? String(ass.MOBILE).trim().slice(0, 30) : null,
            passwordHash,
            fullName: fullName.slice(0, 150),
            ...(ass.PAS_DOB ? { dob: String(ass.PAS_DOB).slice(0, 10) } : {}),
            gender: ass.PAS_GENDER ? String(ass.PAS_GENDER).slice(0, 1) : null,
            nationalId: ass.PAS_ID_NO ? String(ass.PAS_ID_NO).trim().slice(0, 60) : null,
            address: ass.ADDRESS ? String(ass.ADDRESS).trim().slice(0, 400) : null,
            kycStatus: ass.KYC_STATUS === 'VERIFIED' ? 'VERIFIED' : 'PENDING',
            createdBy: appUser.slice(0, 30)
          },
          { autoCommit: false }
        );
      }

      // 3. Link approved policy (and any other unlinked policies with same email) to B2C CUST_AUTH_ID
      await connection.execute(
        `UPDATE T_POLICY_INFO
            SET CUST_AUTH_ID = :custAuthId
          WHERE POL_NO = :polNo`,
        { custAuthId, polNo },
        { autoCommit: false }
      );

      // 4. Sync portal login info back to MTBL_CUSTOMER (matching by CUST_CODE or email)
      await connection.execute(
        `UPDATE MTBL_CUSTOMER
            SET PORTAL_LOGIN_ID = SUBSTR(:email, 1, 20),
                PORTAL_USER_ID  = SUBSTR(TO_CHAR(:custAuthId), 1, 20)
          WHERE (UPPER(TRIM(CUST_CODE)) = UPPER(TRIM(:custCode)) AND :custCode IS NOT NULL)
             OR LOWER(TRIM(CUST_EMAIL)) = :email`,
        {
          email,
          custAuthId,
          custCode: ass.CUST_CODE || null
        },
        { autoCommit: false }
      );

      // 5. In-portal notification
      await connection.execute(
        `INSERT INTO T_PORTAL_NOTIFICATION (
           NOTIF_ID, PORTAL_TYPE, RECIPIENT_ID, CATEGORY, TITLE, MESSAGE, IS_READ_YN, CREATED_BY, CREATED_AT
         ) VALUES (
           SEQ_PORTAL_NOTIF_ID.NEXTVAL, 'B2C', TO_CHAR(:custAuthId), 'POLICY',
           :title, :msg, 'N', :createdBy, SYSDATE
         )`,
        {
          custAuthId,
          title: `Policy ${polNo} Approved & Active`,
          msg: isNewAccount
            ? `Welcome to KINSURE LIFE! Your policy ${polNo} is now IN FORCE and your B2C portal account is active.`
            : `Your policy ${polNo} has been approved and linked to your B2C Customer Portal.`,
          createdBy: appUser.slice(0, 30)
        },
        { autoCommit: false }
      );

      await connection.commit();

      // 6. Send credentials / activation email to customer email ID (and log in T_EMAIL_OUTBOX)
      const mailRes = await emailService.sendB2CCredentialsEmail({
        toEmail: email,
        customerName: fullName,
        policyNo: polNo,
        tempPassword,
        isNewAccount,
        createdBy: appUser
      });

      return {
        provisioned: true,
        isNewAccount,
        custAuthId,
        loginEmail: email,
        emailDeliveryStatus: mailRes.deliveryStatus,
        mailId: mailRes.mailId
      };
    } catch (err) {
      if (connection) {
        try { await connection.rollback(); } catch { /* ignore */ }
      }
      throw err;
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  /**
   * Auto-provisions a B2B Partner Portal login in MTBL_USER (and ensures an APPROVED/ACTIVE
   * T_PORTAL_ORGANIZATION + Head Office branch) whenever a WRITING_AGENT is saved in Agency Setup.
   */
  async provisionB2BLoginForWritingAgent(
    agent: {
      AGENCY_ID: number;
      AGENCY_CODE: string;
      AGENCY_NAME: string;
      CHANNEL_TYPE?: string;
      PARENT_AGENCY_ID?: number | null;
      PARENT_NAME?: string | null;
      BRANCH_NAME?: string | null;
      LICENSE_NO?: string | null;
      CONTACT_PERSON?: string | null;
      MOBILE?: string | null;
      EMAIL?: string | null;
    },
    appUser: string = 'ADMIN'
  ): Promise<{
    provisioned: boolean;
    isNewAccount: boolean;
    userId?: string;
    loginEmail?: string;
    defaultPassword?: string;
    orgId?: number;
    orgName?: string;
    emailDeliveryStatus?: 'SENT' | 'QUEUED_LOCAL' | 'FAILED';
    mailId?: number;
    reason?: string;
  }> {
    let connection: oracledb.Connection | null = null;
    try {
      const email = String(agent.EMAIL || '').trim().toLowerCase();
      const mobile = String(agent.MOBILE || '').trim();
      const agencyCode = String(agent.AGENCY_CODE || '').trim().toUpperCase();
      const agencyName = String(agent.AGENCY_NAME || agencyCode).trim();

      if (!email || !email.includes('@')) {
        return { provisioned: false, isNewAccount: false, reason: 'Valid Email is required for B2B login provisioning.' };
      }

      connection = await getConnection();

      // 1. Check if B2B user already exists by USER_ID or EMAIL
      const existingRes = await connection.execute<{ USER_ID: string; ORG_ID: number; EMAIL: string }>(
        `SELECT USER_ID, ORG_ID, EMAIL
           FROM MTBL_USER
          WHERE PORTAL_TYPE = 'B2B'
            AND (UPPER(USER_ID) = UPPER(:code) OR LOWER(EMAIL) = :email)
            AND ROWNUM = 1`,
        { code: agencyCode.slice(0, 20), email },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );

      if (existingRes.rows && existingRes.rows.length > 0) {
        const ex = existingRes.rows[0];
        // Keep mobile/email/name synced on existing B2B user
        await connection.execute(
          `UPDATE MTBL_USER
              SET USER_NAME = :userName,
                  EMAIL     = :email,
                  MOBILE    = :mobile
            WHERE USER_ID = :userId`,
          {
            userName: agencyName.slice(0, 100),
            email,
            mobile: mobile.slice(0, 30),
            userId: ex.USER_ID
          },
          { autoCommit: true }
        );
        return {
          provisioned: true,
          isNewAccount: false,
          userId: ex.USER_ID,
          loginEmail: email,
          orgId: Number(ex.ORG_ID)
        };
      }

      // 2. Resolve or auto-create an APPROVED & ACTIVE T_PORTAL_ORGANIZATION
      let orgId: number | null = null;
      let orgName: string = agent.PARENT_NAME || agencyName;
      let branchId: number | null = null;

      const orgLookup = await connection.execute<{ ORG_ID: number; ORG_NAME: string }>(
        `SELECT ORG_ID, ORG_NAME
           FROM T_PORTAL_ORGANIZATION
          WHERE APPROVAL_STATUS = 'APPROVED'
            AND STATUS = 'ACTIVE'
            AND (INTERMEDIARY_ID = :agencyId OR INTERMEDIARY_ID = :parentId)
            AND ROWNUM = 1`,
        {
          agencyId: agent.AGENCY_ID,
          parentId: agent.PARENT_AGENCY_ID || -1
        },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );

      if (orgLookup.rows && orgLookup.rows.length > 0) {
        orgId = Number(orgLookup.rows[0].ORG_ID);
        orgName = orgLookup.rows[0].ORG_NAME;
        const brRes = await connection.execute<{ BRANCH_ID: number }>(
          `SELECT BRANCH_ID FROM T_PORTAL_ORG_BRANCH WHERE ORG_ID = :orgId AND STATUS = 'ACTIVE' AND ROWNUM = 1`,
          { orgId },
          { outFormat: oracledb.OUT_FORMAT_OBJECT }
        );
        branchId = brRes.rows?.[0]?.BRANCH_ID ? Number(brRes.rows[0].BRANCH_ID) : null;
      } else {
        const ch = String(agent.CHANNEL_TYPE || 'AGENCY').toUpperCase();
        const partnerType: PartnerType =
          ch === 'BROKER'
            ? 'BROKER'
            : ch === 'BANCASSURANCE'
            ? 'BANCASSURANCE'
            : ch === 'CORPORATE'
            ? 'CORP_AGENT'
            : 'AGENT';

        const orgSeq = await connection.execute<{ NEXTVAL: number }>(
          `SELECT SEQ_PORTAL_ORG_ID.NEXTVAL AS NEXTVAL FROM DUAL`,
          {},
          { outFormat: oracledb.OUT_FORMAT_OBJECT }
        );
        orgId = Number(orgSeq.rows?.[0]?.NEXTVAL || 1);
        const orgCode = `ORG-${agencyCode.replace(/[^A-Z0-9]/g, '').slice(0, 8)}-${String(orgId).padStart(3, '0')}`;
        const sysCcy = (await getSystemCurrency()).code;

        await connection.execute(
          `INSERT INTO T_PORTAL_ORGANIZATION (
             ORG_ID, ORG_CODE, ORG_NAME, PARTNER_TYPE, LICENSE_NO,
             INTERMEDIARY_ID, COUNTRY_CODE, CURRENCY_CODE,
             CONTACT_NAME, CONTACT_EMAIL, CONTACT_PHONE,
             APPROVAL_STATUS, APPROVED_BY, APPROVED_AT, STATUS, TENANT_ID, CREATED_BY, CREATED_AT
           ) VALUES (
             :orgId, :orgCode, :orgName, :partnerType, :licenseNo,
             :intermediaryId, 'IN', :currencyCode,
             :contactName, :contactEmail, :contactPhone,
             'APPROVED', :appUser, SYSDATE, 'ACTIVE', 'KINS_DEFAULT', :appUser, SYSDATE
           )`,
          {
            orgId,
            orgCode,
            orgName: orgName.slice(0, 150),
            partnerType,
            licenseNo: agent.LICENSE_NO || null,
            intermediaryId: agent.AGENCY_ID,
            currencyCode: sysCcy,
            contactName: (agent.CONTACT_PERSON || agencyName).slice(0, 120),
            contactEmail: email,
            contactPhone: mobile.slice(0, 30),
            appUser: appUser.slice(0, 30)
          },
          { autoCommit: false }
        );

        const brSeq = await connection.execute<{ NEXTVAL: number }>(
          `SELECT SEQ_PORTAL_BRANCH_ID.NEXTVAL AS NEXTVAL FROM DUAL`,
          {},
          { outFormat: oracledb.OUT_FORMAT_OBJECT }
        );
        branchId = Number(brSeq.rows?.[0]?.NEXTVAL || 1);
        await connection.execute(
          `INSERT INTO T_PORTAL_ORG_BRANCH (
             BRANCH_ID, ORG_ID, BRANCH_CODE, BRANCH_NAME, COUNTRY_CODE,
             MANAGER_NAME, PHONE, EMAIL, STATUS, CREATED_BY, CREATED_AT
           ) VALUES (
             :branchId, :orgId, 'HQ-01', :branchName, 'IN',
             :mgrName, :phone, :email, 'ACTIVE', :appUser, SYSDATE
           )`,
          {
            branchId,
            orgId,
            branchName: (agent.BRANCH_NAME || 'Head Office').slice(0, 120),
            mgrName: (agent.CONTACT_PERSON || agencyName).slice(0, 120),
            phone: mobile.slice(0, 30),
            email,
            appUser: appUser.slice(0, 30)
          },
          { autoCommit: false }
        );
      }

      // 3. Ensure unique USER_ID in MTBL_USER (max 20 chars)
      let userId = agencyCode.slice(0, 20);
      const dupUid = await connection.execute<{ CNT: number }>(
        `SELECT COUNT(1) AS CNT FROM MTBL_USER WHERE UPPER(USER_ID) = UPPER(:userId)`,
        { userId },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      if (Number(dupUid.rows?.[0]?.CNT || 0) > 0) {
        userId = `B2B_${String(agent.AGENCY_ID)}`.slice(0, 20);
      }

      const defaultPassword = process.env.B2B_DEFAULT_PASSWORD || 'Portal@123';
      const passwordHash = await bcrypt.hash(defaultPassword, BCRYPT_ROUNDS);

      await connection.execute(
        `INSERT INTO MTBL_USER (
           USER_ID, USER_PASSWORD, USER_NAME, USER_L1_DESC, USER_DISABLE_FLAG,
           USER_LOGIN_COUNT, USER_CREATED_AT, USER_CREATED_BY, USER_GROUP,
           PORTAL_TYPE, ORG_ID, BRANCH_ID, EMAIL, MOBILE, TENANT_ID
         ) VALUES (
           :userId, :passwordHash, :userName, :descText, 'N',
           0, SYSDATE, :appUser, 'AGENT',
           'B2B', :orgId, :branchId, :email, :mobile, 'KINS_DEFAULT'
         )`,
        {
          userId,
          passwordHash,
          userName: agencyName.slice(0, 100),
          descText: `B2B Writing Agent (${agencyCode})`.slice(0, 150),
          appUser: appUser.slice(0, 20),
          orgId,
          branchId,
          email,
          mobile: mobile.slice(0, 30)
        },
        { autoCommit: false }
      );

      await connection.commit();

      const mailRes = await emailService.sendB2BCredentialsEmail({
        toEmail: email,
        agentName: agencyName,
        agencyCode,
        userId,
        tempPassword: defaultPassword,
        orgName,
        createdBy: appUser
      });

      return {
        provisioned: true,
        isNewAccount: true,
        userId,
        loginEmail: email,
        defaultPassword,
        orgId,
        orgName,
        emailDeliveryStatus: mailRes.deliveryStatus,
        mailId: mailRes.mailId
      };
    } catch (err) {
      if (connection) {
        try { await connection.rollback(); } catch { /* ignore */ }
      }
      throw err;
    } finally {
      if (connection) await releaseConnection(connection);
    }
  }
};

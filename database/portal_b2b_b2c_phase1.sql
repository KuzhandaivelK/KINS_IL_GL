-- ============================================================================
-- KINSURE LIFE PLATFORM — Phase 1 B2B & B2C Digital Portal Foundation
-- Target: Oracle Database 19c (Existing Schema: KINS)
-- Idempotent DDL, Sequences, Foreign Keys, Indexes, PL/SQL Package & Seed Data
-- ============================================================================

-- 1. Create Sequences for Portal Tables
DECLARE
  PROCEDURE ensure_seq(p_name VARCHAR2) IS
    v_cnt NUMBER;
  BEGIN
    SELECT COUNT(*) INTO v_cnt FROM USER_SEQUENCES WHERE SEQUENCE_NAME = UPPER(p_name);
    IF v_cnt = 0 THEN
      EXECUTE IMMEDIATE 'CREATE SEQUENCE ' || p_name || ' START WITH 1 INCREMENT BY 1 NOCACHE';
    END IF;
  END;
BEGIN
  ensure_seq('SEQ_PORTAL_ORG_ID');
  ensure_seq('SEQ_PORTAL_BRANCH_ID');
  ensure_seq('SEQ_PORTAL_ORG_PROD_ID');
  ensure_seq('SEQ_PORTAL_CUST_AUTH_ID');
  ensure_seq('SEQ_PORTAL_OTP_ID');
  ensure_seq('SEQ_PORTAL_SR_ID');
  ensure_seq('SEQ_PORTAL_TICKET_ID');
  ensure_seq('SEQ_PORTAL_NOTIF_ID');
END;
/

-- 2. T_PORTAL_ORGANIZATION (B2B Distribution Partner Organizations)
DECLARE
  v_cnt NUMBER;
BEGIN
  SELECT COUNT(*) INTO v_cnt FROM USER_TABLES WHERE TABLE_NAME = 'T_PORTAL_ORGANIZATION';
  IF v_cnt = 0 THEN
    EXECUTE IMMEDIATE '
      CREATE TABLE T_PORTAL_ORGANIZATION (
        ORG_ID           NUMBER PRIMARY KEY,
        ORG_CODE         VARCHAR2(40) NOT NULL UNIQUE,
        ORG_NAME         VARCHAR2(200) NOT NULL,
        PARTNER_TYPE     VARCHAR2(40) NOT NULL,
        LICENSE_NO       VARCHAR2(80),
        LICENSE_EXPIRY   DATE,
        TAX_REG_NO       VARCHAR2(80),
        COUNTRY_CODE     VARCHAR2(10) DEFAULT ''OM'' NOT NULL,
        CURRENCY_CODE    VARCHAR2(10) DEFAULT ''USD'' NOT NULL,
        CONTACT_NAME     VARCHAR2(150),
        CONTACT_EMAIL    VARCHAR2(200) NOT NULL,
        CONTACT_PHONE    VARCHAR2(40),
        ADDRESS          VARCHAR2(500),
        INTERMEDIARY_ID  NUMBER,
        APPROVAL_STATUS  VARCHAR2(30) DEFAULT ''PENDING_APPROVAL'' NOT NULL,
        APPROVED_BY      VARCHAR2(50),
        APPROVED_AT      DATE,
        APPROVAL_REMARKS VARCHAR2(500),
        STATUS           VARCHAR2(20) DEFAULT ''ACTIVE'' NOT NULL,
        TENANT_ID        VARCHAR2(40) DEFAULT ''KINS_DEFAULT'' NOT NULL,
        CREATED_BY       VARCHAR2(50) NOT NULL,
        CREATED_AT       DATE DEFAULT SYSDATE NOT NULL,
        UPDATED_BY       VARCHAR2(50),
        UPDATED_AT       DATE,
        CONSTRAINT CHK_PORG_PARTNER_TYPE CHECK (PARTNER_TYPE IN (
          ''AGENT'', ''BROKER'', ''CORP_AGENT'', ''BANCASSURANCE'',
          ''FIN_ADVISOR'', ''AGGREGATOR'', ''TPA'', ''CORP_POLICYHOLDER''
        )),
        CONSTRAINT CHK_PORG_APPR_STATUS CHECK (APPROVAL_STATUS IN (
          ''PENDING_APPROVAL'', ''APPROVED'', ''REJECTED'', ''SUSPENDED''
        ))
      )
    ';
    EXECUTE IMMEDIATE 'CREATE INDEX IDX_PORG_STATUS ON T_PORTAL_ORGANIZATION(APPROVAL_STATUS, STATUS)';
    EXECUTE IMMEDIATE 'CREATE INDEX IDX_PORG_TENANT ON T_PORTAL_ORGANIZATION(TENANT_ID, PARTNER_TYPE)';
  END IF;
END;
/

-- 3. T_PORTAL_ORG_BRANCH (B2B Organization Branches)
DECLARE
  v_cnt NUMBER;
BEGIN
  SELECT COUNT(*) INTO v_cnt FROM USER_TABLES WHERE TABLE_NAME = 'T_PORTAL_ORG_BRANCH';
  IF v_cnt = 0 THEN
    EXECUTE IMMEDIATE '
      CREATE TABLE T_PORTAL_ORG_BRANCH (
        BRANCH_ID    NUMBER PRIMARY KEY,
        ORG_ID       NUMBER NOT NULL REFERENCES T_PORTAL_ORGANIZATION(ORG_ID),
        BRANCH_CODE  VARCHAR2(40) NOT NULL,
        BRANCH_NAME  VARCHAR2(150) NOT NULL,
        CITY         VARCHAR2(100),
        COUNTRY_CODE VARCHAR2(10) DEFAULT ''OM'',
        MANAGER_NAME VARCHAR2(150),
        PHONE        VARCHAR2(40),
        EMAIL        VARCHAR2(200),
        STATUS       VARCHAR2(20) DEFAULT ''ACTIVE'' NOT NULL,
        CREATED_BY   VARCHAR2(50) NOT NULL,
        CREATED_AT   DATE DEFAULT SYSDATE NOT NULL,
        UPDATED_BY   VARCHAR2(50),
        UPDATED_AT   DATE,
        CONSTRAINT UK_PORG_BRANCH_CODE UNIQUE (ORG_ID, BRANCH_CODE)
      )
    ';
    EXECUTE IMMEDIATE 'CREATE INDEX IDX_PBRANCH_ORG ON T_PORTAL_ORG_BRANCH(ORG_ID)';
  END IF;
END;
/

-- 4. T_PORTAL_ORG_PRODUCT (B2B Product Access Matrix)
DECLARE
  v_cnt NUMBER;
BEGIN
  SELECT COUNT(*) INTO v_cnt FROM USER_TABLES WHERE TABLE_NAME = 'T_PORTAL_ORG_PRODUCT';
  IF v_cnt = 0 THEN
    EXECUTE IMMEDIATE '
      CREATE TABLE T_PORTAL_ORG_PRODUCT (
        ORG_PROD_ID  NUMBER PRIMARY KEY,
        ORG_ID       NUMBER NOT NULL REFERENCES T_PORTAL_ORGANIZATION(ORG_ID),
        PROD_CODE    VARCHAR2(30) NOT NULL,
        CAN_QUOTE_YN CHAR(1) DEFAULT ''Y'' NOT NULL,
        CAN_ISSUE_YN CHAR(1) DEFAULT ''Y'' NOT NULL,
        MAX_SA_LIMIT NUMBER(18,2),
        STATUS       VARCHAR2(20) DEFAULT ''ACTIVE'' NOT NULL,
        CREATED_BY   VARCHAR2(50) NOT NULL,
        CREATED_AT   DATE DEFAULT SYSDATE NOT NULL,
        UPDATED_BY   VARCHAR2(50),
        UPDATED_AT   DATE,
        CONSTRAINT UK_PORG_PROD UNIQUE (ORG_ID, PROD_CODE)
      )
    ';
  END IF;
END;
/

-- 5. T_PORTAL_CUSTOMER_AUTH (B2C Direct Customer Accounts)
DECLARE
  v_cnt NUMBER;
BEGIN
  SELECT COUNT(*) INTO v_cnt FROM USER_TABLES WHERE TABLE_NAME = 'T_PORTAL_CUSTOMER_AUTH';
  IF v_cnt = 0 THEN
    EXECUTE IMMEDIATE '
      CREATE TABLE T_PORTAL_CUSTOMER_AUTH (
        CUST_AUTH_ID    NUMBER PRIMARY KEY,
        CUST_CODE       VARCHAR2(30),
        EMAIL           VARCHAR2(200) NOT NULL UNIQUE,
        MOBILE          VARCHAR2(40),
        PASSWORD_HASH   VARCHAR2(255) NOT NULL,
        FULL_NAME       VARCHAR2(200) NOT NULL,
        DOB             DATE,
        GENDER          VARCHAR2(10),
        NATIONAL_ID     VARCHAR2(60),
        ADDRESS         VARCHAR2(500),
        COUNTRY_CODE    VARCHAR2(10) DEFAULT ''OM'',
        KYC_STATUS      VARCHAR2(30) DEFAULT ''PENDING'' NOT NULL,
        OTP_VERIFIED_YN CHAR(1) DEFAULT ''N'' NOT NULL,
        LAST_LOGIN_AT   DATE,
        LOGIN_COUNT     NUMBER DEFAULT 0 NOT NULL,
        STATUS          VARCHAR2(20) DEFAULT ''ACTIVE'' NOT NULL,
        TENANT_ID       VARCHAR2(40) DEFAULT ''KINS_DEFAULT'' NOT NULL,
        CREATED_BY      VARCHAR2(50) DEFAULT ''SELF'' NOT NULL,
        CREATED_AT      DATE DEFAULT SYSDATE NOT NULL,
        UPDATED_BY      VARCHAR2(50),
        UPDATED_AT      DATE,
        CONSTRAINT CHK_PCUST_KYC CHECK (KYC_STATUS IN (''PENDING'', ''SUBMITTED'', ''VERIFIED'', ''REJECTED'')),
        CONSTRAINT CHK_PCUST_OTP CHECK (OTP_VERIFIED_YN IN (''Y'', ''N''))
      )
    ';
    EXECUTE IMMEDIATE 'CREATE INDEX IDX_PCUST_MOBILE ON T_PORTAL_CUSTOMER_AUTH(MOBILE)';
    EXECUTE IMMEDIATE 'CREATE INDEX IDX_PCUST_CODE ON T_PORTAL_CUSTOMER_AUTH(CUST_CODE)';
  END IF;
END;
/

-- 6. T_PORTAL_OTP (OTP Verification Tokens)
DECLARE
  v_cnt NUMBER;
BEGIN
  SELECT COUNT(*) INTO v_cnt FROM USER_TABLES WHERE TABLE_NAME = 'T_PORTAL_OTP';
  IF v_cnt = 0 THEN
    EXECUTE IMMEDIATE '
      CREATE TABLE T_PORTAL_OTP (
        OTP_ID       NUMBER PRIMARY KEY,
        CHANNEL      VARCHAR2(20) DEFAULT ''EMAIL'' NOT NULL,
        DESTINATION  VARCHAR2(200) NOT NULL,
        PURPOSE      VARCHAR2(30) NOT NULL,
        OTP_CODE     VARCHAR2(12) NOT NULL,
        EXPIRES_AT   DATE NOT NULL,
        ATTEMPTS     NUMBER DEFAULT 0 NOT NULL,
        VERIFIED_YN  CHAR(1) DEFAULT ''N'' NOT NULL,
        VERIFIED_AT  DATE,
        CREATED_BY   VARCHAR2(50) DEFAULT ''SYSTEM'' NOT NULL,
        CREATED_AT   DATE DEFAULT SYSDATE NOT NULL
      )
    ';
    EXECUTE IMMEDIATE 'CREATE INDEX IDX_POTP_DEST ON T_PORTAL_OTP(DESTINATION, PURPOSE, VERIFIED_YN)';
  END IF;
END;
/

-- 7. T_PORTAL_SERVICE_REQUEST (B2C & B2B Policy Servicing / Endorsement Requests)
DECLARE
  v_cnt NUMBER;
BEGIN
  SELECT COUNT(*) INTO v_cnt FROM USER_TABLES WHERE TABLE_NAME = 'T_PORTAL_SERVICE_REQUEST';
  IF v_cnt = 0 THEN
    EXECUTE IMMEDIATE '
      CREATE TABLE T_PORTAL_SERVICE_REQUEST (
        SR_ID            NUMBER PRIMARY KEY,
        SR_NO            VARCHAR2(40) NOT NULL UNIQUE,
        PORTAL_TYPE      VARCHAR2(10) NOT NULL,
        CUST_AUTH_ID     NUMBER REFERENCES T_PORTAL_CUSTOMER_AUTH(CUST_AUTH_ID),
        ORG_ID           NUMBER REFERENCES T_PORTAL_ORGANIZATION(ORG_ID),
        POL_NO           VARCHAR2(50) NOT NULL,
        SR_TYPE          VARCHAR2(40) NOT NULL,
        REQUEST_SUMMARY  VARCHAR2(300) NOT NULL,
        PAYLOAD_JSON     CLOB,
        STATUS           VARCHAR2(30) DEFAULT ''SUBMITTED'' NOT NULL,
        REVIEWED_BY      VARCHAR2(50),
        REVIEWED_AT      DATE,
        REVIEW_REMARKS   VARCHAR2(500),
        CREATED_BY       VARCHAR2(80) NOT NULL,
        CREATED_AT       DATE DEFAULT SYSDATE NOT NULL,
        UPDATED_BY       VARCHAR2(80),
        UPDATED_AT       DATE
      )
    ';
    EXECUTE IMMEDIATE 'CREATE INDEX IDX_PSR_POL ON T_PORTAL_SERVICE_REQUEST(POL_NO, STATUS)';
    EXECUTE IMMEDIATE 'CREATE INDEX IDX_PSR_CUST ON T_PORTAL_SERVICE_REQUEST(CUST_AUTH_ID)';
    EXECUTE IMMEDIATE 'CREATE INDEX IDX_PSR_ORG ON T_PORTAL_SERVICE_REQUEST(ORG_ID)';
  END IF;
END;
/

-- 8. T_PORTAL_SUPPORT_TICKET (Customer Support & Complaints)
DECLARE
  v_cnt NUMBER;
BEGIN
  SELECT COUNT(*) INTO v_cnt FROM USER_TABLES WHERE TABLE_NAME = 'T_PORTAL_SUPPORT_TICKET';
  IF v_cnt = 0 THEN
    EXECUTE IMMEDIATE '
      CREATE TABLE T_PORTAL_SUPPORT_TICKET (
        TICKET_ID      NUMBER PRIMARY KEY,
        TICKET_NO      VARCHAR2(40) NOT NULL UNIQUE,
        PORTAL_TYPE    VARCHAR2(10) DEFAULT ''B2C'' NOT NULL,
        CUST_AUTH_ID   NUMBER REFERENCES T_PORTAL_CUSTOMER_AUTH(CUST_AUTH_ID),
        ORG_ID         NUMBER REFERENCES T_PORTAL_ORGANIZATION(ORG_ID),
        POL_NO         VARCHAR2(50),
        CATEGORY       VARCHAR2(50) NOT NULL,
        PRIORITY       VARCHAR2(20) DEFAULT ''NORMAL'' NOT NULL,
        SUBJECT        VARCHAR2(200) NOT NULL,
        DESCRIPTION    VARCHAR2(2000) NOT NULL,
        STATUS         VARCHAR2(30) DEFAULT ''OPEN'' NOT NULL,
        RESOLUTION     VARCHAR2(1000),
        CREATED_BY     VARCHAR2(80) NOT NULL,
        CREATED_AT     DATE DEFAULT SYSDATE NOT NULL,
        UPDATED_BY     VARCHAR2(80),
        UPDATED_AT     DATE
      )
    ';
  END IF;
END;
/

-- 9. T_PORTAL_NOTIFICATION (Multi-Portal Notification Inbox)
DECLARE
  v_cnt NUMBER;
BEGIN
  SELECT COUNT(*) INTO v_cnt FROM USER_TABLES WHERE TABLE_NAME = 'T_PORTAL_NOTIFICATION';
  IF v_cnt = 0 THEN
    EXECUTE IMMEDIATE '
      CREATE TABLE T_PORTAL_NOTIFICATION (
        NOTIF_ID     NUMBER PRIMARY KEY,
        PORTAL_TYPE  VARCHAR2(10) NOT NULL,
        RECIPIENT_ID VARCHAR2(100) NOT NULL,
        CATEGORY     VARCHAR2(40) DEFAULT ''GENERAL'' NOT NULL,
        TITLE        VARCHAR2(200) NOT NULL,
        MESSAGE      VARCHAR2(1000) NOT NULL,
        REF_NO       VARCHAR2(60),
        IS_READ_YN   CHAR(1) DEFAULT ''N'' NOT NULL,
        CREATED_BY   VARCHAR2(50) DEFAULT ''SYSTEM'' NOT NULL,
        CREATED_AT   DATE DEFAULT SYSDATE NOT NULL
      )
    ';
    EXECUTE IMMEDIATE 'CREATE INDEX IDX_PNOTIF_RECIP ON T_PORTAL_NOTIFICATION(PORTAL_TYPE, RECIPIENT_ID, IS_READ_YN)';
  END IF;
END;
/

-- 10. Safely Extend Existing MTBL_USER, T_PROPOSAL_INFO, T_POLICY_INFO
DECLARE
  v_len NUMBER;
  PROCEDURE add_col_if_missing(p_tbl VARCHAR2, p_col VARCHAR2, p_def VARCHAR2) IS
    v_cnt NUMBER;
  BEGIN
    SELECT COUNT(*) INTO v_cnt FROM USER_TAB_COLUMNS
     WHERE TABLE_NAME = UPPER(p_tbl) AND COLUMN_NAME = UPPER(p_col);
    IF v_cnt = 0 THEN
      EXECUTE IMMEDIATE 'ALTER TABLE ' || p_tbl || ' ADD (' || p_col || ' ' || p_def || ')';
    END IF;
  END;
BEGIN
  -- Widen MTBL_USER.USER_PASSWORD to 255 for bcrypt hashes
  SELECT DATA_LENGTH INTO v_len FROM USER_TAB_COLUMNS
   WHERE TABLE_NAME = 'MTBL_USER' AND COLUMN_NAME = 'USER_PASSWORD';
  IF v_len < 255 THEN
    EXECUTE IMMEDIATE 'ALTER TABLE MTBL_USER MODIFY (USER_PASSWORD VARCHAR2(255))';
  END IF;

  add_col_if_missing('MTBL_USER', 'PORTAL_TYPE', 'VARCHAR2(10) DEFAULT ''ADMIN''');
  add_col_if_missing('MTBL_USER', 'ORG_ID', 'NUMBER');
  add_col_if_missing('MTBL_USER', 'BRANCH_ID', 'NUMBER');
  add_col_if_missing('MTBL_USER', 'EMAIL', 'VARCHAR2(200)');
  add_col_if_missing('MTBL_USER', 'MOBILE', 'VARCHAR2(40)');
  add_col_if_missing('MTBL_USER', 'TENANT_ID', 'VARCHAR2(40) DEFAULT ''KINS_DEFAULT''');

  add_col_if_missing('T_PROPOSAL_INFO', 'SOURCE_CHANNEL', 'VARCHAR2(10) DEFAULT ''ADMIN''');
  add_col_if_missing('T_PROPOSAL_INFO', 'ORG_ID', 'NUMBER');
  add_col_if_missing('T_PROPOSAL_INFO', 'CUST_AUTH_ID', 'NUMBER');

  add_col_if_missing('T_POLICY_INFO', 'SOURCE_CHANNEL', 'VARCHAR2(10) DEFAULT ''ADMIN''');
  add_col_if_missing('T_POLICY_INFO', 'ORG_ID', 'NUMBER');
  add_col_if_missing('T_POLICY_INFO', 'CUST_AUTH_ID', 'NUMBER');
END;
/

-- 11. PL/SQL Package: PKG_PORTAL_SECURITY (OTP Generation & Verification)
CREATE OR REPLACE PACKAGE PKG_PORTAL_SECURITY AS
  PROCEDURE SP_GENERATE_OTP(
    p_channel     IN  VARCHAR2,
    p_destination IN  VARCHAR2,
    p_purpose     IN  VARCHAR2,
    p_ttl_minutes IN  NUMBER DEFAULT 10,
    p_otp_code    OUT VARCHAR2
  );

  PROCEDURE SP_VERIFY_OTP(
    p_destination IN  VARCHAR2,
    p_purpose     IN  VARCHAR2,
    p_otp_code    IN  VARCHAR2,
    p_valid_yn    OUT VARCHAR2,
    p_message     OUT VARCHAR2
  );
END PKG_PORTAL_SECURITY;
/

CREATE OR REPLACE PACKAGE BODY PKG_PORTAL_SECURITY AS
  PROCEDURE SP_GENERATE_OTP(
    p_channel     IN  VARCHAR2,
    p_destination IN  VARCHAR2,
    p_purpose     IN  VARCHAR2,
    p_ttl_minutes IN  NUMBER DEFAULT 10,
    p_otp_code    OUT VARCHAR2
  ) IS
    v_code VARCHAR2(6);
  BEGIN
    -- Generate 6-digit numeric OTP using DBMS_RANDOM
    v_code := LPAD(TO_CHAR(TRUNC(DBMS_RANDOM.VALUE(100000, 999999))), 6, '0');

    -- Invalidate prior unverified OTPs for same destination + purpose
    UPDATE T_PORTAL_OTP
       SET VERIFIED_YN = 'X'
     WHERE UPPER(DESTINATION) = UPPER(TRIM(p_destination))
       AND PURPOSE = UPPER(TRIM(p_purpose))
       AND VERIFIED_YN = 'N';

    INSERT INTO T_PORTAL_OTP (
      OTP_ID, CHANNEL, DESTINATION, PURPOSE, OTP_CODE, EXPIRES_AT, ATTEMPTS, VERIFIED_YN, CREATED_BY, CREATED_AT
    ) VALUES (
      SEQ_PORTAL_OTP_ID.NEXTVAL,
      UPPER(NVL(p_channel, 'EMAIL')),
      LOWER(TRIM(p_destination)),
      UPPER(TRIM(p_purpose)),
      v_code,
      SYSDATE + (NVL(p_ttl_minutes, 10) / 1440),
      0,
      'N',
      'SYSTEM',
      SYSDATE
    );

    p_otp_code := v_code;
  END SP_GENERATE_OTP;

  PROCEDURE SP_VERIFY_OTP(
    p_destination IN  VARCHAR2,
    p_purpose     IN  VARCHAR2,
    p_otp_code    IN  VARCHAR2,
    p_valid_yn    OUT VARCHAR2,
    p_message     OUT VARCHAR2
  ) IS
    v_otp_id   NUMBER;
    v_expected VARCHAR2(12);
    v_expires  DATE;
    v_attempts NUMBER;
  BEGIN
    BEGIN
      SELECT OTP_ID, OTP_CODE, EXPIRES_AT, ATTEMPTS
        INTO v_otp_id, v_expected, v_expires, v_attempts
        FROM (
          SELECT OTP_ID, OTP_CODE, EXPIRES_AT, ATTEMPTS
            FROM T_PORTAL_OTP
           WHERE LOWER(DESTINATION) = LOWER(TRIM(p_destination))
             AND PURPOSE = UPPER(TRIM(p_purpose))
             AND VERIFIED_YN = 'N'
           ORDER BY OTP_ID DESC
        )
       WHERE ROWNUM = 1;
    EXCEPTION
      WHEN NO_DATA_FOUND THEN
        p_valid_yn := 'N';
        p_message := 'No active OTP found. Please request a new verification code.';
        RETURN;
    END;

    IF SYSDATE > v_expires THEN
      p_valid_yn := 'N';
      p_message := 'OTP has expired. Please request a new verification code.';
      RETURN;
    END IF;

    IF v_attempts >= 5 THEN
      p_valid_yn := 'N';
      p_message := 'Maximum OTP verification attempts exceeded. Please request a new code.';
      RETURN;
    END IF;

    IF TRIM(p_otp_code) = TRIM(v_expected) THEN
      UPDATE T_PORTAL_OTP
         SET VERIFIED_YN = 'Y', VERIFIED_AT = SYSDATE
       WHERE OTP_ID = v_otp_id;
      p_valid_yn := 'Y';
      p_message := 'OTP verified successfully.';
    ELSE
      UPDATE T_PORTAL_OTP
         SET ATTEMPTS = ATTEMPTS + 1
       WHERE OTP_ID = v_otp_id;
      p_valid_yn := 'N';
      p_message := 'Invalid OTP code. Please check and try again.';
    END IF;
  END SP_VERIFY_OTP;
END PKG_PORTAL_SECURITY;
/

-- 12. Register 'Partner Organizations' Admin Menu under ADMINISTRATION
DECLARE
  v_cnt NUMBER;
BEGIN
  SELECT COUNT(*) INTO v_cnt FROM MTBL_MENU WHERE MENU_ID = 'PARTNER_ORGS';
  IF v_cnt = 0 THEN
    INSERT INTO MTBL_MENU (
      MENU_ID, MENU_NAME, MENU_PARENT_ID, MENU_SEQ_NO, MENU_PATH, MENU_ICON, IS_ACTIVE, CREATED_BY, CREATED_AT
    ) VALUES (
      'PARTNER_ORGS',
      'Partner Organizations',
      'ADMINISTRATION',
      19,
      '/administration/partner-organizations',
      'Building2',
      'Y',
      'ADMIN',
      SYSDATE
    );
  END IF;
END;
/

-- 13. Seed Clearly-Labeled Sample Demo Data (B2B Organizations, B2B User & B2C Customer)
DECLARE
  v_org1_id NUMBER;
  v_org2_id NUMBER;
  v_org3_id NUMBER;
  v_br1_id  NUMBER;
  v_cust_id NUMBER;
  v_cnt     NUMBER;
  v_hash    VARCHAR2(255) := '$2b$10$H/Yy2QS/MrRnAQgC0D0Dtei67tbKhyazW1PrybcZ2U9k3WszO5LLO'; -- Portal@123
BEGIN
  -- Sample Organization 1: Approved Broker
  SELECT COUNT(*) INTO v_cnt FROM T_PORTAL_ORGANIZATION WHERE ORG_CODE = 'ORG-BRK-001';
  IF v_cnt = 0 THEN
    v_org1_id := SEQ_PORTAL_ORG_ID.NEXTVAL;
    INSERT INTO T_PORTAL_ORGANIZATION (
      ORG_ID, ORG_CODE, ORG_NAME, PARTNER_TYPE, LICENSE_NO, LICENSE_EXPIRY,
      COUNTRY_CODE, CURRENCY_CODE, CONTACT_NAME, CONTACT_EMAIL, CONTACT_PHONE,
      ADDRESS, APPROVAL_STATUS, APPROVED_BY, APPROVED_AT, APPROVAL_REMARKS,
      STATUS, TENANT_ID, CREATED_BY, CREATED_AT
    ) VALUES (
      v_org1_id, 'ORG-BRK-001', 'Al-Amanah Insurance Brokers LLC [Sample]', 'BROKER',
      'LIC-OM-BRK-2026-001', ADD_MONTHS(SYSDATE, 24), 'OM', 'USD',
      'Tariq Al-Lawati', 'broker@alamanah-sample.com', '+968-91234501',
      'CBD Ruwi Financial District, Muscat, Oman', 'APPROVED', 'ADMIN', SYSDATE,
      'Sample pre-approved broker partner for B2B Portal demo', 'ACTIVE', 'KINS_DEFAULT', 'ADMIN', SYSDATE
    );

    v_br1_id := SEQ_PORTAL_BRANCH_ID.NEXTVAL;
    INSERT INTO T_PORTAL_ORG_BRANCH (
      BRANCH_ID, ORG_ID, BRANCH_CODE, BRANCH_NAME, CITY, COUNTRY_CODE, MANAGER_NAME, PHONE, EMAIL, STATUS, CREATED_BY, CREATED_AT
    ) VALUES (
      v_br1_id, v_org1_id, 'HQ-MCT', 'Muscat Main Branch', 'Muscat', 'OM',
      'Tariq Al-Lawati', '+968-91234501', 'muscat@alamanah-sample.com', 'ACTIVE', 'ADMIN', SYSDATE
    );

    -- Link first existing active intermediary if available
    UPDATE T_PORTAL_ORGANIZATION
       SET INTERMEDIARY_ID = (SELECT MIN(INTERMEDIARY_ID) FROM T_COMM_INTERMEDIARY WHERE IS_ACTIVE = 'Y')
     WHERE ORG_ID = v_org1_id;

    -- Assign sample approved policies to this broker for isolated B2B dashboard demo
    UPDATE T_POLICY_INFO
       SET ORG_ID = v_org1_id, SOURCE_CHANNEL = 'B2B'
     WHERE ORG_ID IS NULL AND ROWNUM <= 5;

    UPDATE T_PROPOSAL_INFO
       SET ORG_ID = v_org1_id, SOURCE_CHANNEL = 'B2B'
     WHERE ORG_ID IS NULL AND ROWNUM <= 5;
  ELSE
    SELECT ORG_ID INTO v_org1_id FROM T_PORTAL_ORGANIZATION WHERE ORG_CODE = 'ORG-BRK-001';
    SELECT MIN(BRANCH_ID) INTO v_br1_id FROM T_PORTAL_ORG_BRANCH WHERE ORG_ID = v_org1_id;
  END IF;

  -- Sample Organization 2: Approved Bancassurance Partner
  SELECT COUNT(*) INTO v_cnt FROM T_PORTAL_ORGANIZATION WHERE ORG_CODE = 'ORG-BNC-002';
  IF v_cnt = 0 THEN
    v_org2_id := SEQ_PORTAL_ORG_ID.NEXTVAL;
    INSERT INTO T_PORTAL_ORGANIZATION (
      ORG_ID, ORG_CODE, ORG_NAME, PARTNER_TYPE, LICENSE_NO, LICENSE_EXPIRY,
      COUNTRY_CODE, CURRENCY_CODE, CONTACT_NAME, CONTACT_EMAIL, CONTACT_PHONE,
      ADDRESS, APPROVAL_STATUS, APPROVED_BY, APPROVED_AT, APPROVAL_REMARKS,
      STATUS, TENANT_ID, CREATED_BY, CREATED_AT
    ) VALUES (
      v_org2_id, 'ORG-BNC-002', 'National Gulf Bancassurance [Sample]', 'BANCASSURANCE',
      'LIC-OM-BNC-2026-014', ADD_MONTHS(SYSDATE, 36), 'OM', 'USD',
      'Fatima Al-Balushi', 'banca@ngb-sample.com', '+968-92221100',
      'Al Khuwair Banking Plaza, Muscat, Oman', 'APPROVED', 'ADMIN', SYSDATE,
      'Sample pre-approved bancassurance partner', 'ACTIVE', 'KINS_DEFAULT', 'ADMIN', SYSDATE
    );
  END IF;

  -- Sample Organization 3: Pending Approval Corporate Policyholder
  SELECT COUNT(*) INTO v_cnt FROM T_PORTAL_ORGANIZATION WHERE ORG_CODE = 'ORG-CRP-003';
  IF v_cnt = 0 THEN
    v_org3_id := SEQ_PORTAL_ORG_ID.NEXTVAL;
    INSERT INTO T_PORTAL_ORGANIZATION (
      ORG_ID, ORG_CODE, ORG_NAME, PARTNER_TYPE, LICENSE_NO, LICENSE_EXPIRY,
      COUNTRY_CODE, CURRENCY_CODE, CONTACT_NAME, CONTACT_EMAIL, CONTACT_PHONE,
      ADDRESS, APPROVAL_STATUS, STATUS, TENANT_ID, CREATED_BY, CREATED_AT
    ) VALUES (
      v_org3_id, 'ORG-CRP-003', 'Apex Energy Corporate Group [Sample]', 'CORP_POLICYHOLDER',
      'CR-OM-2026-8812', ADD_MONTHS(SYSDATE, 18), 'OM', 'USD',
      'Salim Al-Harthy', 'hr@apexenergy-sample.com', '+968-93334455',
      'Sohar Industrial Zone, Oman', 'PENDING_APPROVAL', 'ACTIVE', 'KINS_DEFAULT', 'SELF', SYSDATE
    );
  END IF;

  -- Sample B2B Partner Admin User in MTBL_USER (Login: B2B_BROKER1 / Portal@123)
  SELECT COUNT(*) INTO v_cnt FROM MTBL_USER WHERE UPPER(USER_ID) = 'B2B_BROKER1';
  IF v_cnt = 0 THEN
    INSERT INTO MTBL_USER (
      USER_ID, USER_PASSWORD, USER_NAME, USER_L1_DESC, USER_DISABLE_FLAG,
      USER_LOGIN_COUNT, USER_CREATED_AT, USER_CREATED_BY, USER_GROUP,
      PORTAL_TYPE, ORG_ID, BRANCH_ID, EMAIL, MOBILE, TENANT_ID
    ) VALUES (
      'B2B_BROKER1', v_hash, 'Tariq Al-Lawati (Broker Admin)', 'B2B Sample Partner Admin', 'N',
      0, SYSDATE, 'ADMIN', 'ORG_ADMIN',
      'B2B', v_org1_id, v_br1_id, 'broker@alamanah-sample.com', '+968-91234501', 'KINS_DEFAULT'
    );
  END IF;

  -- Sample B2C Customer Account (Login: customer@kinsure.com / Portal@123)
  SELECT COUNT(*) INTO v_cnt FROM T_PORTAL_CUSTOMER_AUTH WHERE LOWER(EMAIL) = 'customer@kinsure.com';
  IF v_cnt = 0 THEN
    v_cust_id := SEQ_PORTAL_CUST_AUTH_ID.NEXTVAL;
    INSERT INTO T_PORTAL_CUSTOMER_AUTH (
      CUST_AUTH_ID, EMAIL, MOBILE, PASSWORD_HASH, FULL_NAME, DOB, GENDER,
      NATIONAL_ID, ADDRESS, COUNTRY_CODE, KYC_STATUS, OTP_VERIFIED_YN,
      STATUS, TENANT_ID, CREATED_BY, CREATED_AT
    ) VALUES (
      v_cust_id, 'customer@kinsure.com', '+968-99001122', v_hash, 'JOHN (Sample Customer)',
      DATE '1990-05-15', 'M', 'OM-90112233', 'Al Qurum Heights, Muscat, Oman', 'OM',
      'VERIFIED', 'Y', 'ACTIVE', 'KINS_DEFAULT', 'ADMIN', SYSDATE
    );

    -- Link POL-20261128-0022 (or newest in-force policy) to this B2C demo customer
    UPDATE T_POLICY_INFO
       SET CUST_AUTH_ID = v_cust_id
     WHERE POL_NO = 'POL-20261128-0022' AND CUST_AUTH_ID IS NULL;

    -- Welcome notification for B2C sample customer
    INSERT INTO T_PORTAL_NOTIFICATION (
      NOTIF_ID, PORTAL_TYPE, RECIPIENT_ID, CATEGORY, TITLE, MESSAGE, REF_NO, IS_READ_YN, CREATED_BY, CREATED_AT
    ) VALUES (
      SEQ_PORTAL_NOTIF_ID.NEXTVAL, 'B2C', TO_CHAR(v_cust_id), 'POLICY',
      'Welcome to KINSURE LIFE Customer Portal',
      'Your verified B2C account is linked to your Individual Life policy. View benefits, pay renewals, or submit servicing requests anytime.',
      'POL-20261128-0022', 'N', 'SYSTEM', SYSDATE
    );
  END IF;
END;
/

COMMIT;

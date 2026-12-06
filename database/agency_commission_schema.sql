-- ============================================================================
-- KINSURE LIFE PLATFORM - AGENCY SETUP & PROPOSAL/POLICY COMMISSION SCHEMA
-- Oracle 19c | Schema: KINS
-- Replaces legacy Commission Management module with:
--   1. Unified Agency / Broker / Partner / Other Distribution Channels & Hierarchy
--   2. Product/Channel Commission Rate Matrix
--   3. Proposal-level & Policy-level Commission Header + Hierarchy Breakdown
--   4. Updated MTBL_MENU (Remove old Commission menus & old Commission Statement,
--      Add Agency Setup + Separate Agent & Policy Commission Statement Reports)
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. SEQUENCES
-- ----------------------------------------------------------------------------
DECLARE
  PROCEDURE ensure_seq(p_name VARCHAR2) IS
    v_cnt NUMBER;
  BEGIN
    SELECT COUNT(1) INTO v_cnt FROM USER_SEQUENCES WHERE SEQUENCE_NAME = UPPER(p_name);
    IF v_cnt = 0 THEN
      EXECUTE IMMEDIATE 'CREATE SEQUENCE ' || p_name || ' START WITH 1 INCREMENT BY 1 NOCACHE NOCYCLE';
    END IF;
  END;
BEGIN
  ensure_seq('SEQ_AGENCY_ID');
  ensure_seq('SEQ_AGENCY_RATE_ID');
  ensure_seq('SEQ_PROP_COMM_ID');
  ensure_seq('SEQ_PROP_COMM_HIER_ID');
  ensure_seq('SEQ_POL_AGY_COMM_ID');
  ensure_seq('SEQ_POL_AGY_COMM_DTL_ID');
END;
/

-- ----------------------------------------------------------------------------
-- 2. TABLES
-- ----------------------------------------------------------------------------
DECLARE
  v_cnt NUMBER;
BEGIN
  -- 2.1 T_AGENCY_MASTER (Agency Hierarchy, Brokers, Partners, Other Channels)
  SELECT COUNT(1) INTO v_cnt FROM USER_TABLES WHERE TABLE_NAME = 'T_AGENCY_MASTER';
  IF v_cnt = 0 THEN
    EXECUTE IMMEDIATE '
      CREATE TABLE T_AGENCY_MASTER (
        AGENCY_ID            NUMBER         PRIMARY KEY,
        AGENCY_CODE          VARCHAR2(30)   NOT NULL UNIQUE,
        AGENCY_NAME          VARCHAR2(150)  NOT NULL,
        CHANNEL_TYPE         VARCHAR2(30)   NOT NULL,
        SUB_CHANNEL          VARCHAR2(50),
        HIERARCHY_LEVEL      VARCHAR2(40)   NOT NULL,
        TIER_ORDER           NUMBER(2)      DEFAULT 4 NOT NULL,
        PARENT_AGENCY_ID     NUMBER,
        BRANCH_NAME          VARCHAR2(100),
        LICENSE_NO           VARCHAR2(60),
        LICENSE_EXPIRY_DATE  DATE,
        CONTACT_PERSON       VARCHAR2(100),
        MOBILE               VARCHAR2(30),
        EMAIL                VARCHAR2(120),
        TAX_ID               VARCHAR2(50),
        BANK_NAME            VARCHAR2(100),
        BANK_ACCOUNT_NO      VARCHAR2(60),
        FY_COMM_PCT          NUMBER(7,4)    DEFAULT 15 NOT NULL,
        RN_COMM_PCT          NUMBER(7,4)    DEFAULT 5  NOT NULL,
        OVERRIDE_FY_PCT      NUMBER(7,4)    DEFAULT 0  NOT NULL,
        OVERRIDE_RN_PCT      NUMBER(7,4)    DEFAULT 0  NOT NULL,
        STATUS               VARCHAR2(20)   DEFAULT ''ACTIVE'' NOT NULL,
        REMARKS              VARCHAR2(500),
        IS_ACTIVE            CHAR(1)        DEFAULT ''Y'' NOT NULL,
        CREATED_BY           VARCHAR2(50)   DEFAULT ''SYSTEM'',
        CREATED_ON           DATE           DEFAULT SYSDATE,
        MODIFIED_BY          VARCHAR2(50),
        MODIFIED_ON          DATE,
        CONSTRAINT FK_AGY_PARENT FOREIGN KEY (PARENT_AGENCY_ID) REFERENCES T_AGENCY_MASTER (AGENCY_ID)
      )';
    EXECUTE IMMEDIATE 'CREATE INDEX IDX_AGY_CHANNEL ON T_AGENCY_MASTER (CHANNEL_TYPE, STATUS)';
    EXECUTE IMMEDIATE 'CREATE INDEX IDX_AGY_PARENT  ON T_AGENCY_MASTER (PARENT_AGENCY_ID)';
  END IF;

  -- 2.2 T_AGENCY_COMM_RATE (Optional Product/Channel/Tier Rate Overrides)
  SELECT COUNT(1) INTO v_cnt FROM USER_TABLES WHERE TABLE_NAME = 'T_AGENCY_COMM_RATE';
  IF v_cnt = 0 THEN
    EXECUTE IMMEDIATE '
      CREATE TABLE T_AGENCY_COMM_RATE (
        RATE_ID              NUMBER         PRIMARY KEY,
        CHANNEL_TYPE         VARCHAR2(30)   NOT NULL,
        PROD_CODE            VARCHAR2(30)   DEFAULT ''ALL'' NOT NULL,
        HIERARCHY_LEVEL      VARCHAR2(40)   NOT NULL,
        FY_COMM_PCT          NUMBER(7,4)    DEFAULT 15 NOT NULL,
        RN_COMM_PCT          NUMBER(7,4)    DEFAULT 5  NOT NULL,
        OVERRIDE_FY_PCT      NUMBER(7,4)    DEFAULT 0  NOT NULL,
        OVERRIDE_RN_PCT      NUMBER(7,4)    DEFAULT 0  NOT NULL,
        EFF_FROM_DATE        DATE           DEFAULT TRUNC(SYSDATE),
        EFF_TO_DATE          DATE,
        REMARKS              VARCHAR2(300),
        IS_ACTIVE            CHAR(1)        DEFAULT ''Y'' NOT NULL,
        CREATED_BY           VARCHAR2(50)   DEFAULT ''SYSTEM'',
        CREATED_ON           DATE           DEFAULT SYSDATE,
        MODIFIED_BY          VARCHAR2(50),
        MODIFIED_ON          DATE
      )';
    EXECUTE IMMEDIATE 'CREATE INDEX IDX_AGY_RATE_LOOKUP ON T_AGENCY_COMM_RATE (CHANNEL_TYPE, PROD_CODE, HIERARCHY_LEVEL)';
  END IF;

  -- 2.3 T_PROPOSAL_COMMISSION (Proposal Step 9 Header)
  SELECT COUNT(1) INTO v_cnt FROM USER_TABLES WHERE TABLE_NAME = 'T_PROPOSAL_COMMISSION';
  IF v_cnt = 0 THEN
    EXECUTE IMMEDIATE '
      CREATE TABLE T_PROPOSAL_COMMISSION (
        PROP_COMM_ID         NUMBER         PRIMARY KEY,
        PROP_NO              VARCHAR2(50)   NOT NULL UNIQUE,
        AGENCY_ID            NUMBER         NOT NULL,
        AGENCY_CODE          VARCHAR2(30)   NOT NULL,
        AGENCY_NAME          VARCHAR2(150)  NOT NULL,
        CHANNEL_TYPE         VARCHAR2(30)   NOT NULL,
        SUB_CHANNEL          VARCHAR2(50),
        PREM_TYPE            VARCHAR2(10)   DEFAULT ''FY'' NOT NULL,
        BASE_PREMIUM         NUMBER(18,2)   DEFAULT 0 NOT NULL,
        DIRECT_COMM_PCT      NUMBER(7,4)    DEFAULT 0 NOT NULL,
        DIRECT_COMM_AMOUNT   NUMBER(18,2)   DEFAULT 0 NOT NULL,
        OVERRIDE_COMM_PCT    NUMBER(7,4)    DEFAULT 0 NOT NULL,
        OVERRIDE_COMM_AMOUNT NUMBER(18,2)   DEFAULT 0 NOT NULL,
        TOTAL_COMM_PCT       NUMBER(7,4)    DEFAULT 0 NOT NULL,
        TOTAL_COMM_AMOUNT    NUMBER(18,2)   DEFAULT 0 NOT NULL,
        REMARKS              VARCHAR2(500),
        IS_ACTIVE            CHAR(1)        DEFAULT ''Y'' NOT NULL,
        CREATED_BY           VARCHAR2(50)   DEFAULT ''SYSTEM'',
        CREATED_ON           DATE           DEFAULT SYSDATE,
        MODIFIED_BY          VARCHAR2(50),
        MODIFIED_ON          DATE,
        CONSTRAINT FK_PROP_COMM_AGY FOREIGN KEY (AGENCY_ID) REFERENCES T_AGENCY_MASTER (AGENCY_ID)
      )';
  END IF;

  -- 2.4 T_PROPOSAL_COMM_HIER (Proposal Step 9 Hierarchy Breakdown)
  SELECT COUNT(1) INTO v_cnt FROM USER_TABLES WHERE TABLE_NAME = 'T_PROPOSAL_COMM_HIER';
  IF v_cnt = 0 THEN
    EXECUTE IMMEDIATE '
      CREATE TABLE T_PROPOSAL_COMM_HIER (
        HIER_LINE_ID         NUMBER         PRIMARY KEY,
        PROP_COMM_ID         NUMBER         NOT NULL,
        PROP_NO              VARCHAR2(50)   NOT NULL,
        AGENCY_ID            NUMBER         NOT NULL,
        AGENCY_CODE          VARCHAR2(30)   NOT NULL,
        AGENCY_NAME          VARCHAR2(150)  NOT NULL,
        CHANNEL_TYPE         VARCHAR2(30)   NOT NULL,
        HIERARCHY_LEVEL      VARCHAR2(40)   NOT NULL,
        TIER_ORDER           NUMBER(2)      DEFAULT 4 NOT NULL,
        IS_OVERRIDE_YN       CHAR(1)        DEFAULT ''N'' NOT NULL,
        PARENT_AGENCY_ID     NUMBER,
        BASE_PREMIUM         NUMBER(18,2)   DEFAULT 0 NOT NULL,
        COMM_PCT             NUMBER(7,4)    DEFAULT 0 NOT NULL,
        COMM_AMOUNT          NUMBER(18,2)   DEFAULT 0 NOT NULL,
        IS_ACTIVE            CHAR(1)        DEFAULT ''Y'' NOT NULL,
        CREATED_BY           VARCHAR2(50)   DEFAULT ''SYSTEM'',
        CREATED_ON           DATE           DEFAULT SYSDATE,
        CONSTRAINT FK_PCH_HDR FOREIGN KEY (PROP_COMM_ID) REFERENCES T_PROPOSAL_COMMISSION (PROP_COMM_ID) ON DELETE CASCADE,
        CONSTRAINT FK_PCH_AGY FOREIGN KEY (AGENCY_ID) REFERENCES T_AGENCY_MASTER (AGENCY_ID)
      )';
    EXECUTE IMMEDIATE 'CREATE INDEX IDX_PCH_PROP ON T_PROPOSAL_COMM_HIER (PROP_NO)';
  END IF;

  -- 2.5 T_POLICY_AGENCY_COMM (Policy Step 9 Header + Reporting Ledger)
  SELECT COUNT(1) INTO v_cnt FROM USER_TABLES WHERE TABLE_NAME = 'T_POLICY_AGENCY_COMM';
  IF v_cnt = 0 THEN
    EXECUTE IMMEDIATE '
      CREATE TABLE T_POLICY_AGENCY_COMM (
        POL_COMM_ID          NUMBER         PRIMARY KEY,
        COMM_NO              VARCHAR2(40)   NOT NULL UNIQUE,
        POL_NO               VARCHAR2(50)   NOT NULL,
        PROP_NO              VARCHAR2(50),
        PROD_CODE            VARCHAR2(30),
        INSURED_NAME         VARCHAR2(150),
        AGENCY_ID            NUMBER         NOT NULL,
        AGENCY_CODE          VARCHAR2(30)   NOT NULL,
        AGENCY_NAME          VARCHAR2(150)  NOT NULL,
        CHANNEL_TYPE         VARCHAR2(30)   NOT NULL,
        SUB_CHANNEL          VARCHAR2(50),
        PREM_TYPE            VARCHAR2(10)   DEFAULT ''FY'' NOT NULL,
        BASE_PREMIUM         NUMBER(18,2)   DEFAULT 0 NOT NULL,
        DIRECT_COMM_PCT      NUMBER(7,4)    DEFAULT 0 NOT NULL,
        DIRECT_COMM_AMOUNT   NUMBER(18,2)   DEFAULT 0 NOT NULL,
        OVERRIDE_COMM_PCT    NUMBER(7,4)    DEFAULT 0 NOT NULL,
        OVERRIDE_COMM_AMOUNT NUMBER(18,2)   DEFAULT 0 NOT NULL,
        TOTAL_COMM_PCT       NUMBER(7,4)    DEFAULT 0 NOT NULL,
        TOTAL_COMM_AMOUNT    NUMBER(18,2)   DEFAULT 0 NOT NULL,
        COMM_STATUS          VARCHAR2(20)   DEFAULT ''CALCULATED'' NOT NULL,
        APPROVED_BY          VARCHAR2(50),
        APPROVED_ON          DATE,
        REMARKS              VARCHAR2(500),
        IS_ACTIVE            CHAR(1)        DEFAULT ''Y'' NOT NULL,
        CREATED_BY           VARCHAR2(50)   DEFAULT ''SYSTEM'',
        CREATED_ON           DATE           DEFAULT SYSDATE,
        MODIFIED_BY          VARCHAR2(50),
        MODIFIED_ON          DATE,
        CONSTRAINT FK_PAC_AGY FOREIGN KEY (AGENCY_ID) REFERENCES T_AGENCY_MASTER (AGENCY_ID)
      )';
    EXECUTE IMMEDIATE 'CREATE INDEX IDX_PAC_POL     ON T_POLICY_AGENCY_COMM (POL_NO, PREM_TYPE)';
    EXECUTE IMMEDIATE 'CREATE INDEX IDX_PAC_CHANNEL ON T_POLICY_AGENCY_COMM (CHANNEL_TYPE, COMM_STATUS)';
  END IF;

  -- 2.6 T_POLICY_AGENCY_COMM_DTL (Policy Step 9 Hierarchy Breakdown + Agent Statement)
  SELECT COUNT(1) INTO v_cnt FROM USER_TABLES WHERE TABLE_NAME = 'T_POLICY_AGENCY_COMM_DTL';
  IF v_cnt = 0 THEN
    EXECUTE IMMEDIATE '
      CREATE TABLE T_POLICY_AGENCY_COMM_DTL (
        POL_COMM_DTL_ID      NUMBER         PRIMARY KEY,
        POL_COMM_ID          NUMBER         NOT NULL,
        COMM_NO              VARCHAR2(40)   NOT NULL,
        POL_NO               VARCHAR2(50)   NOT NULL,
        AGENCY_ID            NUMBER         NOT NULL,
        AGENCY_CODE          VARCHAR2(30)   NOT NULL,
        AGENCY_NAME          VARCHAR2(150)  NOT NULL,
        CHANNEL_TYPE         VARCHAR2(30)   NOT NULL,
        HIERARCHY_LEVEL      VARCHAR2(40)   NOT NULL,
        TIER_ORDER           NUMBER(2)      DEFAULT 4 NOT NULL,
        IS_OVERRIDE_YN       CHAR(1)        DEFAULT ''N'' NOT NULL,
        PARENT_AGENCY_ID     NUMBER,
        BASE_PREMIUM         NUMBER(18,2)   DEFAULT 0 NOT NULL,
        COMM_PCT             NUMBER(7,4)    DEFAULT 0 NOT NULL,
        COMM_AMOUNT          NUMBER(18,2)   DEFAULT 0 NOT NULL,
        PAYOUT_STATUS        VARCHAR2(20)   DEFAULT ''PENDING'' NOT NULL,
        IS_ACTIVE            CHAR(1)        DEFAULT ''Y'' NOT NULL,
        CREATED_BY           VARCHAR2(50)   DEFAULT ''SYSTEM'',
        CREATED_ON           DATE           DEFAULT SYSDATE,
        CONSTRAINT FK_PACD_HDR FOREIGN KEY (POL_COMM_ID) REFERENCES T_POLICY_AGENCY_COMM (POL_COMM_ID) ON DELETE CASCADE,
        CONSTRAINT FK_PACD_AGY FOREIGN KEY (AGENCY_ID) REFERENCES T_AGENCY_MASTER (AGENCY_ID)
      )';
    EXECUTE IMMEDIATE 'CREATE INDEX IDX_PACD_POL ON T_POLICY_AGENCY_COMM_DTL (POL_NO)';
    EXECUTE IMMEDIATE 'CREATE INDEX IDX_PACD_AGY ON T_POLICY_AGENCY_COMM_DTL (AGENCY_ID, IS_ACTIVE)';
  END IF;
END;
/

-- ----------------------------------------------------------------------------
-- 3. SEED SAMPLE AGENCY HIERARCHY, BROKERS, PARTNERS & OTHER CHANNELS
-- ----------------------------------------------------------------------------
DECLARE
  v_cnt NUMBER;
  v_rd_id  NUMBER;
  v_bm_id  NUMBER;
  v_um_id  NUMBER;
  v_brk_id NUMBER;
  v_ptr_id NUMBER;
BEGIN
  SELECT COUNT(1) INTO v_cnt FROM T_AGENCY_MASTER;
  IF v_cnt = 0 THEN
    -- AGENCY 4-Tier Hierarchy
    SELECT SEQ_AGENCY_ID.NEXTVAL INTO v_rd_id FROM DUAL;
    INSERT INTO T_AGENCY_MASTER (
      AGENCY_ID, AGENCY_CODE, AGENCY_NAME, CHANNEL_TYPE, SUB_CHANNEL, HIERARCHY_LEVEL, TIER_ORDER,
      PARENT_AGENCY_ID, BRANCH_NAME, LICENSE_NO, LICENSE_EXPIRY_DATE, CONTACT_PERSON, MOBILE, EMAIL,
      FY_COMM_PCT, RN_COMM_PCT, OVERRIDE_FY_PCT, OVERRIDE_RN_PCT, STATUS, REMARKS
    ) VALUES (
      v_rd_id, 'AGY-RD-001', 'Gulf Life Regional Agency Directorate [Sample]', 'AGENCY', 'TIED_AGENCY',
      'REGIONAL_DIRECTOR', 1, NULL, 'Head Office - Muscat', 'LIC-AGY-RD-001', ADD_MONTHS(SYSDATE, 24),
      'Tariq Al-Harthy', '+968-9100-1001', 'rd@kinsure-agency.com',
      0, 0, 2.0, 0.5, 'ACTIVE', 'Top-tier Regional Director receiving hierarchy override'
    );

    SELECT SEQ_AGENCY_ID.NEXTVAL INTO v_bm_id FROM DUAL;
    INSERT INTO T_AGENCY_MASTER (
      AGENCY_ID, AGENCY_CODE, AGENCY_NAME, CHANNEL_TYPE, SUB_CHANNEL, HIERARCHY_LEVEL, TIER_ORDER,
      PARENT_AGENCY_ID, BRANCH_NAME, LICENSE_NO, LICENSE_EXPIRY_DATE, CONTACT_PERSON, MOBILE, EMAIL,
      FY_COMM_PCT, RN_COMM_PCT, OVERRIDE_FY_PCT, OVERRIDE_RN_PCT, STATUS, REMARKS
    ) VALUES (
      v_bm_id, 'AGY-BM-001', 'Muscat Central Agency Branch [Sample]', 'AGENCY', 'TIED_AGENCY',
      'BRANCH_MANAGER', 2, v_rd_id, 'Muscat Central', 'LIC-AGY-BM-001', ADD_MONTHS(SYSDATE, 24),
      'Fatima Al-Balushi', '+968-9100-1002', 'bm.muscat@kinsure-agency.com',
      0, 0, 3.0, 1.0, 'ACTIVE', 'Branch Manager reporting to Regional Director'
    );

    SELECT SEQ_AGENCY_ID.NEXTVAL INTO v_um_id FROM DUAL;
    INSERT INTO T_AGENCY_MASTER (
      AGENCY_ID, AGENCY_CODE, AGENCY_NAME, CHANNEL_TYPE, SUB_CHANNEL, HIERARCHY_LEVEL, TIER_ORDER,
      PARENT_AGENCY_ID, BRANCH_NAME, LICENSE_NO, LICENSE_EXPIRY_DATE, CONTACT_PERSON, MOBILE, EMAIL,
      FY_COMM_PCT, RN_COMM_PCT, OVERRIDE_FY_PCT, OVERRIDE_RN_PCT, STATUS, REMARKS
    ) VALUES (
      v_um_id, 'AGY-UM-001', 'Alpha Protection Unit [Sample]', 'AGENCY', 'TIED_AGENCY',
      'UNIT_MANAGER', 3, v_bm_id, 'Muscat Central', 'LIC-AGY-UM-001', ADD_MONTHS(SYSDATE, 24),
      'Salim Al-Kindi', '+968-9100-1003', 'um.alpha@kinsure-agency.com',
      15.0, 4.0, 5.0, 1.5, 'ACTIVE', 'Unit Manager supervising field writing agents'
    );

    INSERT INTO T_AGENCY_MASTER (
      AGENCY_ID, AGENCY_CODE, AGENCY_NAME, CHANNEL_TYPE, SUB_CHANNEL, HIERARCHY_LEVEL, TIER_ORDER,
      PARENT_AGENCY_ID, BRANCH_NAME, LICENSE_NO, LICENSE_EXPIRY_DATE, CONTACT_PERSON, MOBILE, EMAIL,
      FY_COMM_PCT, RN_COMM_PCT, OVERRIDE_FY_PCT, OVERRIDE_RN_PCT, STATUS, REMARKS
    ) VALUES (
      SEQ_AGENCY_ID.NEXTVAL, 'AGY-AGT-001', 'Ahmed Al-Lawati (Writing Agent) [Sample]', 'AGENCY', 'TIED_AGENCY',
      'WRITING_AGENT', 4, v_um_id, 'Muscat Central', 'LIC-AGT-1001', ADD_MONTHS(SYSDATE, 18),
      'Ahmed Al-Lawati', '+968-9100-1004', 'ahmed.agent@kinsure-agency.com',
      20.0, 5.0, 0, 0, 'ACTIVE', 'Individual Life Writing Agent under Alpha Unit'
    );

    INSERT INTO T_AGENCY_MASTER (
      AGENCY_ID, AGENCY_CODE, AGENCY_NAME, CHANNEL_TYPE, SUB_CHANNEL, HIERARCHY_LEVEL, TIER_ORDER,
      PARENT_AGENCY_ID, BRANCH_NAME, LICENSE_NO, LICENSE_EXPIRY_DATE, CONTACT_PERSON, MOBILE, EMAIL,
      FY_COMM_PCT, RN_COMM_PCT, OVERRIDE_FY_PCT, OVERRIDE_RN_PCT, STATUS, REMARKS
    ) VALUES (
      SEQ_AGENCY_ID.NEXTVAL, 'AGY-AGT-002', 'Mariam Al-Siyabi (Senior Agent) [Sample]', 'AGENCY', 'TIED_AGENCY',
      'SENIOR_AGENT', 4, v_um_id, 'Muscat Central', 'LIC-AGT-1002', ADD_MONTHS(SYSDATE, 18),
      'Mariam Al-Siyabi', '+968-9100-1005', 'mariam.agent@kinsure-agency.com',
      22.0, 6.0, 0, 0, 'ACTIVE', 'Senior Individual Life Producer under Alpha Unit'
    );

    -- BROKER 2-Tier Hierarchy
    SELECT SEQ_AGENCY_ID.NEXTVAL INTO v_brk_id FROM DUAL;
    INSERT INTO T_AGENCY_MASTER (
      AGENCY_ID, AGENCY_CODE, AGENCY_NAME, CHANNEL_TYPE, SUB_CHANNEL, HIERARCHY_LEVEL, TIER_ORDER,
      PARENT_AGENCY_ID, BRANCH_NAME, LICENSE_NO, LICENSE_EXPIRY_DATE, CONTACT_PERSON, MOBILE, EMAIL,
      FY_COMM_PCT, RN_COMM_PCT, OVERRIDE_FY_PCT, OVERRIDE_RN_PCT, STATUS, REMARKS
    ) VALUES (
      v_brk_id, 'BRK-HQ-001', 'Al-Amanah Insurance Brokers LLC [Sample]', 'BROKER', 'CORPORATE_BROKER',
      'PRINCIPAL_BROKER', 1, NULL, 'Ruwi Financial District', 'CMA-BRK-2026-01', ADD_MONTHS(SYSDATE, 24),
      'Hassan Al-Zadjali', '+968-9200-2001', 'brokers@alamanah.om',
      18.0, 5.0, 4.0, 1.0, 'ACTIVE', 'Licensed Principal Insurance Brokerage'
    );

    INSERT INTO T_AGENCY_MASTER (
      AGENCY_ID, AGENCY_CODE, AGENCY_NAME, CHANNEL_TYPE, SUB_CHANNEL, HIERARCHY_LEVEL, TIER_ORDER,
      PARENT_AGENCY_ID, BRANCH_NAME, LICENSE_NO, LICENSE_EXPIRY_DATE, CONTACT_PERSON, MOBILE, EMAIL,
      FY_COMM_PCT, RN_COMM_PCT, OVERRIDE_FY_PCT, OVERRIDE_RN_PCT, STATUS, REMARKS
    ) VALUES (
      SEQ_AGENCY_ID.NEXTVAL, 'BRK-SUB-001', 'Nasser Al-Farsi (Broker Producer) [Sample]', 'BROKER', 'RETAIL_BROKER',
      'SUB_BROKER', 4, v_brk_id, 'Ruwi Financial District', 'CMA-SUB-2026-11', ADD_MONTHS(SYSDATE, 18),
      'Nasser Al-Farsi', '+968-9200-2002', 'nasser@alamanah.om',
      14.0, 4.0, 0, 0, 'ACTIVE', 'Sub-Broker reporting to Al-Amanah Insurance Brokers'
    );

    -- PARTNER (Bancassurance & Corporate Agent)
    SELECT SEQ_AGENCY_ID.NEXTVAL INTO v_ptr_id FROM DUAL;
    INSERT INTO T_AGENCY_MASTER (
      AGENCY_ID, AGENCY_CODE, AGENCY_NAME, CHANNEL_TYPE, SUB_CHANNEL, HIERARCHY_LEVEL, TIER_ORDER,
      PARENT_AGENCY_ID, BRANCH_NAME, LICENSE_NO, LICENSE_EXPIRY_DATE, CONTACT_PERSON, MOBILE, EMAIL,
      FY_COMM_PCT, RN_COMM_PCT, OVERRIDE_FY_PCT, OVERRIDE_RN_PCT, STATUS, REMARKS
    ) VALUES (
      v_ptr_id, 'PTR-BNK-001', 'National Gulf Bank — Bancassurance Desk [Sample]', 'PARTNER', 'BANCASSURANCE',
      'PARTNER_HEAD', 1, NULL, 'Muscat Banking Hub', 'BANCA-2026-01', ADD_MONTHS(SYSDATE, 36),
      'Layla Al-Rashdi', '+968-9300-3001', 'banca@ngbank.om',
      15.0, 4.0, 2.5, 0.75, 'ACTIVE', 'Strategic Bancassurance Distribution Partner'
    );

    INSERT INTO T_AGENCY_MASTER (
      AGENCY_ID, AGENCY_CODE, AGENCY_NAME, CHANNEL_TYPE, SUB_CHANNEL, HIERARCHY_LEVEL, TIER_ORDER,
      PARENT_AGENCY_ID, BRANCH_NAME, LICENSE_NO, LICENSE_EXPIRY_DATE, CONTACT_PERSON, MOBILE, EMAIL,
      FY_COMM_PCT, RN_COMM_PCT, OVERRIDE_FY_PCT, OVERRIDE_RN_PCT, STATUS, REMARKS
    ) VALUES (
      SEQ_AGENCY_ID.NEXTVAL, 'PTR-ADV-001', 'Yousuf Al-Hinai (Bank Wealth Advisor) [Sample]', 'PARTNER', 'BANCASSURANCE',
      'PARTNER_ADVISOR', 4, v_ptr_id, 'Sohar Branch', 'BANCA-ADV-101', ADD_MONTHS(SYSDATE, 24),
      'Yousuf Al-Hinai', '+968-9300-3002', 'yousuf.hinai@ngbank.om',
      10.0, 3.0, 0, 0, 'ACTIVE', 'Bancassurance Wealth Advisor'
    );

    -- OTHER DISTRIBUTION CHANNELS (Aggregator & Worksite)
    INSERT INTO T_AGENCY_MASTER (
      AGENCY_ID, AGENCY_CODE, AGENCY_NAME, CHANNEL_TYPE, SUB_CHANNEL, HIERARCHY_LEVEL, TIER_ORDER,
      PARENT_AGENCY_ID, BRANCH_NAME, LICENSE_NO, LICENSE_EXPIRY_DATE, CONTACT_PERSON, MOBILE, EMAIL,
      FY_COMM_PCT, RN_COMM_PCT, OVERRIDE_FY_PCT, OVERRIDE_RN_PCT, STATUS, REMARKS
    ) VALUES (
      SEQ_AGENCY_ID.NEXTVAL, 'OTH-AGG-001', 'InsureCompare Digital Aggregator [Sample]', 'OTHER', 'AGGREGATOR',
      'CHANNEL_REP', 4, NULL, 'Digital Channel', 'AGG-2026-01', ADD_MONTHS(SYSDATE, 24),
      'Rami Khoury', '+968-9400-4001', 'ops@insurecompare.io',
      12.0, 3.0, 0, 0, 'ACTIVE', 'Online digital comparison & direct aggregator'
    );

    INSERT INTO T_AGENCY_MASTER (
      AGENCY_ID, AGENCY_CODE, AGENCY_NAME, CHANNEL_TYPE, SUB_CHANNEL, HIERARCHY_LEVEL, TIER_ORDER,
      PARENT_AGENCY_ID, BRANCH_NAME, LICENSE_NO, LICENSE_EXPIRY_DATE, CONTACT_PERSON, MOBILE, EMAIL,
      FY_COMM_PCT, RN_COMM_PCT, OVERRIDE_FY_PCT, OVERRIDE_RN_PCT, STATUS, REMARKS
    ) VALUES (
      SEQ_AGENCY_ID.NEXTVAL, 'OTH-WRK-001', 'Corporate Worksite & Payroll Sales [Sample]', 'OTHER', 'WORKSITE',
      'CHANNEL_REP', 4, NULL, 'Corporate Accounts', 'WRK-2026-01', ADD_MONTHS(SYSDATE, 24),
      'Saeed Al-Maamari', '+968-9400-4002', 'worksite@kinsure.com',
      10.0, 2.5, 0, 0, 'ACTIVE', 'Employer worksite & payroll deduction channel'
    );

    COMMIT;
  END IF;
END;
/

-- ----------------------------------------------------------------------------
-- 4. UPDATE MTBL_MENU: REMOVE OLD COMMISSION MENUS & ADD NEW AGENCY + REPORTS
-- ----------------------------------------------------------------------------
BEGIN
  -- Remove old Commission Management menus and old combined Commission Statement report
  DELETE FROM MTBL_MENU WHERE MENU_ID IN ('COMM_DEFINITION', 'POLICY_COMMISSION', 'COMMISSION_MGMT', 'RPT_COMM_STMT');

  -- Add Separate Top-Level Menu: Agency Setup
  MERGE INTO MTBL_MENU tgt
  USING (
    SELECT 'AGENCY_SETUP' AS MENU_ID, 'Agency Setup' AS MENU_NAME, 'ADMINISTRATION' AS MENU_PARENT_ID,
           '/administration/agency-setup' AS MENU_PATH, 20 AS MENU_SEQ_NO FROM DUAL
  ) src
  ON (tgt.MENU_ID = src.MENU_ID)
  WHEN MATCHED THEN
    UPDATE SET tgt.MENU_NAME = src.MENU_NAME, tgt.MENU_PARENT_ID = src.MENU_PARENT_ID,
               tgt.MENU_PATH = src.MENU_PATH, tgt.MENU_SEQ_NO = src.MENU_SEQ_NO
  WHEN NOT MATCHED THEN
    INSERT (MENU_ID, MENU_NAME, MENU_PARENT_ID, MENU_PATH, MENU_SEQ_NO)
    VALUES (src.MENU_ID, src.MENU_NAME, src.MENU_PARENT_ID, src.MENU_PATH, src.MENU_SEQ_NO);

  -- Add Separate Commission Statement Reports (Agent-wise and Policy-wise) under REPORTS
  MERGE INTO MTBL_MENU tgt
  USING (
    SELECT 'RPT_AGENT_COMM_STMT'  AS MENU_ID, 'Agent Commission Statement'  AS MENU_NAME, 'REPORTS' AS MENU_PARENT_ID, '/reports/agent-commission-statement'  AS MENU_PATH, 8  AS MENU_SEQ_NO FROM DUAL UNION ALL
    SELECT 'RPT_POLICY_COMM_STMT',            'Policy Commission Statement',              'REPORTS',                   '/reports/policy-commission-statement',             9  FROM DUAL UNION ALL
    SELECT 'RPT_PREM_STMT',                   'Premium Statement',                        'REPORTS',                   '/reports/premium-statement',                       10 FROM DUAL
  ) src
  ON (tgt.MENU_ID = src.MENU_ID)
  WHEN MATCHED THEN
    UPDATE SET tgt.MENU_NAME = src.MENU_NAME, tgt.MENU_PARENT_ID = src.MENU_PARENT_ID,
               tgt.MENU_PATH = src.MENU_PATH, tgt.MENU_SEQ_NO = src.MENU_SEQ_NO
  WHEN NOT MATCHED THEN
    INSERT (MENU_ID, MENU_NAME, MENU_PARENT_ID, MENU_PATH, MENU_SEQ_NO)
    VALUES (src.MENU_ID, src.MENU_NAME, src.MENU_PARENT_ID, src.MENU_PATH, src.MENU_SEQ_NO);

  COMMIT;
END;
/

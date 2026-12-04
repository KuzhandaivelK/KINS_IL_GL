-- ============================================================================
-- KINSURE LIFE PLATFORM - PL/SQL PACKAGE: PKG_AGENCY_COMMISSION
-- Oracle 19c | Schema: KINS
-- Handles:
--   - Rate Resolution (Product/Channel Rule -> Entity Default)
--   - Hierarchy Traversal (CONNECT BY PRIOR PARENT_AGENCY_ID = AGENCY_ID)
--   - Proposal Commission Preview & Save
--   - Proposal-to-Policy Commission Conversion Copy
--   - Policy Commission Calculation, Save & Status Approval
--   - Separate Agent-Wise & Policy-Wise Commission Statement Cursors
-- ============================================================================

CREATE OR REPLACE PACKAGE PKG_AGENCY_COMMISSION AS

  -- Resolve Direct or Override Commission % for an agency entity & product
  FUNCTION RESOLVE_RATE(
    P_AGENCY_ID      IN NUMBER,
    P_PROD_CODE      IN VARCHAR2,
    P_PREM_TYPE      IN VARCHAR2 DEFAULT 'FY',
    P_IS_OVERRIDE_YN IN CHAR     DEFAULT 'N'
  ) RETURN NUMBER;

  -- Preview full hierarchy commission breakdown without writing to DB
  PROCEDURE PREVIEW_HIERARCHY_COMM(
    P_AGENCY_ID    IN  NUMBER,
    P_PROD_CODE    IN  VARCHAR2,
    P_BASE_PREMIUM IN  NUMBER,
    P_PREM_TYPE    IN  VARCHAR2 DEFAULT 'FY',
    P_CURSOR       OUT SYS_REFCURSOR
  );

  -- Save Proposal Agent/Broker & auto-resolved Hierarchy Commission
  PROCEDURE SAVE_PROPOSAL_COMMISSION(
    P_PROP_NO      IN  VARCHAR2,
    P_AGENCY_ID    IN  NUMBER,
    P_PROD_CODE    IN  VARCHAR2,
    P_BASE_PREMIUM IN  NUMBER,
    P_PREM_TYPE    IN  VARCHAR2 DEFAULT 'FY',
    P_USER         IN  VARCHAR2 DEFAULT 'SYSTEM',
    P_REMARKS      IN  VARCHAR2 DEFAULT NULL,
    P_OUT_TOTAL    OUT NUMBER
  );

  -- Copy Proposal Agent & Hierarchy Commission into Policy Commission tables on conversion
  PROCEDURE COPY_PROP_TO_POLICY_COMM(
    P_PROP_NO      IN  VARCHAR2,
    P_POL_NO       IN  VARCHAR2,
    P_USER         IN  VARCHAR2 DEFAULT 'SYSTEM',
    P_OUT_COMM_NO  OUT VARCHAR2
  );

  -- Calculate & Save Policy Commission (FY or RN) with full Hierarchy Breakdown
  PROCEDURE SAVE_POLICY_COMMISSION(
    P_POL_NO       IN  VARCHAR2,
    P_AGENCY_ID    IN  NUMBER,
    P_PREM_TYPE    IN  VARCHAR2 DEFAULT 'FY',
    P_BASE_PREMIUM IN  NUMBER   DEFAULT NULL,
    P_USER         IN  VARCHAR2 DEFAULT 'SYSTEM',
    P_REMARKS      IN  VARCHAR2 DEFAULT NULL,
    P_OUT_COMM_NO  OUT VARCHAR2,
    P_OUT_TOTAL    OUT NUMBER
  );

  -- Approve or mark Paid a Policy Commission entry
  PROCEDURE UPDATE_POLICY_COMM_STATUS(
    P_COMM_NO      IN  VARCHAR2,
    P_STATUS       IN  VARCHAR2,
    P_USER         IN  VARCHAR2 DEFAULT 'SYSTEM',
    P_REMARKS      IN  VARCHAR2 DEFAULT NULL
  );

  -- Separate Report 1: Agent-Wise Commission Statement (SYS_REFCURSOR)
  PROCEDURE GET_AGENT_COMM_STATEMENT(
    P_FROM_DATE    IN  VARCHAR2 DEFAULT NULL,
    P_TO_DATE      IN  VARCHAR2 DEFAULT NULL,
    P_CHANNEL_TYPE IN  VARCHAR2 DEFAULT 'ALL',
    P_AGENCY_ID    IN  NUMBER   DEFAULT NULL,
    P_PREM_TYPE    IN  VARCHAR2 DEFAULT 'ALL',
    P_STATUS       IN  VARCHAR2 DEFAULT 'ALL',
    P_CURSOR       OUT SYS_REFCURSOR
  );

  -- Separate Report 2: Policy-Wise Commission Statement (SYS_REFCURSOR)
  PROCEDURE GET_POLICY_COMM_STATEMENT(
    P_FROM_DATE    IN  VARCHAR2 DEFAULT NULL,
    P_TO_DATE      IN  VARCHAR2 DEFAULT NULL,
    P_CHANNEL_TYPE IN  VARCHAR2 DEFAULT 'ALL',
    P_POL_NO       IN  VARCHAR2 DEFAULT NULL,
    P_PREM_TYPE    IN  VARCHAR2 DEFAULT 'ALL',
    P_STATUS       IN  VARCHAR2 DEFAULT 'ALL',
    P_CURSOR       OUT SYS_REFCURSOR
  );

END PKG_AGENCY_COMMISSION;
/

CREATE OR REPLACE PACKAGE BODY PKG_AGENCY_COMMISSION AS

  -- --------------------------------------------------------------------------
  -- 1. RESOLVE_RATE
  -- --------------------------------------------------------------------------
  FUNCTION RESOLVE_RATE(
    P_AGENCY_ID      IN NUMBER,
    P_PROD_CODE      IN VARCHAR2,
    P_PREM_TYPE      IN VARCHAR2 DEFAULT 'FY',
    P_IS_OVERRIDE_YN IN CHAR     DEFAULT 'N'
  ) RETURN NUMBER IS
    v_channel    T_AGENCY_MASTER.CHANNEL_TYPE%TYPE;
    v_level      T_AGENCY_MASTER.HIERARCHY_LEVEL%TYPE;
    v_fy         NUMBER(7,4) := 0;
    v_rn         NUMBER(7,4) := 0;
    v_ov_fy      NUMBER(7,4) := 0;
    v_ov_rn      NUMBER(7,4) := 0;
    v_rule_pct   NUMBER(7,4);
    v_prem_type  VARCHAR2(10) := UPPER(NVL(P_PREM_TYPE, 'FY'));
  BEGIN
    SELECT CHANNEL_TYPE, HIERARCHY_LEVEL,
           NVL(FY_COMM_PCT, 0), NVL(RN_COMM_PCT, 0),
           NVL(OVERRIDE_FY_PCT, 0), NVL(OVERRIDE_RN_PCT, 0)
      INTO v_channel, v_level, v_fy, v_rn, v_ov_fy, v_ov_rn
      FROM T_AGENCY_MASTER
     WHERE AGENCY_ID = P_AGENCY_ID;

    -- Try Product-Specific Rate Rule first, then Channel-Wide ('ALL') Rate Rule
    BEGIN
      SELECT CASE
               WHEN P_IS_OVERRIDE_YN = 'Y' AND v_prem_type = 'RN' THEN NVL(OVERRIDE_RN_PCT, 0)
               WHEN P_IS_OVERRIDE_YN = 'Y'                        THEN NVL(OVERRIDE_FY_PCT, 0)
               WHEN v_prem_type = 'RN'                            THEN NVL(RN_COMM_PCT, 0)
               ELSE NVL(FY_COMM_PCT, 0)
             END
        INTO v_rule_pct
        FROM (
          SELECT r.FY_COMM_PCT, r.RN_COMM_PCT, r.OVERRIDE_FY_PCT, r.OVERRIDE_RN_PCT
            FROM T_AGENCY_COMM_RATE r
           WHERE r.IS_ACTIVE = 'Y'
             AND UPPER(r.CHANNEL_TYPE) = UPPER(v_channel)
             AND UPPER(r.HIERARCHY_LEVEL) = UPPER(v_level)
             AND UPPER(r.PROD_CODE) IN (UPPER(NVL(P_PROD_CODE, 'ALL')), 'ALL')
             AND (r.EFF_FROM_DATE IS NULL OR r.EFF_FROM_DATE <= TRUNC(SYSDATE))
             AND (r.EFF_TO_DATE   IS NULL OR r.EFF_TO_DATE   >= TRUNC(SYSDATE))
           ORDER BY CASE WHEN UPPER(r.PROD_CODE) = UPPER(NVL(P_PROD_CODE, 'ALL')) THEN 0 ELSE 1 END,
                    r.RATE_ID DESC
        )
       WHERE ROWNUM = 1;

      RETURN NVL(v_rule_pct, 0);
    EXCEPTION
      WHEN NO_DATA_FOUND THEN
        NULL;
    END;

    -- Fallback to Entity Default Commission Rate on T_AGENCY_MASTER
    IF P_IS_OVERRIDE_YN = 'Y' THEN
      RETURN CASE WHEN v_prem_type = 'RN' THEN v_ov_rn ELSE v_ov_fy END;
    ELSE
      RETURN CASE WHEN v_prem_type = 'RN' THEN v_rn ELSE v_fy END;
    END IF;
  EXCEPTION
    WHEN NO_DATA_FOUND THEN
      RETURN 0;
  END RESOLVE_RATE;

  -- --------------------------------------------------------------------------
  -- 2. PREVIEW_HIERARCHY_COMM
  -- --------------------------------------------------------------------------
  PROCEDURE PREVIEW_HIERARCHY_COMM(
    P_AGENCY_ID    IN  NUMBER,
    P_PROD_CODE    IN  VARCHAR2,
    P_BASE_PREMIUM IN  NUMBER,
    P_PREM_TYPE    IN  VARCHAR2 DEFAULT 'FY',
    P_CURSOR       OUT SYS_REFCURSOR
  ) IS
    v_prem      NUMBER(18,2) := NVL(P_BASE_PREMIUM, 0);
    v_prem_type VARCHAR2(10) := UPPER(NVL(P_PREM_TYPE, 'FY'));
  BEGIN
    OPEN P_CURSOR FOR
      SELECT
        h.AGENCY_ID,
        h.AGENCY_CODE,
        h.AGENCY_NAME,
        h.CHANNEL_TYPE,
        h.SUB_CHANNEL,
        h.HIERARCHY_LEVEL,
        h.TIER_ORDER,
        h.PARENT_AGENCY_ID,
        h.BRANCH_NAME,
        h.LVL AS HIER_DEPTH,
        CASE WHEN h.LVL = 1 THEN 'N' ELSE 'Y' END AS IS_OVERRIDE_YN,
        v_prem AS BASE_PREMIUM,
        PKG_AGENCY_COMMISSION.RESOLVE_RATE(
          h.AGENCY_ID,
          P_PROD_CODE,
          v_prem_type,
          CASE WHEN h.LVL = 1 THEN 'N' ELSE 'Y' END
        ) AS COMM_PCT,
        ROUND(
          v_prem * PKG_AGENCY_COMMISSION.RESOLVE_RATE(
            h.AGENCY_ID,
            P_PROD_CODE,
            v_prem_type,
            CASE WHEN h.LVL = 1 THEN 'N' ELSE 'Y' END
          ) / 100,
          2
        ) AS COMM_AMOUNT
      FROM (
        SELECT a.*, LEVEL AS LVL
          FROM T_AGENCY_MASTER a
         WHERE a.IS_ACTIVE = 'Y'
         START WITH a.AGENCY_ID = P_AGENCY_ID
        CONNECT BY NOCYCLE PRIOR a.PARENT_AGENCY_ID = a.AGENCY_ID
      ) h
      ORDER BY h.LVL ASC;
  END PREVIEW_HIERARCHY_COMM;

  -- --------------------------------------------------------------------------
  -- 3. SAVE_PROPOSAL_COMMISSION
  -- --------------------------------------------------------------------------
  PROCEDURE SAVE_PROPOSAL_COMMISSION(
    P_PROP_NO      IN  VARCHAR2,
    P_AGENCY_ID    IN  NUMBER,
    P_PROD_CODE    IN  VARCHAR2,
    P_BASE_PREMIUM IN  NUMBER,
    P_PREM_TYPE    IN  VARCHAR2 DEFAULT 'FY',
    P_USER         IN  VARCHAR2 DEFAULT 'SYSTEM',
    P_REMARKS      IN  VARCHAR2 DEFAULT NULL,
    P_OUT_TOTAL    OUT NUMBER
  ) IS
    v_prop_comm_id NUMBER;
    v_agy_code     T_AGENCY_MASTER.AGENCY_CODE%TYPE;
    v_agy_name     T_AGENCY_MASTER.AGENCY_NAME%TYPE;
    v_channel      T_AGENCY_MASTER.CHANNEL_TYPE%TYPE;
    v_sub_channel  T_AGENCY_MASTER.SUB_CHANNEL%TYPE;
    v_prem         NUMBER(18,2) := NVL(P_BASE_PREMIUM, 0);
    v_prem_type    VARCHAR2(10) := UPPER(NVL(P_PREM_TYPE, 'FY'));
    v_dir_pct      NUMBER(7,4)  := 0;
    v_dir_amt      NUMBER(18,2) := 0;
    v_ov_pct       NUMBER(7,4)  := 0;
    v_ov_amt       NUMBER(18,2) := 0;
    v_rate         NUMBER(7,4);
    v_amt          NUMBER(18,2);
    v_is_ov        CHAR(1);
  BEGIN
    SELECT AGENCY_CODE, AGENCY_NAME, CHANNEL_TYPE, SUB_CHANNEL
      INTO v_agy_code, v_agy_name, v_channel, v_sub_channel
      FROM T_AGENCY_MASTER
     WHERE AGENCY_ID = P_AGENCY_ID
       AND IS_ACTIVE = 'Y';

    -- Replace any existing proposal commission for this proposal
    DELETE FROM T_PROPOSAL_COMM_HIER WHERE PROP_NO = P_PROP_NO;
    DELETE FROM T_PROPOSAL_COMMISSION WHERE PROP_NO = P_PROP_NO;

    SELECT SEQ_PROP_COMM_ID.NEXTVAL INTO v_prop_comm_id FROM DUAL;

    INSERT INTO T_PROPOSAL_COMMISSION (
      PROP_COMM_ID, PROP_NO, AGENCY_ID, AGENCY_CODE, AGENCY_NAME,
      CHANNEL_TYPE, SUB_CHANNEL, PREM_TYPE, BASE_PREMIUM,
      DIRECT_COMM_PCT, DIRECT_COMM_AMOUNT, OVERRIDE_COMM_PCT, OVERRIDE_COMM_AMOUNT,
      TOTAL_COMM_PCT, TOTAL_COMM_AMOUNT, REMARKS, IS_ACTIVE, CREATED_BY, CREATED_ON
    ) VALUES (
      v_prop_comm_id, P_PROP_NO, P_AGENCY_ID, v_agy_code, v_agy_name,
      v_channel, v_sub_channel, v_prem_type, v_prem,
      0, 0, 0, 0, 0, 0, P_REMARKS, 'Y', SUBSTR(NVL(P_USER, 'SYSTEM'), 1, 50), SYSDATE
    );

    -- Walk upline hierarchy from selected writing agent/broker/partner
    FOR rec IN (
      SELECT a.AGENCY_ID, a.AGENCY_CODE, a.AGENCY_NAME, a.CHANNEL_TYPE,
             a.HIERARCHY_LEVEL, a.TIER_ORDER, a.PARENT_AGENCY_ID, LEVEL AS LVL
        FROM T_AGENCY_MASTER a
       WHERE a.IS_ACTIVE = 'Y'
       START WITH a.AGENCY_ID = P_AGENCY_ID
      CONNECT BY NOCYCLE PRIOR a.PARENT_AGENCY_ID = a.AGENCY_ID
       ORDER BY LEVEL ASC
    ) LOOP
      v_is_ov := CASE WHEN rec.LVL = 1 THEN 'N' ELSE 'Y' END;
      v_rate  := RESOLVE_RATE(rec.AGENCY_ID, P_PROD_CODE, v_prem_type, v_is_ov);
      v_amt   := ROUND(v_prem * v_rate / 100, 2);

      INSERT INTO T_PROPOSAL_COMM_HIER (
        HIER_LINE_ID, PROP_COMM_ID, PROP_NO, AGENCY_ID, AGENCY_CODE, AGENCY_NAME,
        CHANNEL_TYPE, HIERARCHY_LEVEL, TIER_ORDER, IS_OVERRIDE_YN, PARENT_AGENCY_ID,
        BASE_PREMIUM, COMM_PCT, COMM_AMOUNT, IS_ACTIVE, CREATED_BY, CREATED_ON
      ) VALUES (
        SEQ_PROP_COMM_HIER_ID.NEXTVAL, v_prop_comm_id, P_PROP_NO, rec.AGENCY_ID,
        rec.AGENCY_CODE, rec.AGENCY_NAME, rec.CHANNEL_TYPE, rec.HIERARCHY_LEVEL,
        rec.TIER_ORDER, v_is_ov, rec.PARENT_AGENCY_ID,
        v_prem, v_rate, v_amt, 'Y', SUBSTR(NVL(P_USER, 'SYSTEM'), 1, 50), SYSDATE
      );

      IF v_is_ov = 'N' THEN
        v_dir_pct := v_dir_pct + v_rate;
        v_dir_amt := v_dir_amt + v_amt;
      ELSE
        v_ov_pct  := v_ov_pct + v_rate;
        v_ov_amt  := v_ov_amt + v_amt;
      END IF;
    END LOOP;

    UPDATE T_PROPOSAL_COMMISSION
       SET DIRECT_COMM_PCT      = v_dir_pct,
           DIRECT_COMM_AMOUNT   = v_dir_amt,
           OVERRIDE_COMM_PCT    = v_ov_pct,
           OVERRIDE_COMM_AMOUNT = v_ov_amt,
           TOTAL_COMM_PCT       = v_dir_pct + v_ov_pct,
           TOTAL_COMM_AMOUNT    = v_dir_amt + v_ov_amt,
           MODIFIED_BY          = SUBSTR(NVL(P_USER, 'SYSTEM'), 1, 50),
           MODIFIED_ON          = SYSDATE
     WHERE PROP_COMM_ID = v_prop_comm_id;

    P_OUT_TOTAL := v_dir_amt + v_ov_amt;
  END SAVE_PROPOSAL_COMMISSION;

  -- --------------------------------------------------------------------------
  -- 4. COPY_PROP_TO_POLICY_COMM
  -- --------------------------------------------------------------------------
  PROCEDURE COPY_PROP_TO_POLICY_COMM(
    P_PROP_NO      IN  VARCHAR2,
    P_POL_NO       IN  VARCHAR2,
    P_USER         IN  VARCHAR2 DEFAULT 'SYSTEM',
    P_OUT_COMM_NO  OUT VARCHAR2
  ) IS
    v_prop_hdr     T_PROPOSAL_COMMISSION%ROWTYPE;
    v_pol_comm_id  NUMBER;
    v_comm_no      VARCHAR2(40);
    v_prod_code    VARCHAR2(30);
    v_insured      VARCHAR2(150);
  BEGIN
    BEGIN
      SELECT * INTO v_prop_hdr
        FROM T_PROPOSAL_COMMISSION
       WHERE PROP_NO = P_PROP_NO
         AND IS_ACTIVE = 'Y';
    EXCEPTION
      WHEN NO_DATA_FOUND THEN
        P_OUT_COMM_NO := NULL;
        RETURN;
    END;

    -- Fetch Policy Product & Life Assured Name
    BEGIN
      SELECT p.POL_PROD_CODE, a.PAS_NAME
        INTO v_prod_code, v_insured
        FROM T_POLICY_INFO p
        LEFT JOIN T_POLICY_ASSURED a ON a.POL_NO = p.POL_NO
       WHERE p.POL_NO = P_POL_NO
         AND ROWNUM = 1;
    EXCEPTION
      WHEN NO_DATA_FOUND THEN
        v_prod_code := NULL;
        v_insured   := NULL;
    END;

    SELECT SEQ_POL_AGY_COMM_ID.NEXTVAL INTO v_pol_comm_id FROM DUAL;
    v_comm_no := 'ACM-' || TO_CHAR(SYSDATE, 'YYYYMM') || '-' || LPAD(v_pol_comm_id, 5, '0');

    INSERT INTO T_POLICY_AGENCY_COMM (
      POL_COMM_ID, COMM_NO, POL_NO, PROP_NO, PROD_CODE, INSURED_NAME,
      AGENCY_ID, AGENCY_CODE, AGENCY_NAME, CHANNEL_TYPE, SUB_CHANNEL,
      PREM_TYPE, BASE_PREMIUM,
      DIRECT_COMM_PCT, DIRECT_COMM_AMOUNT, OVERRIDE_COMM_PCT, OVERRIDE_COMM_AMOUNT,
      TOTAL_COMM_PCT, TOTAL_COMM_AMOUNT, COMM_STATUS, REMARKS,
      IS_ACTIVE, CREATED_BY, CREATED_ON
    ) VALUES (
      v_pol_comm_id, v_comm_no, P_POL_NO, P_PROP_NO, v_prod_code, v_insured,
      v_prop_hdr.AGENCY_ID, v_prop_hdr.AGENCY_CODE, v_prop_hdr.AGENCY_NAME,
      v_prop_hdr.CHANNEL_TYPE, v_prop_hdr.SUB_CHANNEL,
      NVL(v_prop_hdr.PREM_TYPE, 'FY'), v_prop_hdr.BASE_PREMIUM,
      v_prop_hdr.DIRECT_COMM_PCT, v_prop_hdr.DIRECT_COMM_AMOUNT,
      v_prop_hdr.OVERRIDE_COMM_PCT, v_prop_hdr.OVERRIDE_COMM_AMOUNT,
      v_prop_hdr.TOTAL_COMM_PCT, v_prop_hdr.TOTAL_COMM_AMOUNT,
      'CALCULATED', NVL(v_prop_hdr.REMARKS, 'Converted from Proposal ' || P_PROP_NO),
      'Y', SUBSTR(NVL(P_USER, 'SYSTEM'), 1, 50), SYSDATE
    );

    FOR h IN (
      SELECT *
        FROM T_PROPOSAL_COMM_HIER
       WHERE PROP_COMM_ID = v_prop_hdr.PROP_COMM_ID
         AND IS_ACTIVE = 'Y'
       ORDER BY HIER_LINE_ID ASC
    ) LOOP
      INSERT INTO T_POLICY_AGENCY_COMM_DTL (
        POL_COMM_DTL_ID, POL_COMM_ID, COMM_NO, POL_NO, AGENCY_ID,
        AGENCY_CODE, AGENCY_NAME, CHANNEL_TYPE, HIERARCHY_LEVEL, TIER_ORDER,
        IS_OVERRIDE_YN, PARENT_AGENCY_ID, BASE_PREMIUM, COMM_PCT, COMM_AMOUNT,
        PAYOUT_STATUS, IS_ACTIVE, CREATED_BY, CREATED_ON
      ) VALUES (
        SEQ_POL_AGY_COMM_DTL_ID.NEXTVAL, v_pol_comm_id, v_comm_no, P_POL_NO, h.AGENCY_ID,
        h.AGENCY_CODE, h.AGENCY_NAME, h.CHANNEL_TYPE, h.HIERARCHY_LEVEL, h.TIER_ORDER,
        h.IS_OVERRIDE_YN, h.PARENT_AGENCY_ID, h.BASE_PREMIUM, h.COMM_PCT, h.COMM_AMOUNT,
        'PENDING', 'Y', SUBSTR(NVL(P_USER, 'SYSTEM'), 1, 50), SYSDATE
      );
    END LOOP;

    P_OUT_COMM_NO := v_comm_no;
  END COPY_PROP_TO_POLICY_COMM;

  -- --------------------------------------------------------------------------
  -- 5. SAVE_POLICY_COMMISSION
  -- --------------------------------------------------------------------------
  PROCEDURE SAVE_POLICY_COMMISSION(
    P_POL_NO       IN  VARCHAR2,
    P_AGENCY_ID    IN  NUMBER,
    P_PREM_TYPE    IN  VARCHAR2 DEFAULT 'FY',
    P_BASE_PREMIUM IN  NUMBER   DEFAULT NULL,
    P_USER         IN  VARCHAR2 DEFAULT 'SYSTEM',
    P_REMARKS      IN  VARCHAR2 DEFAULT NULL,
    P_OUT_COMM_NO  OUT VARCHAR2,
    P_OUT_TOTAL    OUT NUMBER
  ) IS
    v_pol_comm_id  NUMBER;
    v_comm_no      VARCHAR2(40);
    v_prop_no      VARCHAR2(50);
    v_prod_code    VARCHAR2(30);
    v_insured      VARCHAR2(150);
    v_pol_prem     NUMBER(18,2);
    v_prem         NUMBER(18,2);
    v_prem_type    VARCHAR2(10) := UPPER(NVL(P_PREM_TYPE, 'FY'));
    v_agy_code     T_AGENCY_MASTER.AGENCY_CODE%TYPE;
    v_agy_name     T_AGENCY_MASTER.AGENCY_NAME%TYPE;
    v_channel      T_AGENCY_MASTER.CHANNEL_TYPE%TYPE;
    v_sub_channel  T_AGENCY_MASTER.SUB_CHANNEL%TYPE;
    v_dir_pct      NUMBER(7,4)  := 0;
    v_dir_amt      NUMBER(18,2) := 0;
    v_ov_pct       NUMBER(7,4)  := 0;
    v_ov_amt       NUMBER(18,2) := 0;
    v_rate         NUMBER(7,4);
    v_amt          NUMBER(18,2);
    v_is_ov        CHAR(1);
  BEGIN
    SELECT p.PROP_NO, p.POL_PROD_CODE, a.PAS_NAME,
           NVL(s.PPS_NET_ANNUAL_PREM, NVL(s.PPS_TOTAL_PAYABLE, 0))
      INTO v_prop_no, v_prod_code, v_insured, v_pol_prem
      FROM T_POLICY_INFO p
      LEFT JOIN T_POLICY_ASSURED a ON a.POL_NO = p.POL_NO
      LEFT JOIN T_POLICY_PREMIUM_SUMMARY s ON s.POL_NO = p.POL_NO
     WHERE p.POL_NO = P_POL_NO
       AND ROWNUM = 1;

    v_prem := NVL(P_BASE_PREMIUM, v_pol_prem);

    SELECT AGENCY_CODE, AGENCY_NAME, CHANNEL_TYPE, SUB_CHANNEL
      INTO v_agy_code, v_agy_name, v_channel, v_sub_channel
      FROM T_AGENCY_MASTER
     WHERE AGENCY_ID = P_AGENCY_ID
       AND IS_ACTIVE = 'Y';

    -- If updating FY commission on a policy, deactivate any prior un-paid FY record
    IF v_prem_type = 'FY' THEN
      UPDATE T_POLICY_AGENCY_COMM_DTL
         SET IS_ACTIVE = 'N'
       WHERE POL_COMM_ID IN (
         SELECT POL_COMM_ID FROM T_POLICY_AGENCY_COMM
          WHERE POL_NO = P_POL_NO AND PREM_TYPE = 'FY' AND COMM_STATUS <> 'PAID' AND IS_ACTIVE = 'Y'
       );
      UPDATE T_POLICY_AGENCY_COMM
         SET IS_ACTIVE = 'N', MODIFIED_BY = SUBSTR(NVL(P_USER, 'SYSTEM'), 1, 50), MODIFIED_ON = SYSDATE
       WHERE POL_NO = P_POL_NO AND PREM_TYPE = 'FY' AND COMM_STATUS <> 'PAID' AND IS_ACTIVE = 'Y';
    END IF;

    SELECT SEQ_POL_AGY_COMM_ID.NEXTVAL INTO v_pol_comm_id FROM DUAL;
    v_comm_no := 'ACM-' || TO_CHAR(SYSDATE, 'YYYYMM') || '-' || LPAD(v_pol_comm_id, 5, '0');

    INSERT INTO T_POLICY_AGENCY_COMM (
      POL_COMM_ID, COMM_NO, POL_NO, PROP_NO, PROD_CODE, INSURED_NAME,
      AGENCY_ID, AGENCY_CODE, AGENCY_NAME, CHANNEL_TYPE, SUB_CHANNEL,
      PREM_TYPE, BASE_PREMIUM,
      DIRECT_COMM_PCT, DIRECT_COMM_AMOUNT, OVERRIDE_COMM_PCT, OVERRIDE_COMM_AMOUNT,
      TOTAL_COMM_PCT, TOTAL_COMM_AMOUNT, COMM_STATUS, REMARKS,
      IS_ACTIVE, CREATED_BY, CREATED_ON
    ) VALUES (
      v_pol_comm_id, v_comm_no, P_POL_NO, v_prop_no, v_prod_code, v_insured,
      P_AGENCY_ID, v_agy_code, v_agy_name, v_channel, v_sub_channel,
      v_prem_type, v_prem,
      0, 0, 0, 0, 0, 0, 'CALCULATED', P_REMARKS,
      'Y', SUBSTR(NVL(P_USER, 'SYSTEM'), 1, 50), SYSDATE
    );

    FOR rec IN (
      SELECT a.AGENCY_ID, a.AGENCY_CODE, a.AGENCY_NAME, a.CHANNEL_TYPE,
             a.HIERARCHY_LEVEL, a.TIER_ORDER, a.PARENT_AGENCY_ID, LEVEL AS LVL
        FROM T_AGENCY_MASTER a
       WHERE a.IS_ACTIVE = 'Y'
       START WITH a.AGENCY_ID = P_AGENCY_ID
      CONNECT BY NOCYCLE PRIOR a.PARENT_AGENCY_ID = a.AGENCY_ID
       ORDER BY LEVEL ASC
    ) LOOP
      v_is_ov := CASE WHEN rec.LVL = 1 THEN 'N' ELSE 'Y' END;
      v_rate  := RESOLVE_RATE(rec.AGENCY_ID, v_prod_code, v_prem_type, v_is_ov);
      v_amt   := ROUND(v_prem * v_rate / 100, 2);

      INSERT INTO T_POLICY_AGENCY_COMM_DTL (
        POL_COMM_DTL_ID, POL_COMM_ID, COMM_NO, POL_NO, AGENCY_ID,
        AGENCY_CODE, AGENCY_NAME, CHANNEL_TYPE, HIERARCHY_LEVEL, TIER_ORDER,
        IS_OVERRIDE_YN, PARENT_AGENCY_ID, BASE_PREMIUM, COMM_PCT, COMM_AMOUNT,
        PAYOUT_STATUS, IS_ACTIVE, CREATED_BY, CREATED_ON
      ) VALUES (
        SEQ_POL_AGY_COMM_DTL_ID.NEXTVAL, v_pol_comm_id, v_comm_no, P_POL_NO, rec.AGENCY_ID,
        rec.AGENCY_CODE, rec.AGENCY_NAME, rec.CHANNEL_TYPE, rec.HIERARCHY_LEVEL, rec.TIER_ORDER,
        v_is_ov, rec.PARENT_AGENCY_ID, v_prem, v_rate, v_amt,
        'PENDING', 'Y', SUBSTR(NVL(P_USER, 'SYSTEM'), 1, 50), SYSDATE
      );

      IF v_is_ov = 'N' THEN
        v_dir_pct := v_dir_pct + v_rate;
        v_dir_amt := v_dir_amt + v_amt;
      ELSE
        v_ov_pct  := v_ov_pct + v_rate;
        v_ov_amt  := v_ov_amt + v_amt;
      END IF;
    END LOOP;

    UPDATE T_POLICY_AGENCY_COMM
       SET DIRECT_COMM_PCT      = v_dir_pct,
           DIRECT_COMM_AMOUNT   = v_dir_amt,
           OVERRIDE_COMM_PCT    = v_ov_pct,
           OVERRIDE_COMM_AMOUNT = v_ov_amt,
           TOTAL_COMM_PCT       = v_dir_pct + v_ov_pct,
           TOTAL_COMM_AMOUNT    = v_dir_amt + v_ov_amt,
           MODIFIED_BY          = SUBSTR(NVL(P_USER, 'SYSTEM'), 1, 50),
           MODIFIED_ON          = SYSDATE
     WHERE POL_COMM_ID = v_pol_comm_id;

    P_OUT_COMM_NO := v_comm_no;
    P_OUT_TOTAL   := v_dir_amt + v_ov_amt;
  END SAVE_POLICY_COMMISSION;

  -- --------------------------------------------------------------------------
  -- 6. UPDATE_POLICY_COMM_STATUS
  -- --------------------------------------------------------------------------
  PROCEDURE UPDATE_POLICY_COMM_STATUS(
    P_COMM_NO      IN  VARCHAR2,
    P_STATUS       IN  VARCHAR2,
    P_USER         IN  VARCHAR2 DEFAULT 'SYSTEM',
    P_REMARKS      IN  VARCHAR2 DEFAULT NULL
  ) IS
    v_status VARCHAR2(20) := UPPER(NVL(P_STATUS, 'APPROVED'));
  BEGIN
    UPDATE T_POLICY_AGENCY_COMM
       SET COMM_STATUS = v_status,
           APPROVED_BY = CASE WHEN v_status IN ('APPROVED', 'PAID') THEN SUBSTR(NVL(P_USER, 'SYSTEM'), 1, 50) ELSE APPROVED_BY END,
           APPROVED_ON = CASE WHEN v_status IN ('APPROVED', 'PAID') THEN SYSDATE ELSE APPROVED_ON END,
           REMARKS     = NVL(P_REMARKS, REMARKS),
           MODIFIED_BY = SUBSTR(NVL(P_USER, 'SYSTEM'), 1, 50),
           MODIFIED_ON = SYSDATE
     WHERE COMM_NO = P_COMM_NO
       AND IS_ACTIVE = 'Y';

    UPDATE T_POLICY_AGENCY_COMM_DTL
       SET PAYOUT_STATUS = CASE WHEN v_status = 'PAID' THEN 'PAID' WHEN v_status = 'APPROVED' THEN 'APPROVED' ELSE 'PENDING' END
     WHERE COMM_NO = P_COMM_NO
       AND IS_ACTIVE = 'Y';
  END UPDATE_POLICY_COMM_STATUS;

  -- --------------------------------------------------------------------------
  -- 7. GET_AGENT_COMM_STATEMENT (Report 1: Agent / Broker / Partner Wise)
  -- --------------------------------------------------------------------------
  PROCEDURE GET_AGENT_COMM_STATEMENT(
    P_FROM_DATE    IN  VARCHAR2 DEFAULT NULL,
    P_TO_DATE      IN  VARCHAR2 DEFAULT NULL,
    P_CHANNEL_TYPE IN  VARCHAR2 DEFAULT 'ALL',
    P_AGENCY_ID    IN  NUMBER   DEFAULT NULL,
    P_PREM_TYPE    IN  VARCHAR2 DEFAULT 'ALL',
    P_STATUS       IN  VARCHAR2 DEFAULT 'ALL',
    P_CURSOR       OUT SYS_REFCURSOR
  ) IS
  BEGIN
    OPEN P_CURSOR FOR
      SELECT
        d.POL_COMM_DTL_ID,
        d.POL_COMM_ID,
        h.COMM_NO,
        h.POL_NO,
        h.PROP_NO,
        h.PROD_CODE,
        NVL(pr.PROD_NAME, h.PROD_CODE) AS PROD_NAME,
        h.INSURED_NAME,
        h.PREM_TYPE,
        h.COMM_STATUS,
        TO_CHAR(h.CREATED_ON, 'YYYY-MM-DD') AS COMM_DATE,
        d.AGENCY_ID,
        d.AGENCY_CODE,
        d.AGENCY_NAME,
        d.CHANNEL_TYPE,
        a.SUB_CHANNEL,
        d.HIERARCHY_LEVEL,
        d.TIER_ORDER,
        d.IS_OVERRIDE_YN,
        a.BRANCH_NAME,
        a.LICENSE_NO,
        a.PARENT_AGENCY_ID,
        p.AGENCY_CODE AS PARENT_CODE,
        p.AGENCY_NAME AS PARENT_NAME,
        h.AGENCY_CODE AS WRITING_AGENT_CODE,
        h.AGENCY_NAME AS WRITING_AGENT_NAME,
        NVL(d.BASE_PREMIUM, 0) AS BASE_PREMIUM,
        NVL(d.COMM_PCT, 0) AS COMM_PCT,
        NVL(d.COMM_AMOUNT, 0) AS COMM_AMOUNT,
        d.PAYOUT_STATUS
      FROM T_POLICY_AGENCY_COMM_DTL d
      JOIN T_POLICY_AGENCY_COMM h ON h.POL_COMM_ID = d.POL_COMM_ID AND h.IS_ACTIVE = 'Y'
      LEFT JOIN T_AGENCY_MASTER a ON a.AGENCY_ID = d.AGENCY_ID
      LEFT JOIN T_AGENCY_MASTER p ON p.AGENCY_ID = a.PARENT_AGENCY_ID
      LEFT JOIN MTBL_PRODUCT pr   ON pr.PROD_CODE = h.PROD_CODE
      WHERE d.IS_ACTIVE = 'Y'
        AND (P_CHANNEL_TYPE IS NULL OR UPPER(P_CHANNEL_TYPE) = 'ALL' OR UPPER(d.CHANNEL_TYPE) = UPPER(P_CHANNEL_TYPE))
        AND (P_AGENCY_ID IS NULL OR d.AGENCY_ID = P_AGENCY_ID)
        AND (P_PREM_TYPE IS NULL OR UPPER(P_PREM_TYPE) = 'ALL' OR UPPER(h.PREM_TYPE) = UPPER(P_PREM_TYPE))
        AND (P_STATUS IS NULL OR UPPER(P_STATUS) = 'ALL' OR UPPER(h.COMM_STATUS) = UPPER(P_STATUS))
        AND (P_FROM_DATE IS NULL OR TRUNC(h.CREATED_ON) >= TO_DATE(P_FROM_DATE, 'YYYY-MM-DD'))
        AND (P_TO_DATE   IS NULL OR TRUNC(h.CREATED_ON) <= TO_DATE(P_TO_DATE, 'YYYY-MM-DD'))
      ORDER BY d.AGENCY_CODE ASC, h.CREATED_ON DESC, d.POL_COMM_DTL_ID ASC;
  END GET_AGENT_COMM_STATEMENT;

  -- --------------------------------------------------------------------------
  -- 8. GET_POLICY_COMM_STATEMENT (Report 2: Policy Wise with Hierarchy)
  -- --------------------------------------------------------------------------
  PROCEDURE GET_POLICY_COMM_STATEMENT(
    P_FROM_DATE    IN  VARCHAR2 DEFAULT NULL,
    P_TO_DATE      IN  VARCHAR2 DEFAULT NULL,
    P_CHANNEL_TYPE IN  VARCHAR2 DEFAULT 'ALL',
    P_POL_NO       IN  VARCHAR2 DEFAULT NULL,
    P_PREM_TYPE    IN  VARCHAR2 DEFAULT 'ALL',
    P_STATUS       IN  VARCHAR2 DEFAULT 'ALL',
    P_CURSOR       OUT SYS_REFCURSOR
  ) IS
  BEGIN
    OPEN P_CURSOR FOR
      SELECT
        h.POL_COMM_ID,
        h.COMM_NO,
        h.POL_NO,
        h.PROP_NO,
        h.PROD_CODE,
        NVL(pr.PROD_NAME, h.PROD_CODE) AS PROD_NAME,
        h.INSURED_NAME,
        h.AGENCY_ID,
        h.AGENCY_CODE,
        h.AGENCY_NAME,
        h.CHANNEL_TYPE,
        h.SUB_CHANNEL,
        h.PREM_TYPE,
        NVL(h.BASE_PREMIUM, 0) AS BASE_PREMIUM,
        NVL(h.DIRECT_COMM_PCT, 0) AS DIRECT_COMM_PCT,
        NVL(h.DIRECT_COMM_AMOUNT, 0) AS DIRECT_COMM_AMOUNT,
        NVL(h.OVERRIDE_COMM_PCT, 0) AS OVERRIDE_COMM_PCT,
        NVL(h.OVERRIDE_COMM_AMOUNT, 0) AS OVERRIDE_COMM_AMOUNT,
        NVL(h.TOTAL_COMM_PCT, 0) AS TOTAL_COMM_PCT,
        NVL(h.TOTAL_COMM_AMOUNT, 0) AS TOTAL_COMM_AMOUNT,
        h.COMM_STATUS,
        h.APPROVED_BY,
        TO_CHAR(h.APPROVED_ON, 'YYYY-MM-DD') AS APPROVED_DATE,
        TO_CHAR(h.CREATED_ON, 'YYYY-MM-DD') AS COMM_DATE,
        h.REMARKS,
        (SELECT COUNT(1) FROM T_POLICY_AGENCY_COMM_DTL d WHERE d.POL_COMM_ID = h.POL_COMM_ID AND d.IS_ACTIVE = 'Y') AS HIERARCHY_TIERS
      FROM T_POLICY_AGENCY_COMM h
      LEFT JOIN MTBL_PRODUCT pr ON pr.PROD_CODE = h.PROD_CODE
      WHERE h.IS_ACTIVE = 'Y'
        AND (P_CHANNEL_TYPE IS NULL OR UPPER(P_CHANNEL_TYPE) = 'ALL' OR UPPER(h.CHANNEL_TYPE) = UPPER(P_CHANNEL_TYPE))
        AND (P_POL_NO IS NULL OR UPPER(h.POL_NO) LIKE '%' || UPPER(TRIM(P_POL_NO)) || '%')
        AND (P_PREM_TYPE IS NULL OR UPPER(P_PREM_TYPE) = 'ALL' OR UPPER(h.PREM_TYPE) = UPPER(P_PREM_TYPE))
        AND (P_STATUS IS NULL OR UPPER(P_STATUS) = 'ALL' OR UPPER(h.COMM_STATUS) = UPPER(P_STATUS))
        AND (P_FROM_DATE IS NULL OR TRUNC(h.CREATED_ON) >= TO_DATE(P_FROM_DATE, 'YYYY-MM-DD'))
        AND (P_TO_DATE   IS NULL OR TRUNC(h.CREATED_ON) <= TO_DATE(P_TO_DATE, 'YYYY-MM-DD'))
      ORDER BY h.POL_COMM_ID DESC;
  END GET_POLICY_COMM_STATEMENT;

END PKG_AGENCY_COMMISSION;
/

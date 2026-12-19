SET DEFINE OFF;
-- ============================================================================
-- KINSURE Life Core - Unit Linked (ULIP / VUL) Operations & Restructured BI
-- 1. T_ULIP_PREMIUM_ALLOCATION  (Policy-level Fund Allocation for Premiums)
-- 2. T_ULIP_PREM_REDIRECTION    (Future Premium Redirection audit & history)
-- 3. T_ULIP_PARTIAL_WITHDRAWAL  (Partial Withdrawal requests & settlements)
-- 4. T_ULIP_UNIT_REDEMPTION     (Fund / Full Unit Redemption transactions)
-- 5. T_ULIP_UNIT_LEDGER         (Unified Unit Credit / Debit Movement Ledger)
-- 6. Sidebar Menu: ULIP_OPERATIONS under POLICY_ADMIN
-- 7. Restructured PKG_VUL_ILLUSTRATION.SP_BUILD_VUL_BI with Planned
--    Withdrawals, Net Redemption Value, and Fund Allocation / Redirection
-- ============================================================================

-- 1. Sequences (idempotent)
DECLARE
  PROCEDURE make_seq(p_name VARCHAR2) IS
    v_cnt NUMBER;
  BEGIN
    SELECT COUNT(*) INTO v_cnt FROM USER_SEQUENCES WHERE SEQUENCE_NAME = UPPER(p_name);
    IF v_cnt = 0 THEN
      EXECUTE IMMEDIATE 'CREATE SEQUENCE ' || p_name || ' START WITH 1 INCREMENT BY 1 NOCACHE';
    END IF;
  END;
BEGIN
  make_seq('SEQ_ULIP_ALLOC_ID');
  make_seq('SEQ_ULIP_REDIR_ID');
  make_seq('SEQ_ULIP_WITHDRAW_ID');
  make_seq('SEQ_ULIP_REDEEM_ID');
  make_seq('SEQ_ULIP_LEDGER_ID');
  make_seq('SEQ_ULIP_HOLDING_ID');
END;
/

-- 2. T_ULIP_PREMIUM_ALLOCATION
DECLARE
  v_cnt NUMBER;
BEGIN
  SELECT COUNT(*) INTO v_cnt FROM USER_TABLES WHERE TABLE_NAME = 'T_ULIP_PREMIUM_ALLOCATION';
  IF v_cnt = 0 THEN
    EXECUTE IMMEDIATE '
      CREATE TABLE T_ULIP_PREMIUM_ALLOCATION (
        ALLOC_ID       NUMBER(10) PRIMARY KEY,
        POL_NO         VARCHAR2(50) NOT NULL,
        FUND_CODE      VARCHAR2(30) NOT NULL,
        ALLOC_PCT      NUMBER(6,2) NOT NULL,
        EFFECTIVE_FROM DATE DEFAULT SYSDATE NOT NULL,
        IS_ACTIVE      CHAR(1) DEFAULT ''Y'' NOT NULL,
        CREATED_BY     VARCHAR2(80) DEFAULT ''SYSTEM'' NOT NULL,
        CREATED_ON     DATE DEFAULT SYSDATE NOT NULL,
        MODIFIED_BY    VARCHAR2(80),
        MODIFIED_ON    DATE,
        CONSTRAINT UK_ULIP_PREM_ALLOC UNIQUE (POL_NO, FUND_CODE)
      )';
  END IF;
END;
/

-- 3. T_ULIP_PREM_REDIRECTION
DECLARE
  v_cnt NUMBER;
BEGIN
  SELECT COUNT(*) INTO v_cnt FROM USER_TABLES WHERE TABLE_NAME = 'T_ULIP_PREM_REDIRECTION';
  IF v_cnt = 0 THEN
    EXECUTE IMMEDIATE '
      CREATE TABLE T_ULIP_PREM_REDIRECTION (
        REDIR_ID        NUMBER(10) PRIMARY KEY,
        REDIR_NO        VARCHAR2(40) UNIQUE NOT NULL,
        POL_NO          VARCHAR2(50) NOT NULL,
        EFFECTIVE_DATE  DATE DEFAULT SYSDATE NOT NULL,
        OLD_ALLOC_JSON  VARCHAR2(2000),
        NEW_ALLOC_JSON  VARCHAR2(2000) NOT NULL,
        REMARKS         VARCHAR2(500),
        STATUS          VARCHAR2(20) DEFAULT ''COMPLETED'' NOT NULL,
        CREATED_BY      VARCHAR2(80) DEFAULT ''SYSTEM'' NOT NULL,
        CREATED_ON      DATE DEFAULT SYSDATE NOT NULL
      )';
  END IF;
END;
/

-- 4. T_ULIP_PARTIAL_WITHDRAWAL
DECLARE
  v_cnt NUMBER;
BEGIN
  SELECT COUNT(*) INTO v_cnt FROM USER_TABLES WHERE TABLE_NAME = 'T_ULIP_PARTIAL_WITHDRAWAL';
  IF v_cnt = 0 THEN
    EXECUTE IMMEDIATE '
      CREATE TABLE T_ULIP_PARTIAL_WITHDRAWAL (
        WITHDRAWAL_ID          NUMBER(10) PRIMARY KEY,
        WITHDRAWAL_NO          VARCHAR2(40) UNIQUE NOT NULL,
        POL_NO                 VARCHAR2(50) NOT NULL,
        FUND_CODE              VARCHAR2(30) NOT NULL,
        REQUEST_DATE           DATE DEFAULT SYSDATE NOT NULL,
        WITHDRAWAL_AMOUNT      NUMBER(18,2) NOT NULL,
        NAV_PRICE              NUMBER(14,4) NOT NULL,
        UNITS_REDEEMED         NUMBER(18,4) NOT NULL,
        WITHDRAWAL_CHARGE_PCT  NUMBER(6,2) DEFAULT 0 NOT NULL,
        WITHDRAWAL_CHARGE_AMT  NUMBER(18,2) DEFAULT 0 NOT NULL,
        NET_PAYABLE_AMOUNT     NUMBER(18,2) NOT NULL,
        REMAINING_FUND_VALUE   NUMBER(18,2) DEFAULT 0 NOT NULL,
        STATUS                 VARCHAR2(20) DEFAULT ''SETTLED'' NOT NULL,
        REMARKS                VARCHAR2(500),
        CREATED_BY             VARCHAR2(80) DEFAULT ''SYSTEM'' NOT NULL,
        CREATED_ON             DATE DEFAULT SYSDATE NOT NULL
      )';
  END IF;
END;
/

-- 5. T_ULIP_UNIT_REDEMPTION
DECLARE
  v_cnt NUMBER;
BEGIN
  SELECT COUNT(*) INTO v_cnt FROM USER_TABLES WHERE TABLE_NAME = 'T_ULIP_UNIT_REDEMPTION';
  IF v_cnt = 0 THEN
    EXECUTE IMMEDIATE '
      CREATE TABLE T_ULIP_UNIT_REDEMPTION (
        REDEMPTION_ID          NUMBER(10) PRIMARY KEY,
        REDEMPTION_NO          VARCHAR2(40) UNIQUE NOT NULL,
        POL_NO                 VARCHAR2(50) NOT NULL,
        REDEMPTION_TYPE        VARCHAR2(25) DEFAULT ''PARTIAL_FUND'' NOT NULL,
        FUND_CODE              VARCHAR2(30),
        REQUEST_DATE           DATE DEFAULT SYSDATE NOT NULL,
        UNITS_REDEEMED         NUMBER(18,4) NOT NULL,
        NAV_PRICE              NUMBER(14,4) NOT NULL,
        GROSS_AMOUNT           NUMBER(18,2) NOT NULL,
        REDEMPTION_CHARGE_PCT  NUMBER(6,2) DEFAULT 0 NOT NULL,
        REDEMPTION_CHARGE_AMT  NUMBER(18,2) DEFAULT 0 NOT NULL,
        NET_PAYOUT_AMOUNT      NUMBER(18,2) NOT NULL,
        STATUS                 VARCHAR2(20) DEFAULT ''SETTLED'' NOT NULL,
        REMARKS                VARCHAR2(500),
        CREATED_BY             VARCHAR2(80) DEFAULT ''SYSTEM'' NOT NULL,
        CREATED_ON             DATE DEFAULT SYSDATE NOT NULL
      )';
  END IF;
END;
/

-- 6. T_ULIP_UNIT_LEDGER
DECLARE
  v_cnt NUMBER;
BEGIN
  SELECT COUNT(*) INTO v_cnt FROM USER_TABLES WHERE TABLE_NAME = 'T_ULIP_UNIT_LEDGER';
  IF v_cnt = 0 THEN
    EXECUTE IMMEDIATE '
      CREATE TABLE T_ULIP_UNIT_LEDGER (
        LEDGER_ID    NUMBER(10) PRIMARY KEY,
        POL_NO       VARCHAR2(50) NOT NULL,
        TXN_REF_NO   VARCHAR2(50) NOT NULL,
        TXN_TYPE     VARCHAR2(30) NOT NULL,
        FUND_CODE    VARCHAR2(30) NOT NULL,
        UNITS_DELTA  NUMBER(18,4) NOT NULL,
        NAV_PRICE    NUMBER(14,4) NOT NULL,
        AMOUNT       NUMBER(18,2) NOT NULL,
        NARRATION    VARCHAR2(500),
        CREATED_BY   VARCHAR2(80) DEFAULT ''SYSTEM'' NOT NULL,
        CREATED_ON   DATE DEFAULT SYSDATE NOT NULL
      )';
  END IF;
END;
/

-- 7. Add Sidebar Menu Entry: Unit Linked Operations under Policy Administration
MERGE INTO MTBL_MENU m
USING (SELECT 'ULIP_OPERATIONS' AS MENU_ID FROM DUAL) s
ON (m.MENU_ID = s.MENU_ID)
WHEN NOT MATCHED THEN
  INSERT (MENU_ID, MENU_NAME, MENU_PARENT_ID, MENU_SEQ_NO, MENU_PATH, MENU_ICON, IS_ACTIVE, CREATED_BY, CREATED_AT)
  VALUES ('ULIP_OPERATIONS', 'Unit Linked Operations', 'POLICY_ADMIN', 4, '/policy-administration/unit-linked', 'Layers', 'Y', 'SYSTEM', SYSDATE)
WHEN MATCHED THEN
  UPDATE SET MENU_NAME = 'Unit Linked Operations',
             MENU_PARENT_ID = 'POLICY_ADMIN',
             MENU_PATH = '/policy-administration/unit-linked',
             IS_ACTIVE = 'Y';

COMMIT;

-- 8. Restructured PKG_VUL_ILLUSTRATION (adds Planned Withdrawals + Net Redemption Value)
CREATE OR REPLACE PACKAGE PKG_VUL_ILLUSTRATION AS
  PROCEDURE SP_BUILD_VUL_BI(
    P_PROD_CODE            IN  VARCHAR2,
    P_AGE                  IN  NUMBER,
    P_GENDER               IN  VARCHAR2 DEFAULT 'M',
    P_TERM                 IN  NUMBER,
    P_SUM_ASSURED          IN  NUMBER,
    P_INITIAL_PREMIUM      IN  NUMBER   DEFAULT NULL,
    P_ESCALATION_RATE      IN  NUMBER   DEFAULT NULL,
    P_ESCALATION_TYPE      IN  VARCHAR2 DEFAULT NULL,
    P_ESCALATION_MAX_YRS   IN  NUMBER   DEFAULT NULL,
    P_DEATH_BENEFIT_OPT    IN  VARCHAR2 DEFAULT NULL,
    P_LOW_RATE             IN  NUMBER   DEFAULT NULL,
    P_HIGH_RATE            IN  NUMBER   DEFAULT NULL,
    P_WITHDRAWAL_START_YR  IN  NUMBER   DEFAULT NULL,
    P_WITHDRAWAL_ANNUAL    IN  NUMBER   DEFAULT NULL,
    P_OUT_PROD_NAME        OUT VARCHAR2,
    P_OUT_INITIAL_PREM     OUT NUMBER,
    P_OUT_ESCALATION_RATE  OUT NUMBER,
    P_OUT_ESCALATION_TYPE  OUT VARCHAR2,
    P_OUT_DEATH_OPT        OUT VARCHAR2,
    P_OUT_LOW_RATE         OUT NUMBER,
    P_OUT_HIGH_RATE        OUT NUMBER,
    P_OUT_TOTAL_PREM       OUT NUMBER,
    P_OUT_TOTAL_WITHDRAWN  OUT NUMBER,
    P_OUT_MATURITY_LOW     OUT NUMBER,
    P_OUT_MATURITY_HIGH    OUT NUMBER,
    P_CURSOR               OUT SYS_REFCURSOR
  );
END PKG_VUL_ILLUSTRATION;
/

CREATE OR REPLACE PACKAGE BODY PKG_VUL_ILLUSTRATION AS
  FUNCTION FN_COI_RATE_PER_1000(p_age NUMBER, p_gender VARCHAR2, p_factor NUMBER) RETURN NUMBER IS
    v_base NUMBER;
  BEGIN
    IF p_age <= 25 THEN
      v_base := 1.15;
    ELSIF p_age <= 35 THEN
      v_base := 1.15 + (p_age - 25) * 0.08;
    ELSIF p_age <= 45 THEN
      v_base := 1.95 + (p_age - 35) * 0.22;
    ELSIF p_age <= 55 THEN
      v_base := 4.15 + (p_age - 45) * 0.55;
    ELSIF p_age <= 65 THEN
      v_base := 9.65 + (p_age - 55) * 1.15;
    ELSE
      v_base := 21.15 + (p_age - 65) * 2.10;
    END IF;
    IF UPPER(NVL(p_gender, 'M')) = 'F' THEN
      v_base := v_base * 0.88;
    END IF;
    RETURN ROUND(v_base * NVL(p_factor, 1.00), 4);
  END;

  PROCEDURE SP_BUILD_VUL_BI(
    P_PROD_CODE            IN  VARCHAR2,
    P_AGE                  IN  NUMBER,
    P_GENDER               IN  VARCHAR2 DEFAULT 'M',
    P_TERM                 IN  NUMBER,
    P_SUM_ASSURED          IN  NUMBER,
    P_INITIAL_PREMIUM      IN  NUMBER   DEFAULT NULL,
    P_ESCALATION_RATE      IN  NUMBER   DEFAULT NULL,
    P_ESCALATION_TYPE      IN  VARCHAR2 DEFAULT NULL,
    P_ESCALATION_MAX_YRS   IN  NUMBER   DEFAULT NULL,
    P_DEATH_BENEFIT_OPT    IN  VARCHAR2 DEFAULT NULL,
    P_LOW_RATE             IN  NUMBER   DEFAULT NULL,
    P_HIGH_RATE            IN  NUMBER   DEFAULT NULL,
    P_WITHDRAWAL_START_YR  IN  NUMBER   DEFAULT NULL,
    P_WITHDRAWAL_ANNUAL    IN  NUMBER   DEFAULT NULL,
    P_OUT_PROD_NAME        OUT VARCHAR2,
    P_OUT_INITIAL_PREM     OUT NUMBER,
    P_OUT_ESCALATION_RATE  OUT NUMBER,
    P_OUT_ESCALATION_TYPE  OUT VARCHAR2,
    P_OUT_DEATH_OPT        OUT VARCHAR2,
    P_OUT_LOW_RATE         OUT NUMBER,
    P_OUT_HIGH_RATE        OUT NUMBER,
    P_OUT_TOTAL_PREM       OUT NUMBER,
    P_OUT_TOTAL_WITHDRAWN  OUT NUMBER,
    P_OUT_MATURITY_LOW     OUT NUMBER,
    P_OUT_MATURITY_HIGH    OUT NUMBER,
    P_CURSOR               OUT SYS_REFCURSOR
  ) IS
    v_prod_name      VARCHAR2(200);
    v_esc_yn         VARCHAR2(1)  := 'Y';
    v_esc_rate       NUMBER(6,2)  := 5.00;
    v_esc_type       VARCHAR2(15) := 'COMPOUND';
    v_esc_max_yrs    NUMBER(3)    := 10;
    v_def_alloc_pct  NUMBER(6,2)  := 5.00;
    v_admin_monthly  NUMBER(12,2) := 100.00;
    v_fmc_pct        NUMBER(6,2)  := 1.35;
    v_mort_factor    NUMBER(6,2)  := 1.00;
    v_death_opt      VARCHAR2(15) := 'OPTION_B';
    v_low_rate       NUMBER(6,2)  := 4.00;
    v_high_rate      NUMBER(6,2)  := 8.00;
    v_init_prem      NUMBER(18,2);

    v_term           NUMBER := GREATEST(1, LEAST(50, NVL(P_TERM, 10)));
    v_sa             NUMBER := GREATEST(0, NVL(P_SUM_ASSURED, 0));
    v_age            NUMBER := GREATEST(1, NVL(P_AGE, 30));
    v_wd_start       NUMBER := NVL(P_WITHDRAWAL_START_YR, 6);
    v_wd_annual      NUMBER := GREATEST(0, NVL(P_WITHDRAWAL_ANNUAL, 0));

    v_fv_low         NUMBER := 0;
    v_fv_high        NUMBER := 0;
    v_cum_prem       NUMBER := 0;
    v_cum_wd_low     NUMBER := 0;
    v_cum_wd_high    NUMBER := 0;

    v_yr_prem        NUMBER;
    v_esc_step       NUMBER;
    v_alloc_pct      NUMBER;
    v_surr_pct       NUMBER;
    v_alloc_amt      NUMBER;
    v_net_inv        NUMBER;
    v_admin_yr       NUMBER;
    v_coi_rate       NUMBER;
    v_sar_low        NUMBER;
    v_sar_high       NUMBER;
    v_coi_low        NUMBER;
    v_coi_high       NUMBER;
    v_pre_low        NUMBER;
    v_pre_high       NUMBER;
    v_wd_low         NUMBER;
    v_wd_high        NUMBER;
    v_fmc_low        NUMBER;
    v_fmc_high       NUMBER;
    v_red_chg_low    NUMBER;
    v_red_chg_high   NUMBER;
    v_sv_low         NUMBER;
    v_sv_high        NUMBER;
    v_db_low         NUMBER;
    v_db_high        NUMBER;
    v_mat_low        NUMBER;
    v_mat_high       NUMBER;

    v_sql            CLOB := '';
    v_first          BOOLEAN := TRUE;
  BEGIN
    BEGIN
      SELECT PROD_NAME,
             NVL(PROD_ESCALATION_YN, 'N'),
             NVL(PROD_ESCALATION_RATE, 0),
             NVL(PROD_ESCALATION_TYPE, 'COMPOUND'),
             NVL(PROD_ESCALATION_MAX_YRS, v_term),
             NVL(PROD_ALLOC_CHARGE_PCT, 5.00),
             NVL(PROD_ADMIN_FEE_MONTHLY, 100.00),
             NVL(PROD_FMC_PCT, 1.35),
             NVL(PROD_MORTALITY_FACTOR, 1.00),
             NVL(PROD_DEATH_BENEFIT_OPT, 'OPTION_B'),
             NVL(PROD_PROJ_LOW_RATE, 4.00),
             NVL(PROD_PROJ_HIGH_RATE, 8.00)
        INTO v_prod_name, v_esc_yn, v_esc_rate, v_esc_type, v_esc_max_yrs,
             v_def_alloc_pct, v_admin_monthly, v_fmc_pct, v_mort_factor,
             v_death_opt, v_low_rate, v_high_rate
        FROM MTBL_PRODUCT
       WHERE UPPER(PROD_CODE) = UPPER(P_PROD_CODE);
    EXCEPTION
      WHEN NO_DATA_FOUND THEN
        v_prod_name := NVL(P_PROD_CODE, 'Unit Linked Life Plan');
    END;

    IF P_ESCALATION_RATE IS NOT NULL THEN
      v_esc_rate := GREATEST(0, P_ESCALATION_RATE);
      v_esc_yn := CASE WHEN v_esc_rate > 0 THEN 'Y' ELSE 'N' END;
    END IF;
    IF P_ESCALATION_TYPE IS NOT NULL THEN
      v_esc_type := UPPER(TRIM(P_ESCALATION_TYPE));
    END IF;
    IF P_ESCALATION_MAX_YRS IS NOT NULL AND P_ESCALATION_MAX_YRS > 0 THEN
      v_esc_max_yrs := P_ESCALATION_MAX_YRS;
    END IF;
    IF P_DEATH_BENEFIT_OPT IS NOT NULL THEN
      v_death_opt := UPPER(TRIM(P_DEATH_BENEFIT_OPT));
    END IF;
    IF P_LOW_RATE IS NOT NULL THEN
      v_low_rate := P_LOW_RATE;
    END IF;
    IF P_HIGH_RATE IS NOT NULL THEN
      v_high_rate := P_HIGH_RATE;
    END IF;

    IF P_INITIAL_PREMIUM IS NOT NULL AND P_INITIAL_PREMIUM > 0 THEN
      v_init_prem := ROUND(P_INITIAL_PREMIUM, 2);
    ELSE
      v_init_prem := ROUND(GREATEST(12000, v_sa * 0.10), 2);
    END IF;

    v_admin_yr := ROUND(v_admin_monthly * 12, 2);

    FOR y IN 1 .. v_term LOOP
      IF v_esc_yn = 'Y' AND v_esc_rate > 0 THEN
        v_esc_step := LEAST(y - 1, GREATEST(0, NVL(v_esc_max_yrs, v_term) - 1));
        IF v_esc_type = 'SIMPLE' THEN
          v_yr_prem := ROUND(v_init_prem * (1 + (v_esc_rate / 100) * v_esc_step), 2);
        ELSE
          v_yr_prem := ROUND(v_init_prem * POWER(1 + (v_esc_rate / 100), v_esc_step), 2);
        END IF;
      ELSE
        v_yr_prem := v_init_prem;
      END IF;

      v_cum_prem := ROUND(v_cum_prem + v_yr_prem, 2);

      BEGIN
        SELECT ALLOC_CHARGE_PCT, SURRENDER_CHARGE_PCT
          INTO v_alloc_pct, v_surr_pct
          FROM MTBL_VUL_CHARGE_TIER
         WHERE UPPER(PROD_CODE) = UPPER(P_PROD_CODE)
           AND IS_ACTIVE = 'Y'
           AND y BETWEEN POLICY_YEAR_FROM AND POLICY_YEAR_TO
           AND ROWNUM = 1;
      EXCEPTION
        WHEN NO_DATA_FOUND THEN
          v_alloc_pct := v_def_alloc_pct;
          v_surr_pct  := CASE WHEN y = 1 THEN 20 WHEN y = 2 THEN 15 WHEN y = 3 THEN 10 WHEN y <= 5 THEN 5 ELSE 0 END;
      END;

      v_alloc_amt := ROUND(v_yr_prem * (v_alloc_pct / 100), 2);
      v_net_inv   := ROUND(v_yr_prem - v_alloc_amt, 2);

      v_coi_rate := FN_COI_RATE_PER_1000(v_age + y - 1, P_GENDER, v_mort_factor);
      IF v_death_opt = 'OPTION_B' THEN
        v_sar_low  := v_sa;
        v_sar_high := v_sa;
      ELSE
        v_sar_low  := GREATEST(0, v_sa - (v_fv_low + v_net_inv));
        v_sar_high := GREATEST(0, v_sa - (v_fv_high + v_net_inv));
      END IF;

      v_coi_low  := ROUND((v_sar_low / 1000) * v_coi_rate, 2);
      v_coi_high := ROUND((v_sar_high / 1000) * v_coi_rate, 2);

      v_pre_low  := GREATEST(0, v_fv_low + v_net_inv - v_admin_yr - v_coi_low);
      v_pre_high := GREATEST(0, v_fv_high + v_net_inv - v_admin_yr - v_coi_high);

      -- Planned Partial Withdrawal (capped at 75% of available pre-growth fund value to keep policy active)
      IF v_wd_annual > 0 AND y >= v_wd_start AND y < v_term THEN
        v_wd_low  := ROUND(LEAST(v_wd_annual, v_pre_low * 0.75), 2);
        v_wd_high := ROUND(LEAST(v_wd_annual, v_pre_high * 0.75), 2);
      ELSE
        v_wd_low  := 0;
        v_wd_high := 0;
      END IF;

      v_cum_wd_low  := ROUND(v_cum_wd_low + v_wd_low, 2);
      v_cum_wd_high := ROUND(v_cum_wd_high + v_wd_high, 2);

      v_pre_low  := GREATEST(0, v_pre_low - v_wd_low);
      v_pre_high := GREATEST(0, v_pre_high - v_wd_high);

      v_fmc_low  := ROUND(v_pre_low * (v_fmc_pct / 100), 2);
      v_fmc_high := ROUND(v_pre_high * (v_fmc_pct / 100), 2);

      v_fv_low   := ROUND(GREATEST(0, (v_pre_low - v_fmc_low) * (1 + v_low_rate / 100)), 2);
      v_fv_high  := ROUND(GREATEST(0, (v_pre_high - v_fmc_high) * (1 + v_high_rate / 100)), 2);

      v_red_chg_low  := ROUND(v_fv_low * (v_surr_pct / 100), 2);
      v_red_chg_high := ROUND(v_fv_high * (v_surr_pct / 100), 2);

      v_sv_low   := ROUND(v_fv_low - v_red_chg_low, 2);
      v_sv_high  := ROUND(v_fv_high - v_red_chg_high, 2);

      IF v_death_opt = 'OPTION_B' THEN
        v_db_low  := ROUND(v_sa + v_fv_low, 2);
        v_db_high := ROUND(v_sa + v_fv_high, 2);
      ELSE
        v_db_low  := ROUND(GREATEST(v_sa, v_fv_low), 2);
        v_db_high := ROUND(GREATEST(v_sa, v_fv_high), 2);
      END IF;

      v_mat_low  := CASE WHEN y = v_term THEN v_fv_low ELSE 0 END;
      v_mat_high := CASE WHEN y = v_term THEN v_fv_high ELSE 0 END;

      IF NOT v_first THEN
        v_sql := v_sql || ' UNION ALL ';
      END IF;
      v_first := FALSE;

      v_sql := v_sql ||
        'SELECT ' || y || ' AS POLICY_YEAR, ' ||
        (v_age + y - 1) || ' AS ATTAINED_AGE, ' ||
        TO_CHAR(v_yr_prem, 'FM9999999999990.00') || ' AS YEARLY_PREMIUM, ' ||
        TO_CHAR(v_cum_prem, 'FM9999999999990.00') || ' AS CUMULATIVE_PREMIUM, ' ||
        TO_CHAR(v_alloc_pct, 'FM990.00') || ' AS ALLOC_CHARGE_PCT, ' ||
        TO_CHAR(v_alloc_amt, 'FM9999999999990.00') || ' AS ALLOC_CHARGE_AMT, ' ||
        TO_CHAR(v_net_inv, 'FM9999999999990.00') || ' AS NET_INVESTED_PREM, ' ||
        TO_CHAR(v_admin_yr, 'FM9999999999990.00') || ' AS ADMIN_FEE, ' ||
        TO_CHAR(v_coi_low, 'FM9999999999990.00') || ' AS MORTALITY_CHARGE_LOW, ' ||
        TO_CHAR(v_coi_high, 'FM9999999999990.00') || ' AS MORTALITY_CHARGE_HIGH, ' ||
        TO_CHAR(v_fmc_low, 'FM9999999999990.00') || ' AS FMC_LOW, ' ||
        TO_CHAR(v_fmc_high, 'FM9999999999990.00') || ' AS FMC_HIGH, ' ||
        TO_CHAR(v_wd_low, 'FM9999999999990.00') || ' AS PLANNED_WITHDRAWAL_LOW, ' ||
        TO_CHAR(v_wd_high, 'FM9999999999990.00') || ' AS PLANNED_WITHDRAWAL_HIGH, ' ||
        TO_CHAR(v_surr_pct, 'FM990.00') || ' AS SURRENDER_CHARGE_PCT, ' ||
        TO_CHAR(v_red_chg_low, 'FM9999999999990.00') || ' AS REDEMPTION_CHARGE_LOW, ' ||
        TO_CHAR(v_red_chg_high, 'FM9999999999990.00') || ' AS REDEMPTION_CHARGE_HIGH, ' ||
        TO_CHAR(v_fv_low, 'FM9999999999990.00') || ' AS FUND_VALUE_LOW, ' ||
        TO_CHAR(v_sv_low, 'FM9999999999990.00') || ' AS SURRENDER_VALUE_LOW, ' ||
        TO_CHAR(v_db_low, 'FM9999999999990.00') || ' AS DEATH_BENEFIT_LOW, ' ||
        TO_CHAR(v_fv_high, 'FM9999999999990.00') || ' AS FUND_VALUE_HIGH, ' ||
        TO_CHAR(v_sv_high, 'FM9999999999990.00') || ' AS SURRENDER_VALUE_HIGH, ' ||
        TO_CHAR(v_db_high, 'FM9999999999990.00') || ' AS DEATH_BENEFIT_HIGH, ' ||
        TO_CHAR(v_mat_low, 'FM9999999999990.00') || ' AS MATURITY_VALUE_LOW, ' ||
        TO_CHAR(v_mat_high, 'FM9999999999990.00') || ' AS MATURITY_VALUE_HIGH FROM DUAL';
    END LOOP;

    P_OUT_PROD_NAME       := v_prod_name;
    P_OUT_INITIAL_PREM    := v_init_prem;
    P_OUT_ESCALATION_RATE := v_esc_rate;
    P_OUT_ESCALATION_TYPE := v_esc_type;
    P_OUT_DEATH_OPT       := v_death_opt;
    P_OUT_LOW_RATE        := v_low_rate;
    P_OUT_HIGH_RATE       := v_high_rate;
    P_OUT_TOTAL_PREM      := v_cum_prem;
    P_OUT_TOTAL_WITHDRAWN := v_cum_wd_high;
    P_OUT_MATURITY_LOW    := v_fv_low;
    P_OUT_MATURITY_HIGH   := v_fv_high;

    OPEN P_CURSOR FOR v_sql;
  END SP_BUILD_VUL_BI;
END PKG_VUL_ILLUSTRATION;
/

SHOW ERRORS PACKAGE PKG_VUL_ILLUSTRATION;
SHOW ERRORS PACKAGE BODY PKG_VUL_ILLUSTRATION;

EXIT;

SET DEFINE OFF;
-- ============================================================================
-- KINSURE Life Core - Variable Universal Life (VUL) Product Schema & Engine
-- 1. Extends MTBL_PRODUCT with Fund-Linked & Escalation Premium parameters
-- 2. Creates MTBL_VUL_PROD_FUND (Product-to-Fund mapping & allocations)
-- 3. Creates MTBL_VUL_CHARGE_TIER (Year-wise Allocation & Surrender Charges)
-- 4. Seeds VUL001 (Variable Universal Life Wealth Escalator) into MTBL_PRODUCT
-- 5. Creates PKG_VUL_ILLUSTRATION.SP_BUILD_VUL_BI (Escalation + Dual-Rate BI)
-- ============================================================================

-- 1. Extend MTBL_PRODUCT with VUL & Escalation Premium columns (idempotent)
DECLARE
  PROCEDURE add_col(p_col VARCHAR2, p_def VARCHAR2) IS
    v_cnt NUMBER;
  BEGIN
    SELECT COUNT(*) INTO v_cnt FROM USER_TAB_COLUMNS
     WHERE TABLE_NAME = 'MTBL_PRODUCT' AND COLUMN_NAME = UPPER(p_col);
    IF v_cnt = 0 THEN
      EXECUTE IMMEDIATE 'ALTER TABLE MTBL_PRODUCT ADD (' || p_col || ' ' || p_def || ')';
    END IF;
  END;
BEGIN
  add_col('PROD_FUND_LINKED_YN',    'VARCHAR2(1) DEFAULT ''N'' NOT NULL');
  add_col('PROD_ESCALATION_YN',     'VARCHAR2(1) DEFAULT ''N'' NOT NULL');
  add_col('PROD_ESCALATION_RATE',   'NUMBER(6,2) DEFAULT 0');
  add_col('PROD_ESCALATION_TYPE',   'VARCHAR2(15) DEFAULT ''COMPOUND''');
  add_col('PROD_ESCALATION_MAX_YRS','NUMBER(3)');
  add_col('PROD_ALLOC_CHARGE_PCT',  'NUMBER(6,2) DEFAULT 5.00');
  add_col('PROD_ADMIN_FEE_MONTHLY', 'NUMBER(12,2) DEFAULT 100.00');
  add_col('PROD_FMC_PCT',           'NUMBER(6,2) DEFAULT 1.35');
  add_col('PROD_MORTALITY_FACTOR',  'NUMBER(6,2) DEFAULT 1.00');
  add_col('PROD_DEATH_BENEFIT_OPT', 'VARCHAR2(15) DEFAULT ''OPTION_A''');
  add_col('PROD_PROJ_LOW_RATE',     'NUMBER(6,2) DEFAULT 4.00');
  add_col('PROD_PROJ_HIGH_RATE',    'NUMBER(6,2) DEFAULT 8.00');
END;
/

-- 2. Create MTBL_VUL_PROD_FUND & sequence (idempotent)
DECLARE
  v_cnt NUMBER;
BEGIN
  SELECT COUNT(*) INTO v_cnt FROM USER_SEQUENCES WHERE SEQUENCE_NAME = 'SEQ_VUL_PROD_FUND_ID';
  IF v_cnt = 0 THEN
    EXECUTE IMMEDIATE 'CREATE SEQUENCE SEQ_VUL_PROD_FUND_ID START WITH 1 INCREMENT BY 1 NOCACHE';
  END IF;

  SELECT COUNT(*) INTO v_cnt FROM USER_TABLES WHERE TABLE_NAME = 'MTBL_VUL_PROD_FUND';
  IF v_cnt = 0 THEN
    EXECUTE IMMEDIATE '
      CREATE TABLE MTBL_VUL_PROD_FUND (
        VPF_ID            NUMBER(10) PRIMARY KEY,
        PROD_CODE         VARCHAR2(20) NOT NULL,
        FUND_CODE         VARCHAR2(30) NOT NULL,
        DEFAULT_ALLOC_PCT NUMBER(6,2) DEFAULT 0 NOT NULL,
        MIN_ALLOC_PCT     NUMBER(6,2) DEFAULT 0 NOT NULL,
        MAX_ALLOC_PCT     NUMBER(6,2) DEFAULT 100 NOT NULL,
        FMC_OVERRIDE_PCT  NUMBER(6,2),
        IS_ACTIVE         VARCHAR2(1) DEFAULT ''Y'' NOT NULL,
        CREATED_BY        VARCHAR2(50) DEFAULT ''SYSTEM'',
        CREATED_ON        DATE DEFAULT SYSDATE,
        MODIFIED_BY       VARCHAR2(50),
        MODIFIED_ON       DATE,
        CONSTRAINT UK_VUL_PROD_FUND UNIQUE (PROD_CODE, FUND_CODE),
        CONSTRAINT FK_VPF_PROD FOREIGN KEY (PROD_CODE) REFERENCES MTBL_PRODUCT(PROD_CODE) ON DELETE CASCADE
      )';
  END IF;
END;
/

-- 3. Create MTBL_VUL_CHARGE_TIER & sequence (idempotent)
DECLARE
  v_cnt NUMBER;
BEGIN
  SELECT COUNT(*) INTO v_cnt FROM USER_SEQUENCES WHERE SEQUENCE_NAME = 'SEQ_VUL_CHARGE_TIER_ID';
  IF v_cnt = 0 THEN
    EXECUTE IMMEDIATE 'CREATE SEQUENCE SEQ_VUL_CHARGE_TIER_ID START WITH 1 INCREMENT BY 1 NOCACHE';
  END IF;

  SELECT COUNT(*) INTO v_cnt FROM USER_TABLES WHERE TABLE_NAME = 'MTBL_VUL_CHARGE_TIER';
  IF v_cnt = 0 THEN
    EXECUTE IMMEDIATE '
      CREATE TABLE MTBL_VUL_CHARGE_TIER (
        VCT_ID               NUMBER(10) PRIMARY KEY,
        PROD_CODE            VARCHAR2(20) NOT NULL,
        POLICY_YEAR_FROM     NUMBER(3) NOT NULL,
        POLICY_YEAR_TO       NUMBER(3) NOT NULL,
        ALLOC_CHARGE_PCT     NUMBER(6,2) DEFAULT 0 NOT NULL,
        SURRENDER_CHARGE_PCT NUMBER(6,2) DEFAULT 0 NOT NULL,
        IS_ACTIVE            VARCHAR2(1) DEFAULT ''Y'' NOT NULL,
        CREATED_BY           VARCHAR2(50) DEFAULT ''SYSTEM'',
        CREATED_ON           DATE DEFAULT SYSDATE,
        CONSTRAINT FK_VCT_PROD FOREIGN KEY (PROD_CODE) REFERENCES MTBL_PRODUCT(PROD_CODE) ON DELETE CASCADE
      )';
  END IF;
END;
/

-- 4. Seed VUL001 Product into MTBL_PRODUCT (as part of existing Product Configuration)
MERGE INTO MTBL_PRODUCT t
USING (SELECT 'VUL001' AS PROD_CODE FROM DUAL) s
ON (t.PROD_CODE = s.PROD_CODE)
WHEN NOT MATCHED THEN
  INSERT (
    PROD_CODE, PROD_NAME, PROD_TYPE, PROD_TERM_FM, PROD_TERM_TO,
    PROD_MIN_AGE, PROD_MAX_AGE, PROD_AGE_CALC_MTHD, PROD_JOINT_LIFE_YN,
    PROD_PERIOD_MULTIPLE, PROD_VALID_FM_DT, PROD_CREATED_BY, PROD_CREATED_ON,
    PROD_COOLOFF_DAYS, PROD_MIN_SA, PROD_MAX_SA, PROD_SURR_YN, PROD_SURR_YEARS,
    PROD_LOAN_YN, PROD_MAT_YN, PROD_WITHDRAW_YN, PROD_LOB, PROD_BONUS_CALC_MTHD,
    PROD_FUND_LINKED_YN, PROD_ESCALATION_YN, PROD_ESCALATION_RATE, PROD_ESCALATION_TYPE,
    PROD_ESCALATION_MAX_YRS, PROD_ALLOC_CHARGE_PCT, PROD_ADMIN_FEE_MONTHLY,
    PROD_FMC_PCT, PROD_MORTALITY_FACTOR, PROD_DEATH_BENEFIT_OPT,
    PROD_PROJ_LOW_RATE, PROD_PROJ_HIGH_RATE
  ) VALUES (
    'VUL001', 'Variable Universal Life Wealth Escalator', 'VUL', 10, 30,
    18, 60, 'ANB', 'N',
    1, TRUNC(SYSDATE), 'SYSTEM', SYSDATE,
    15, 250000, 25000000, 'Y', 3,
    'N', 'Y', 'Y', 'IL', 'MONTHLY',
    'Y', 'Y', 5.00, 'COMPOUND',
    10, 5.00, 100.00,
    1.35, 1.00, 'OPTION_B',
    4.00, 8.00
  );

-- Seed default fund allocations for VUL001 (50% Equity Growth, 30% Balanced, 20% Sovereign Debt)
MERGE INTO MTBL_VUL_PROD_FUND t
USING (
  SELECT 'VUL001' AS PROD_CODE, 'EQ-GROWTH' AS FUND_CODE, 50 AS DEF_PCT, 0 AS MIN_PCT, 100 AS MAX_PCT FROM DUAL UNION ALL
  SELECT 'VUL001', 'BAL-OPT',   30, 0, 100 FROM DUAL UNION ALL
  SELECT 'VUL001', 'DEBT-SEC',  20, 0, 100 FROM DUAL
) s
ON (t.PROD_CODE = s.PROD_CODE AND t.FUND_CODE = s.FUND_CODE)
WHEN NOT MATCHED THEN
  INSERT (VPF_ID, PROD_CODE, FUND_CODE, DEFAULT_ALLOC_PCT, MIN_ALLOC_PCT, MAX_ALLOC_PCT, IS_ACTIVE, CREATED_BY, CREATED_ON)
  VALUES (SEQ_VUL_PROD_FUND_ID.NEXTVAL, s.PROD_CODE, s.FUND_CODE, s.DEF_PCT, s.MIN_PCT, s.MAX_PCT, 'Y', 'SYSTEM', SYSDATE);

-- Seed year-wise Allocation & Surrender Charge tiers for VUL001
DECLARE
  v_cnt NUMBER;
BEGIN
  SELECT COUNT(*) INTO v_cnt FROM MTBL_VUL_CHARGE_TIER WHERE PROD_CODE = 'VUL001';
  IF v_cnt = 0 THEN
    INSERT INTO MTBL_VUL_CHARGE_TIER (VCT_ID, PROD_CODE, POLICY_YEAR_FROM, POLICY_YEAR_TO, ALLOC_CHARGE_PCT, SURRENDER_CHARGE_PCT, IS_ACTIVE, CREATED_BY, CREATED_ON)
    VALUES (SEQ_VUL_CHARGE_TIER_ID.NEXTVAL, 'VUL001', 1, 1, 8.00, 20.00, 'Y', 'SYSTEM', SYSDATE);
    INSERT INTO MTBL_VUL_CHARGE_TIER (VCT_ID, PROD_CODE, POLICY_YEAR_FROM, POLICY_YEAR_TO, ALLOC_CHARGE_PCT, SURRENDER_CHARGE_PCT, IS_ACTIVE, CREATED_BY, CREATED_ON)
    VALUES (SEQ_VUL_CHARGE_TIER_ID.NEXTVAL, 'VUL001', 2, 2, 5.00, 15.00, 'Y', 'SYSTEM', SYSDATE);
    INSERT INTO MTBL_VUL_CHARGE_TIER (VCT_ID, PROD_CODE, POLICY_YEAR_FROM, POLICY_YEAR_TO, ALLOC_CHARGE_PCT, SURRENDER_CHARGE_PCT, IS_ACTIVE, CREATED_BY, CREATED_ON)
    VALUES (SEQ_VUL_CHARGE_TIER_ID.NEXTVAL, 'VUL001', 3, 3, 4.00, 10.00, 'Y', 'SYSTEM', SYSDATE);
    INSERT INTO MTBL_VUL_CHARGE_TIER (VCT_ID, PROD_CODE, POLICY_YEAR_FROM, POLICY_YEAR_TO, ALLOC_CHARGE_PCT, SURRENDER_CHARGE_PCT, IS_ACTIVE, CREATED_BY, CREATED_ON)
    VALUES (SEQ_VUL_CHARGE_TIER_ID.NEXTVAL, 'VUL001', 4, 5, 3.00, 5.00, 'Y', 'SYSTEM', SYSDATE);
    INSERT INTO MTBL_VUL_CHARGE_TIER (VCT_ID, PROD_CODE, POLICY_YEAR_FROM, POLICY_YEAR_TO, ALLOC_CHARGE_PCT, SURRENDER_CHARGE_PCT, IS_ACTIVE, CREATED_BY, CREATED_ON)
    VALUES (SEQ_VUL_CHARGE_TIER_ID.NEXTVAL, 'VUL001', 6, 30, 2.00, 0.00, 'Y', 'SYSTEM', SYSDATE);
  END IF;
END;
/

COMMIT;

-- 5. Dedicated PL/SQL Package: PKG_VUL_ILLUSTRATION
CREATE OR REPLACE PACKAGE PKG_VUL_ILLUSTRATION AS
  TYPE t_vul_bi_row IS RECORD (
    POLICY_YEAR             NUMBER(4),
    ATTAINED_AGE            NUMBER(4),
    YEARLY_PREMIUM          NUMBER(18,2),
    CUMULATIVE_PREMIUM      NUMBER(18,2),
    ALLOC_CHARGE_PCT        NUMBER(6,2),
    ALLOC_CHARGE_AMT        NUMBER(18,2),
    NET_INVESTED_PREM       NUMBER(18,2),
    ADMIN_FEE               NUMBER(18,2),
    MORTALITY_CHARGE_LOW    NUMBER(18,2),
    MORTALITY_CHARGE_HIGH   NUMBER(18,2),
    FMC_LOW                 NUMBER(18,2),
    FMC_HIGH                NUMBER(18,2),
    SURRENDER_CHARGE_PCT    NUMBER(6,2),
    FUND_VALUE_LOW          NUMBER(18,2),
    SURRENDER_VALUE_LOW     NUMBER(18,2),
    DEATH_BENEFIT_LOW       NUMBER(18,2),
    FUND_VALUE_HIGH         NUMBER(18,2),
    SURRENDER_VALUE_HIGH    NUMBER(18,2),
    DEATH_BENEFIT_HIGH      NUMBER(18,2),
    MATURITY_VALUE_LOW      NUMBER(18,2),
    MATURITY_VALUE_HIGH     NUMBER(18,2)
  );

  TYPE t_vul_bi_tab IS TABLE OF t_vul_bi_row;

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
    P_OUT_PROD_NAME        OUT VARCHAR2,
    P_OUT_INITIAL_PREM     OUT NUMBER,
    P_OUT_ESCALATION_RATE  OUT NUMBER,
    P_OUT_ESCALATION_TYPE  OUT VARCHAR2,
    P_OUT_DEATH_OPT        OUT VARCHAR2,
    P_OUT_LOW_RATE         OUT NUMBER,
    P_OUT_HIGH_RATE        OUT NUMBER,
    P_OUT_TOTAL_PREM       OUT NUMBER,
    P_OUT_MATURITY_LOW     OUT NUMBER,
    P_OUT_MATURITY_HIGH    OUT NUMBER,
    P_CURSOR               OUT SYS_REFCURSOR
  );
END PKG_VUL_ILLUSTRATION;
/

CREATE OR REPLACE PACKAGE BODY PKG_VUL_ILLUSTRATION AS
  -- Simple age-based mortality rate per 1,000 Sum at Risk (standard actuarial curve)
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
    P_OUT_PROD_NAME        OUT VARCHAR2,
    P_OUT_INITIAL_PREM     OUT NUMBER,
    P_OUT_ESCALATION_RATE  OUT NUMBER,
    P_OUT_ESCALATION_TYPE  OUT VARCHAR2,
    P_OUT_DEATH_OPT        OUT VARCHAR2,
    P_OUT_LOW_RATE         OUT NUMBER,
    P_OUT_HIGH_RATE        OUT NUMBER,
    P_OUT_TOTAL_PREM       OUT NUMBER,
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

    v_fv_low         NUMBER := 0;
    v_fv_high        NUMBER := 0;
    v_cum_prem       NUMBER := 0;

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
    v_fmc_low        NUMBER;
    v_fmc_high       NUMBER;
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
        v_prod_name := NVL(P_PROD_CODE, 'Variable Universal Life');
    END;

    -- Apply optional caller overrides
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

    -- Default initial annual premium: 10% of SA (or SA / 10) if not provided
    IF P_INITIAL_PREMIUM IS NOT NULL AND P_INITIAL_PREMIUM > 0 THEN
      v_init_prem := ROUND(P_INITIAL_PREMIUM, 2);
    ELSE
      v_init_prem := ROUND(GREATEST(12000, v_sa * 0.10), 2);
    END IF;

    v_admin_yr := ROUND(v_admin_monthly * 12, 2);

    FOR y IN 1 .. v_term LOOP
      -- Escalation Premium Logic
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

      -- Year-wise Allocation & Surrender Charge Tier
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

      -- Cost of Insurance (Mortality Charge)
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

      -- Fund growth (Low & High scenarios) net of Admin Fee, COI, and FMC
      v_pre_low  := GREATEST(0, v_fv_low + v_net_inv - v_admin_yr - v_coi_low);
      v_pre_high := GREATEST(0, v_fv_high + v_net_inv - v_admin_yr - v_coi_high);

      v_fmc_low  := ROUND(v_pre_low * (v_fmc_pct / 100), 2);
      v_fmc_high := ROUND(v_pre_high * (v_fmc_pct / 100), 2);

      v_fv_low   := ROUND(GREATEST(0, (v_pre_low - v_fmc_low) * (1 + v_low_rate / 100)), 2);
      v_fv_high  := ROUND(GREATEST(0, (v_pre_high - v_fmc_high) * (1 + v_high_rate / 100)), 2);

      -- Surrender Value = Fund Value * (1 - Surrender Charge %)
      v_sv_low   := ROUND(v_fv_low * (1 - v_surr_pct / 100), 2);
      v_sv_high  := ROUND(v_fv_high * (1 - v_surr_pct / 100), 2);

      -- Death Benefit (Option A: Max(SA, FV) | Option B: SA + FV)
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
        TO_CHAR(v_surr_pct, 'FM990.00') || ' AS SURRENDER_CHARGE_PCT, ' ||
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
    P_OUT_MATURITY_LOW    := v_fv_low;
    P_OUT_MATURITY_HIGH   := v_fv_high;

    OPEN P_CURSOR FOR v_sql;
  END SP_BUILD_VUL_BI;
END PKG_VUL_ILLUSTRATION;
/

SHOW ERRORS PACKAGE PKG_VUL_ILLUSTRATION;
SHOW ERRORS PACKAGE BODY PKG_VUL_ILLUSTRATION;

EXIT;

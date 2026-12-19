SET DEFINE OFF;
-- ============================================================================
-- KINSURE Life Core - VUL Benefit Illustration (Excel Specification Alignment)
-- Aligns PKG_VUL_ILLUSTRATION with the exact VUL Illustration workbook:
--   - Mortality curve: ROUND(0.5 + 0.03 * 1.1^effAge, 3) with Female 3-yr
--     setback & Smoker +50% loading
--   - Premium Paying Term (PPT) support (premiums paid 1..PPT, 0 thereafter)
--   - Separate Allocation Charge, Admin Charge, Mortality Charge,
--     Fund Mgmt + M&E Risk Charge (1.35% + 0.50%), Fund Value, Surrender Value,
--     Death Benefit (Level: MAX(SA, 1.05*FV) | Increasing: SA + FV),
--     and IRR Cash Flow for Scenario 1 (4%) & Scenario 2 (8%)
-- ============================================================================

-- 1. Add PROD_ME_CHARGE_PCT column to MTBL_PRODUCT (idempotent)
DECLARE
  v_cnt NUMBER;
BEGIN
  SELECT COUNT(*) INTO v_cnt FROM USER_TAB_COLUMNS
   WHERE TABLE_NAME = 'MTBL_PRODUCT' AND COLUMN_NAME = 'PROD_ME_CHARGE_PCT';
  IF v_cnt = 0 THEN
    EXECUTE IMMEDIATE 'ALTER TABLE MTBL_PRODUCT ADD (PROD_ME_CHARGE_PCT NUMBER(6,2) DEFAULT 0.50)';
  END IF;
END;
/

-- 2. Align VUL001 charge tiers to Excel VUL schedule (Alloc 8%/4%/2%, Surr 8%..1%, 0% yr 9+)
UPDATE MTBL_PRODUCT
   SET PROD_ME_CHARGE_PCT = 0.50,
       PROD_FMC_PCT = 1.35,
       PROD_ADMIN_FEE_MONTHLY = 100.00,
       PROD_DEATH_BENEFIT_OPT = 'LEVEL',
       PROD_PROJ_LOW_RATE = 4.00,
       PROD_PROJ_HIGH_RATE = 8.00
 WHERE PROD_CODE = 'VUL001';

DELETE FROM MTBL_VUL_CHARGE_TIER WHERE PROD_CODE = 'VUL001';
INSERT INTO MTBL_VUL_CHARGE_TIER (VCT_ID, PROD_CODE, POLICY_YEAR_FROM, POLICY_YEAR_TO, ALLOC_CHARGE_PCT, SURRENDER_CHARGE_PCT, IS_ACTIVE, CREATED_BY, CREATED_ON) VALUES (SEQ_VUL_CHARGE_TIER_ID.NEXTVAL, 'VUL001', 1, 1, 8.00, 8.00, 'Y', 'SYSTEM', SYSDATE);
INSERT INTO MTBL_VUL_CHARGE_TIER (VCT_ID, PROD_CODE, POLICY_YEAR_FROM, POLICY_YEAR_TO, ALLOC_CHARGE_PCT, SURRENDER_CHARGE_PCT, IS_ACTIVE, CREATED_BY, CREATED_ON) VALUES (SEQ_VUL_CHARGE_TIER_ID.NEXTVAL, 'VUL001', 2, 2, 4.00, 7.00, 'Y', 'SYSTEM', SYSDATE);
INSERT INTO MTBL_VUL_CHARGE_TIER (VCT_ID, PROD_CODE, POLICY_YEAR_FROM, POLICY_YEAR_TO, ALLOC_CHARGE_PCT, SURRENDER_CHARGE_PCT, IS_ACTIVE, CREATED_BY, CREATED_ON) VALUES (SEQ_VUL_CHARGE_TIER_ID.NEXTVAL, 'VUL001', 3, 3, 4.00, 6.00, 'Y', 'SYSTEM', SYSDATE);
INSERT INTO MTBL_VUL_CHARGE_TIER (VCT_ID, PROD_CODE, POLICY_YEAR_FROM, POLICY_YEAR_TO, ALLOC_CHARGE_PCT, SURRENDER_CHARGE_PCT, IS_ACTIVE, CREATED_BY, CREATED_ON) VALUES (SEQ_VUL_CHARGE_TIER_ID.NEXTVAL, 'VUL001', 4, 4, 4.00, 5.00, 'Y', 'SYSTEM', SYSDATE);
INSERT INTO MTBL_VUL_CHARGE_TIER (VCT_ID, PROD_CODE, POLICY_YEAR_FROM, POLICY_YEAR_TO, ALLOC_CHARGE_PCT, SURRENDER_CHARGE_PCT, IS_ACTIVE, CREATED_BY, CREATED_ON) VALUES (SEQ_VUL_CHARGE_TIER_ID.NEXTVAL, 'VUL001', 5, 5, 4.00, 4.00, 'Y', 'SYSTEM', SYSDATE);
INSERT INTO MTBL_VUL_CHARGE_TIER (VCT_ID, PROD_CODE, POLICY_YEAR_FROM, POLICY_YEAR_TO, ALLOC_CHARGE_PCT, SURRENDER_CHARGE_PCT, IS_ACTIVE, CREATED_BY, CREATED_ON) VALUES (SEQ_VUL_CHARGE_TIER_ID.NEXTVAL, 'VUL001', 6, 6, 2.00, 3.00, 'Y', 'SYSTEM', SYSDATE);
INSERT INTO MTBL_VUL_CHARGE_TIER (VCT_ID, PROD_CODE, POLICY_YEAR_FROM, POLICY_YEAR_TO, ALLOC_CHARGE_PCT, SURRENDER_CHARGE_PCT, IS_ACTIVE, CREATED_BY, CREATED_ON) VALUES (SEQ_VUL_CHARGE_TIER_ID.NEXTVAL, 'VUL001', 7, 7, 2.00, 2.00, 'Y', 'SYSTEM', SYSDATE);
INSERT INTO MTBL_VUL_CHARGE_TIER (VCT_ID, PROD_CODE, POLICY_YEAR_FROM, POLICY_YEAR_TO, ALLOC_CHARGE_PCT, SURRENDER_CHARGE_PCT, IS_ACTIVE, CREATED_BY, CREATED_ON) VALUES (SEQ_VUL_CHARGE_TIER_ID.NEXTVAL, 'VUL001', 8, 8, 2.00, 1.00, 'Y', 'SYSTEM', SYSDATE);
INSERT INTO MTBL_VUL_CHARGE_TIER (VCT_ID, PROD_CODE, POLICY_YEAR_FROM, POLICY_YEAR_TO, ALLOC_CHARGE_PCT, SURRENDER_CHARGE_PCT, IS_ACTIVE, CREATED_BY, CREATED_ON) VALUES (SEQ_VUL_CHARGE_TIER_ID.NEXTVAL, 'VUL001', 9, 40, 2.00, 0.00, 'Y', 'SYSTEM', SYSDATE);
COMMIT;

-- 3. Update PKG_VUL_ILLUSTRATION with exact Excel formulas
CREATE OR REPLACE PACKAGE PKG_VUL_ILLUSTRATION AS
  PROCEDURE SP_BUILD_VUL_BI(
    P_PROD_CODE            IN  VARCHAR2,
    P_AGE                  IN  NUMBER,
    P_GENDER               IN  VARCHAR2 DEFAULT 'M',
    P_SMOKER_YN            IN  VARCHAR2 DEFAULT 'N',
    P_TERM                 IN  NUMBER,
    P_PPT                  IN  NUMBER   DEFAULT NULL,
    P_SUM_ASSURED          IN  NUMBER,
    P_INITIAL_PREMIUM      IN  NUMBER   DEFAULT NULL,
    P_ESCALATION_RATE      IN  NUMBER   DEFAULT NULL,
    P_ESCALATION_TYPE      IN  VARCHAR2 DEFAULT NULL,
    P_ESCALATION_MAX_YRS   IN  NUMBER   DEFAULT NULL,
    P_DEATH_BENEFIT_OPT    IN  VARCHAR2 DEFAULT NULL,
    P_LOW_RATE             IN  NUMBER   DEFAULT NULL,
    P_HIGH_RATE            IN  NUMBER   DEFAULT NULL,
    P_ME_CHARGE_PCT        IN  NUMBER   DEFAULT NULL,
    P_WITHDRAWAL_START_YR  IN  NUMBER   DEFAULT NULL,
    P_WITHDRAWAL_ANNUAL    IN  NUMBER   DEFAULT NULL,
    P_OUT_PROD_NAME        OUT VARCHAR2,
    P_OUT_INITIAL_PREM     OUT NUMBER,
    P_OUT_PPT              OUT NUMBER,
    P_OUT_ESCALATION_RATE  OUT NUMBER,
    P_OUT_ESCALATION_TYPE  OUT VARCHAR2,
    P_OUT_DEATH_OPT        OUT VARCHAR2,
    P_OUT_LOW_RATE         OUT NUMBER,
    P_OUT_HIGH_RATE        OUT NUMBER,
    P_OUT_FMC_PCT          OUT NUMBER,
    P_OUT_ME_PCT           OUT NUMBER,
    P_OUT_TOTAL_PREM       OUT NUMBER,
    P_OUT_TOTAL_WITHDRAWN  OUT NUMBER,
    P_OUT_MATURITY_LOW     OUT NUMBER,
    P_OUT_MATURITY_HIGH    OUT NUMBER,
    P_CURSOR               OUT SYS_REFCURSOR
  );
END PKG_VUL_ILLUSTRATION;
/

CREATE OR REPLACE PACKAGE BODY PKG_VUL_ILLUSTRATION AS
  -- Exact Excel Mortality sheet curve: ROUND(0.5 + 0.03 * 1.1^effAge, 3)
  -- Female age setback = 3 years; Smoker mortality loading = +50%
  FUNCTION FN_EXCEL_MORT_RATE(
    p_age        NUMBER,
    p_gender     VARCHAR2,
    p_smoker_yn  VARCHAR2,
    p_factor     NUMBER
  ) RETURN NUMBER IS
    v_eff_age  NUMBER;
    v_base     NUMBER;
  BEGIN
    v_eff_age := p_age;
    IF UPPER(SUBSTR(NVL(p_gender, 'M'), 1, 1)) = 'F' THEN
      v_eff_age := v_eff_age - 3;
    END IF;
    v_eff_age := GREATEST(15, LEAST(100, v_eff_age));
    v_base := ROUND(0.5 + 0.03 * POWER(1.1, v_eff_age), 3);
    IF UPPER(SUBSTR(NVL(p_smoker_yn, 'N'), 1, 1)) = 'Y' THEN
      v_base := v_base * 1.5;
    END IF;
    RETURN ROUND(v_base * NVL(p_factor, 1.00), 3);
  END;

  PROCEDURE SP_BUILD_VUL_BI(
    P_PROD_CODE            IN  VARCHAR2,
    P_AGE                  IN  NUMBER,
    P_GENDER               IN  VARCHAR2 DEFAULT 'M',
    P_SMOKER_YN            IN  VARCHAR2 DEFAULT 'N',
    P_TERM                 IN  NUMBER,
    P_PPT                  IN  NUMBER   DEFAULT NULL,
    P_SUM_ASSURED          IN  NUMBER,
    P_INITIAL_PREMIUM      IN  NUMBER   DEFAULT NULL,
    P_ESCALATION_RATE      IN  NUMBER   DEFAULT NULL,
    P_ESCALATION_TYPE      IN  VARCHAR2 DEFAULT NULL,
    P_ESCALATION_MAX_YRS   IN  NUMBER   DEFAULT NULL,
    P_DEATH_BENEFIT_OPT    IN  VARCHAR2 DEFAULT NULL,
    P_LOW_RATE             IN  NUMBER   DEFAULT NULL,
    P_HIGH_RATE            IN  NUMBER   DEFAULT NULL,
    P_ME_CHARGE_PCT        IN  NUMBER   DEFAULT NULL,
    P_WITHDRAWAL_START_YR  IN  NUMBER   DEFAULT NULL,
    P_WITHDRAWAL_ANNUAL    IN  NUMBER   DEFAULT NULL,
    P_OUT_PROD_NAME        OUT VARCHAR2,
    P_OUT_INITIAL_PREM     OUT NUMBER,
    P_OUT_PPT              OUT NUMBER,
    P_OUT_ESCALATION_RATE  OUT NUMBER,
    P_OUT_ESCALATION_TYPE  OUT VARCHAR2,
    P_OUT_DEATH_OPT        OUT VARCHAR2,
    P_OUT_LOW_RATE         OUT NUMBER,
    P_OUT_HIGH_RATE        OUT NUMBER,
    P_OUT_FMC_PCT          OUT NUMBER,
    P_OUT_ME_PCT           OUT NUMBER,
    P_OUT_TOTAL_PREM       OUT NUMBER,
    P_OUT_TOTAL_WITHDRAWN  OUT NUMBER,
    P_OUT_MATURITY_LOW     OUT NUMBER,
    P_OUT_MATURITY_HIGH    OUT NUMBER,
    P_CURSOR               OUT SYS_REFCURSOR
  ) IS
    v_prod_name      VARCHAR2(200);
    v_esc_yn         VARCHAR2(1)  := 'N';
    v_esc_rate       NUMBER(6,2)  := 0;
    v_esc_type       VARCHAR2(15) := 'COMPOUND';
    v_esc_max_yrs    NUMBER(3)    := 15;
    v_def_alloc_pct  NUMBER(6,2)  := 4.00;
    v_admin_monthly  NUMBER(12,2) := 100.00;
    v_fmc_pct        NUMBER(6,2)  := 1.35;
    v_me_pct         NUMBER(6,2)  := 0.50;
    v_mort_factor    NUMBER(6,2)  := 1.00;
    v_death_opt      VARCHAR2(15) := 'LEVEL';
    v_low_rate       NUMBER(6,2)  := 4.00;
    v_high_rate      NUMBER(6,2)  := 8.00;
    v_init_prem      NUMBER(18,2);

    v_term           NUMBER := GREATEST(1, LEAST(40, NVL(P_TERM, 25)));
    v_ppt            NUMBER;
    v_sa             NUMBER := GREATEST(0, NVL(P_SUM_ASSURED, 0));
    v_age            NUMBER := GREATEST(15, NVL(P_AGE, 35));
    v_wd_start       NUMBER := NVL(P_WITHDRAWAL_START_YR, 6);
    v_wd_annual      NUMBER := GREATEST(0, NVL(P_WITHDRAWAL_ANNUAL, 0));

    v_fv_low         NUMBER := 0;
    v_fv_high        NUMBER := 0;
    v_cum_prem       NUMBER := 0;
    v_cum_wd_high    NUMBER := 0;

    v_yr_prem        NUMBER;
    v_esc_step       NUMBER;
    v_alloc_pct      NUMBER;
    v_surr_pct       NUMBER;
    v_alloc_amt      NUMBER;
    v_net_inv        NUMBER;
    v_admin_yr       NUMBER;
    v_coi_rate       NUMBER;
    v_base_low       NUMBER;
    v_base_high      NUMBER;
    v_sar_low        NUMBER;
    v_sar_high       NUMBER;
    v_coi_low        NUMBER;
    v_coi_high       NUMBER;
    v_pre_low        NUMBER;
    v_pre_high       NUMBER;
    v_wd_low         NUMBER;
    v_wd_high        NUMBER;
    v_fmc_me_low     NUMBER;
    v_fmc_me_high    NUMBER;
    v_red_chg_low    NUMBER;
    v_red_chg_high   NUMBER;
    v_sv_low         NUMBER;
    v_sv_high        NUMBER;
    v_db_low         NUMBER;
    v_db_high        NUMBER;
    v_mat_low        NUMBER;
    v_mat_high       NUMBER;
    v_irr_cf_low     NUMBER;
    v_irr_cf_high    NUMBER;
    v_is_increasing  BOOLEAN;

    v_sql            CLOB := '';
    v_first          BOOLEAN := TRUE;
  BEGIN
    BEGIN
      SELECT PROD_NAME,
             NVL(PROD_ESCALATION_YN, 'N'),
             NVL(PROD_ESCALATION_RATE, 0),
             NVL(PROD_ESCALATION_TYPE, 'COMPOUND'),
             NVL(PROD_ESCALATION_MAX_YRS, v_term),
             NVL(PROD_ALLOC_CHARGE_PCT, 4.00),
             NVL(PROD_ADMIN_FEE_MONTHLY, 100.00),
             NVL(PROD_FMC_PCT, 1.35),
             NVL(PROD_ME_CHARGE_PCT, 0.50),
             NVL(PROD_MORTALITY_FACTOR, 1.00),
             NVL(PROD_DEATH_BENEFIT_OPT, 'LEVEL'),
             NVL(PROD_PROJ_LOW_RATE, 4.00),
             NVL(PROD_PROJ_HIGH_RATE, 8.00)
        INTO v_prod_name, v_esc_yn, v_esc_rate, v_esc_type, v_esc_max_yrs,
             v_def_alloc_pct, v_admin_monthly, v_fmc_pct, v_me_pct, v_mort_factor,
             v_death_opt, v_low_rate, v_high_rate
        FROM MTBL_PRODUCT
       WHERE UPPER(PROD_CODE) = UPPER(P_PROD_CODE);
    EXCEPTION
      WHEN NO_DATA_FOUND THEN
        v_prod_name := NVL(P_PROD_CODE, 'Variable Universal Life');
    END;

    -- PPT defaults to policy term if not provided, capped at v_term
    v_ppt := LEAST(v_term, GREATEST(1, NVL(P_PPT, v_term)));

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
    IF P_ME_CHARGE_PCT IS NOT NULL THEN
      v_me_pct := GREATEST(0, P_ME_CHARGE_PCT);
    END IF;

    v_is_increasing := v_death_opt IN ('INCREASING', 'OPTION_B');
    v_death_opt := CASE WHEN v_is_increasing THEN 'INCREASING' ELSE 'LEVEL' END;

    IF P_INITIAL_PREMIUM IS NOT NULL AND P_INITIAL_PREMIUM > 0 THEN
      v_init_prem := ROUND(P_INITIAL_PREMIUM, 2);
    ELSE
      v_init_prem := ROUND(GREATEST(12000, v_sa / 15), 2);
    END IF;

    v_admin_yr := ROUND(v_admin_monthly * 12, 2);

    FOR y IN 1 .. v_term LOOP
      -- Annual Premium (only during Premium Paying Term 1..v_ppt)
      IF y <= v_ppt THEN
        IF v_esc_yn = 'Y' AND v_esc_rate > 0 THEN
          v_esc_step := LEAST(y - 1, GREATEST(0, NVL(v_esc_max_yrs, v_ppt) - 1));
          IF v_esc_type = 'SIMPLE' THEN
            v_yr_prem := ROUND(v_init_prem * (1 + (v_esc_rate / 100) * v_esc_step), 2);
          ELSE
            v_yr_prem := ROUND(v_init_prem * POWER(1 + (v_esc_rate / 100), v_esc_step), 2);
          END IF;
        ELSE
          v_yr_prem := v_init_prem;
        END IF;
      ELSE
        v_yr_prem := 0;
      END IF;

      v_cum_prem := ROUND(v_cum_prem + v_yr_prem, 2);

      -- Year-wise Allocation & Surrender Charge Tier (Excel default: Alloc 8%/4%/2%, Surr 8%..1%, 0% yr 9+)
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
          v_alloc_pct := CASE WHEN y = 1 THEN 8 WHEN y <= 5 THEN 4 ELSE 2 END;
          v_surr_pct  := CASE WHEN y <= 8 THEN (9 - y) ELSE 0 END;
      END;

      v_alloc_amt := ROUND(v_yr_prem * (v_alloc_pct / 100), 2);
      v_net_inv   := ROUND(v_yr_prem - v_alloc_amt, 2);

      -- Excel Formula: Mortality rate per 1,000 SAR
      v_coi_rate := FN_EXCEL_MORT_RATE(v_age + y - 1, P_GENDER, P_SMOKER_YN, v_mort_factor);

      -- Base before Mortality Charge = prevFV + Prem - AllocChg - AdminChg
      v_base_low  := v_fv_low + v_yr_prem - v_alloc_amt - v_admin_yr;
      v_base_high := v_fv_high + v_yr_prem - v_alloc_amt - v_admin_yr;

      -- Sum at Risk (Level: MAX(0, SA - base) | Increasing: SA)
      IF v_is_increasing THEN
        v_sar_low  := v_sa;
        v_sar_high := v_sa;
      ELSE
        v_sar_low  := GREATEST(0, v_sa - v_base_low);
        v_sar_high := GREATEST(0, v_sa - v_base_high);
      END IF;

      v_coi_low  := v_sar_low * v_coi_rate / 1000;
      v_coi_high := v_sar_high * v_coi_rate / 1000;

      v_pre_low  := GREATEST(0, v_base_low - v_coi_low);
      v_pre_high := GREATEST(0, v_base_high - v_coi_high);

      -- Optional Planned Partial Withdrawal
      IF v_wd_annual > 0 AND y >= v_wd_start AND y < v_term THEN
        v_wd_low  := ROUND(LEAST(v_wd_annual, v_pre_low * 0.75), 2);
        v_wd_high := ROUND(LEAST(v_wd_annual, v_pre_high * 0.75), 2);
      ELSE
        v_wd_low  := 0;
        v_wd_high := 0;
      END IF;

      v_cum_wd_high := ROUND(v_cum_wd_high + v_wd_high, 2);
      v_pre_low  := GREATEST(0, v_pre_low - v_wd_low);
      v_pre_high := GREATEST(0, v_pre_high - v_wd_high);

      -- Exact Excel Formula:
      -- Fund mgmt + M&E = MAX(0, pre) * (1 + grossRate) * (FMC + M&E)
      -- Fund value      = MAX(0, pre * (1 + grossRate) - (Fund mgmt + M&E))
      v_fmc_me_low  := v_pre_low * (1 + v_low_rate / 100) * ((v_fmc_pct + v_me_pct) / 100);
      v_fmc_me_high := v_pre_high * (1 + v_high_rate / 100) * ((v_fmc_pct + v_me_pct) / 100);

      v_fv_low  := GREATEST(0, v_pre_low * (1 + v_low_rate / 100) - v_fmc_me_low);
      v_fv_high := GREATEST(0, v_pre_high * (1 + v_high_rate / 100) - v_fmc_me_high);

      v_red_chg_low  := v_fv_low * (v_surr_pct / 100);
      v_red_chg_high := v_fv_high * (v_surr_pct / 100);

      v_sv_low  := v_fv_low - v_red_chg_low;
      v_sv_high := v_fv_high - v_red_chg_high;

      -- Exact Excel Death Benefit:
      -- Level: MAX(SA, 1.05 * FV) | Increasing: SA + FV
      IF v_is_increasing THEN
        v_db_low  := v_sa + v_fv_low;
        v_db_high := v_sa + v_fv_high;
      ELSE
        v_db_low  := GREATEST(v_sa, 1.05 * v_fv_low);
        v_db_high := GREATEST(v_sa, 1.05 * v_fv_high);
      END IF;

      v_mat_low  := CASE WHEN y = v_term THEN v_fv_low ELSE 0 END;
      v_mat_high := CASE WHEN y = v_term THEN v_fv_high ELSE 0 END;

      -- IRR Cash Flow for policy year y = -AnnualPremium (+ any withdrawal)
      v_irr_cf_low  := -v_yr_prem + v_wd_low;
      v_irr_cf_high := -v_yr_prem + v_wd_high;

      IF NOT v_first THEN
        v_sql := v_sql || ' UNION ALL ';
      END IF;
      v_first := FALSE;

      v_sql := v_sql ||
        'SELECT ' || y || ' AS POLICY_YEAR, ' ||
        (v_age + y - 1) || ' AS ATTAINED_AGE, ' ||
        TO_CHAR(ROUND(v_yr_prem, 2), 'FM9999999999990.00') || ' AS YEARLY_PREMIUM, ' ||
        TO_CHAR(ROUND(v_cum_prem, 2), 'FM9999999999990.00') || ' AS CUMULATIVE_PREMIUM, ' ||
        TO_CHAR(ROUND(v_alloc_pct, 2), 'FM990.00') || ' AS ALLOC_CHARGE_PCT, ' ||
        TO_CHAR(ROUND(v_alloc_amt, 2), 'FM9999999999990.00') || ' AS ALLOC_CHARGE_AMT, ' ||
        TO_CHAR(ROUND(v_net_inv, 2), 'FM9999999999990.00') || ' AS NET_INVESTED_PREM, ' ||
        TO_CHAR(ROUND(v_admin_yr, 2), 'FM9999999999990.00') || ' AS ADMIN_FEE, ' ||
        TO_CHAR(ROUND(v_coi_rate, 3), 'FM999990.000') || ' AS MORTALITY_RATE_PER_1000, ' ||
        TO_CHAR(ROUND(v_coi_low, 2), 'FM9999999999990.00') || ' AS MORTALITY_CHARGE_LOW, ' ||
        TO_CHAR(ROUND(v_coi_high, 2), 'FM9999999999990.00') || ' AS MORTALITY_CHARGE_HIGH, ' ||
        TO_CHAR(ROUND(v_fmc_me_low, 2), 'FM9999999999990.00') || ' AS FMC_LOW, ' ||
        TO_CHAR(ROUND(v_fmc_me_high, 2), 'FM9999999999990.00') || ' AS FMC_HIGH, ' ||
        TO_CHAR(ROUND(v_wd_low, 2), 'FM9999999999990.00') || ' AS PLANNED_WITHDRAWAL_LOW, ' ||
        TO_CHAR(ROUND(v_wd_high, 2), 'FM9999999999990.00') || ' AS PLANNED_WITHDRAWAL_HIGH, ' ||
        TO_CHAR(ROUND(v_surr_pct, 2), 'FM990.00') || ' AS SURRENDER_CHARGE_PCT, ' ||
        TO_CHAR(ROUND(v_red_chg_low, 2), 'FM9999999999990.00') || ' AS REDEMPTION_CHARGE_LOW, ' ||
        TO_CHAR(ROUND(v_red_chg_high, 2), 'FM9999999999990.00') || ' AS REDEMPTION_CHARGE_HIGH, ' ||
        TO_CHAR(ROUND(v_fv_low, 2), 'FM9999999999990.00') || ' AS FUND_VALUE_LOW, ' ||
        TO_CHAR(ROUND(v_sv_low, 2), 'FM9999999999990.00') || ' AS SURRENDER_VALUE_LOW, ' ||
        TO_CHAR(ROUND(v_db_low, 2), 'FM9999999999990.00') || ' AS DEATH_BENEFIT_LOW, ' ||
        TO_CHAR(ROUND(v_irr_cf_low, 2), 'FM9999999999990.00') || ' AS IRR_CASH_FLOW_LOW, ' ||
        TO_CHAR(ROUND(v_fv_high, 2), 'FM9999999999990.00') || ' AS FUND_VALUE_HIGH, ' ||
        TO_CHAR(ROUND(v_sv_high, 2), 'FM9999999999990.00') || ' AS SURRENDER_VALUE_HIGH, ' ||
        TO_CHAR(ROUND(v_db_high, 2), 'FM9999999999990.00') || ' AS DEATH_BENEFIT_HIGH, ' ||
        TO_CHAR(ROUND(v_irr_cf_high, 2), 'FM9999999999990.00') || ' AS IRR_CASH_FLOW_HIGH, ' ||
        TO_CHAR(ROUND(v_mat_low, 2), 'FM9999999999990.00') || ' AS MATURITY_VALUE_LOW, ' ||
        TO_CHAR(ROUND(v_mat_high, 2), 'FM9999999999990.00') || ' AS MATURITY_VALUE_HIGH FROM DUAL';
    END LOOP;

    P_OUT_PROD_NAME       := v_prod_name;
    P_OUT_INITIAL_PREM    := v_init_prem;
    P_OUT_PPT             := v_ppt;
    P_OUT_ESCALATION_RATE := v_esc_rate;
    P_OUT_ESCALATION_TYPE := v_esc_type;
    P_OUT_DEATH_OPT       := v_death_opt;
    P_OUT_LOW_RATE        := v_low_rate;
    P_OUT_HIGH_RATE       := v_high_rate;
    P_OUT_FMC_PCT         := v_fmc_pct;
    P_OUT_ME_PCT          := v_me_pct;
    P_OUT_TOTAL_PREM      := ROUND(v_cum_prem, 2);
    P_OUT_TOTAL_WITHDRAWN := ROUND(v_cum_wd_high, 2);
    P_OUT_MATURITY_LOW    := ROUND(v_fv_low, 2);
    P_OUT_MATURITY_HIGH   := ROUND(v_fv_high, 2);

    OPEN P_CURSOR FOR v_sql;
  END SP_BUILD_VUL_BI;
END PKG_VUL_ILLUSTRATION;
/

SHOW ERRORS PACKAGE PKG_VUL_ILLUSTRATION;
SHOW ERRORS PACKAGE BODY PKG_VUL_ILLUSTRATION;

EXIT;

-- =============================================================================
-- KINSURE LIFE CORE: Product-Level Bonus Calculation Method (MONTHLY / DAILY)
-- Extends MTBL_PRODUCT with PROD_BONUS_CALC_MTHD and adds pro-rata bonus
-- calculation (SP_CALC_PRO_RATA_BONUS) for Surrender, Claims, and Maturity.
-- =============================================================================
SET DEFINE OFF;
SET SERVEROUTPUT ON;

DECLARE
  v_cnt NUMBER;
BEGIN
  SELECT COUNT(*) INTO v_cnt
  FROM USER_TAB_COLUMNS
  WHERE TABLE_NAME = 'MTBL_PRODUCT'
    AND COLUMN_NAME = 'PROD_BONUS_CALC_MTHD';

  IF v_cnt = 0 THEN
    EXECUTE IMMEDIATE '
      ALTER TABLE MTBL_PRODUCT ADD (
        PROD_BONUS_CALC_MTHD VARCHAR2(15) DEFAULT ''MONTHLY'' NOT NULL
          CHECK (PROD_BONUS_CALC_MTHD IN (''MONTHLY'', ''DAILY''))
      )';
    DBMS_OUTPUT.PUT_LINE('Added column MTBL_PRODUCT.PROD_BONUS_CALC_MTHD');
  END IF;
END;
/

CREATE OR REPLACE PACKAGE PKG_BONUS_ENGINE AS
  FUNCTION FN_GET_BONUS_PCT(
    p_prod_code   IN VARCHAR2,
    p_bonus_type  IN VARCHAR2,
    p_policy_year IN NUMBER
  ) RETURN NUMBER;

  FUNCTION FN_GET_CALC_BASIS(
    p_prod_code   IN VARCHAR2,
    p_bonus_type  IN VARCHAR2,
    p_policy_year IN NUMBER
  ) RETURN VARCHAR2;

  PROCEDURE SP_CALC_ENDOWMENT_BONUS(
    p_prod_code           IN  VARCHAR2,
    p_sum_assured         IN  NUMBER,
    p_term                IN  NUMBER,
    p_out_total_rev_bonus OUT NUMBER,
    p_out_terminal_bonus  OUT NUMBER,
    p_out_has_config      OUT VARCHAR2
  );

  PROCEDURE SP_CALC_PRO_RATA_BONUS(
    p_prod_code         IN  VARCHAR2,
    p_sum_assured       IN  NUMBER,
    p_inception_date    IN  DATE,
    p_event_date        IN  DATE,
    p_policy_term       IN  NUMBER,
    p_event_type        IN  VARCHAR2,
    p_out_calc_method   OUT VARCHAR2,
    p_out_elapsed_units OUT NUMBER,
    p_out_rev_bonus     OUT NUMBER,
    p_out_term_bonus    OUT NUMBER,
    p_out_total_bonus   OUT NUMBER,
    p_out_has_config    OUT VARCHAR2
  );
END PKG_BONUS_ENGINE;
/

CREATE OR REPLACE PACKAGE BODY PKG_BONUS_ENGINE AS

  FUNCTION FN_GET_BONUS_PCT(
    p_prod_code   IN VARCHAR2,
    p_bonus_type  IN VARCHAR2,
    p_policy_year IN NUMBER
  ) RETURN NUMBER IS
    v_pct NUMBER;
  BEGIN
    SELECT BONUS_PCT INTO v_pct
    FROM (
      SELECT BONUS_PCT
      FROM MTBL_BONUS_RATE
      WHERE UPPER(PROD_CODE) = UPPER(TRIM(p_prod_code))
        AND UPPER(BONUS_TYPE) = UPPER(TRIM(p_bonus_type))
        AND IS_ACTIVE = 'Y'
        AND POLICY_YEAR <= NVL(p_policy_year, 1)
      ORDER BY POLICY_YEAR DESC
    )
    WHERE ROWNUM = 1;
    RETURN NVL(v_pct, 0);
  EXCEPTION
    WHEN NO_DATA_FOUND THEN
      RETURN 0;
  END FN_GET_BONUS_PCT;

  FUNCTION FN_GET_CALC_BASIS(
    p_prod_code   IN VARCHAR2,
    p_bonus_type  IN VARCHAR2,
    p_policy_year IN NUMBER
  ) RETURN VARCHAR2 IS
    v_basis VARCHAR2(30);
  BEGIN
    SELECT CALC_BASIS INTO v_basis
    FROM (
      SELECT CALC_BASIS
      FROM MTBL_BONUS_RATE
      WHERE UPPER(PROD_CODE) = UPPER(TRIM(p_prod_code))
        AND UPPER(BONUS_TYPE) = UPPER(TRIM(p_bonus_type))
        AND IS_ACTIVE = 'Y'
        AND POLICY_YEAR <= NVL(p_policy_year, 1)
      ORDER BY POLICY_YEAR DESC
    )
    WHERE ROWNUM = 1;
    RETURN NVL(v_basis, 'SUM_ASSURED');
  EXCEPTION
    WHEN NO_DATA_FOUND THEN
      RETURN 'SUM_ASSURED';
  END FN_GET_CALC_BASIS;

  PROCEDURE SP_CALC_ENDOWMENT_BONUS(
    p_prod_code           IN  VARCHAR2,
    p_sum_assured         IN  NUMBER,
    p_term                IN  NUMBER,
    p_out_total_rev_bonus OUT NUMBER,
    p_out_terminal_bonus  OUT NUMBER,
    p_out_has_config      OUT VARCHAR2
  ) IS
    v_cnt        NUMBER := 0;
    v_cum_rev    NUMBER := 0;
    v_rev_pct    NUMBER := 0;
    v_term_pct   NUMBER := 0;
    v_term_basis VARCHAR2(30) := 'SUM_ASSURED';
    v_term_yrs   NUMBER := GREATEST(1, NVL(p_term, 1));
  BEGIN
    SELECT COUNT(1) INTO v_cnt
    FROM MTBL_BONUS_RATE
    WHERE UPPER(PROD_CODE) = UPPER(TRIM(p_prod_code))
      AND IS_ACTIVE = 'Y';

    IF v_cnt = 0 THEN
      p_out_has_config := 'N';
      p_out_total_rev_bonus := 0;
      p_out_terminal_bonus := 0;
      RETURN;
    END IF;

    p_out_has_config := 'Y';
    FOR y IN 1..v_term_yrs LOOP
      v_rev_pct := FN_GET_BONUS_PCT(p_prod_code, 'REVERSIONARY', y);
      v_cum_rev := v_cum_rev + ROUND(NVL(p_sum_assured, 0) * (v_rev_pct / 100), 2);
    END LOOP;

    v_term_pct := FN_GET_BONUS_PCT(p_prod_code, 'TERMINAL', v_term_yrs);
    v_term_basis := FN_GET_CALC_BASIS(p_prod_code, 'TERMINAL', v_term_yrs);

    IF v_term_basis = 'VESTED_BONUS' THEN
      p_out_terminal_bonus := ROUND(v_cum_rev * (v_term_pct / 100), 2);
    ELSE
      p_out_terminal_bonus := ROUND(NVL(p_sum_assured, 0) * (v_term_pct / 100), 2);
    END IF;

    p_out_total_rev_bonus := ROUND(v_cum_rev, 2);
  END SP_CALC_ENDOWMENT_BONUS;

  PROCEDURE SP_CALC_PRO_RATA_BONUS(
    p_prod_code         IN  VARCHAR2,
    p_sum_assured       IN  NUMBER,
    p_inception_date    IN  DATE,
    p_event_date        IN  DATE,
    p_policy_term       IN  NUMBER,
    p_event_type        IN  VARCHAR2,
    p_out_calc_method   OUT VARCHAR2,
    p_out_elapsed_units OUT NUMBER,
    p_out_rev_bonus     OUT NUMBER,
    p_out_term_bonus    OUT NUMBER,
    p_out_total_bonus   OUT NUMBER,
    p_out_has_config    OUT VARCHAR2
  ) IS
    v_cnt           NUMBER := 0;
    v_method        VARCHAR2(15) := 'MONTHLY';
    v_term_yrs      NUMBER := GREATEST(1, NVL(p_policy_term, 1));
    v_inc_dt        DATE := TRUNC(NVL(p_inception_date, SYSDATE));
    v_evt_dt        DATE := TRUNC(NVL(p_event_date, SYSDATE));
    v_full_years    NUMBER := 0;
    v_rem_fraction  NUMBER := 0;
    v_eff_years     NUMBER := 0;
    v_cum_rev       NUMBER := 0;
    v_rev_pct       NUMBER := 0;
    v_term_pct      NUMBER := 0;
    v_term_basis    VARCHAR2(30) := 'SUM_ASSURED';
    v_raw_term      NUMBER := 0;
    v_lookup_yr     NUMBER := 1;
  BEGIN
    -- 1. Resolve product-level Bonus Calculation Method (MONTHLY or DAILY)
    BEGIN
      SELECT UPPER(NVL(PROD_BONUS_CALC_MTHD, 'MONTHLY'))
        INTO v_method
        FROM MTBL_PRODUCT
       WHERE UPPER(PROD_CODE) = UPPER(TRIM(p_prod_code));
    EXCEPTION
      WHEN NO_DATA_FOUND THEN
        v_method := 'MONTHLY';
    END;
    p_out_calc_method := v_method;

    -- 2. Check if bonus rates are configured for this product
    SELECT COUNT(1) INTO v_cnt
      FROM MTBL_BONUS_RATE
     WHERE UPPER(PROD_CODE) = UPPER(TRIM(p_prod_code))
       AND IS_ACTIVE = 'Y';

    IF v_cnt = 0 THEN
      p_out_has_config := 'N';
      p_out_elapsed_units := 0;
      p_out_rev_bonus := 0;
      p_out_term_bonus := 0;
      p_out_total_bonus := 0;
      RETURN;
    END IF;

    p_out_has_config := 'Y';

    -- 3. Calculate elapsed units & year/fraction based on MONTHLY or DAILY method
    IF v_method = 'DAILY' THEN
      p_out_elapsed_units := LEAST(GREATEST(0, v_evt_dt - v_inc_dt), v_term_yrs * 365);
      v_full_years := FLOOR(p_out_elapsed_units / 365);
      v_rem_fraction := MOD(p_out_elapsed_units, 365) / 365;
    ELSE
      -- MONTHLY basis (completed months)
      p_out_elapsed_units := LEAST(GREATEST(0, FLOOR(MONTHS_BETWEEN(v_evt_dt, v_inc_dt))), v_term_yrs * 12);
      v_full_years := FLOOR(p_out_elapsed_units / 12);
      v_rem_fraction := MOD(p_out_elapsed_units, 12) / 12;
    END IF;

    -- For MATURITY, if event date is on/after maturity, guarantee full policy term
    IF UPPER(NVL(p_event_type, 'MATURITY')) = 'MATURITY' AND v_evt_dt >= ADD_MONTHS(v_inc_dt, v_term_yrs * 12) THEN
      v_full_years := v_term_yrs;
      v_rem_fraction := 0;
      p_out_elapsed_units := CASE WHEN v_method = 'DAILY' THEN v_term_yrs * 365 ELSE v_term_yrs * 12 END;
    END IF;

    v_eff_years := v_full_years + v_rem_fraction;

    -- 4. Accumulate year-by-year Reversionary Bonus + partial year pro-rata
    FOR y IN 1..v_full_years LOOP
      v_rev_pct := FN_GET_BONUS_PCT(p_prod_code, 'REVERSIONARY', y);
      v_cum_rev := v_cum_rev + ROUND(NVL(p_sum_assured, 0) * (v_rev_pct / 100), 2);
    END LOOP;

    IF v_rem_fraction > 0 AND v_full_years < v_term_yrs THEN
      v_rev_pct := FN_GET_BONUS_PCT(p_prod_code, 'REVERSIONARY', v_full_years + 1);
      v_cum_rev := v_cum_rev + ROUND(NVL(p_sum_assured, 0) * (v_rev_pct / 100) * v_rem_fraction, 2);
    END IF;

    -- 5. Compute Terminal Bonus for MATURITY / CLAIM / SURRENDER
    v_lookup_yr := GREATEST(1, LEAST(v_term_yrs, CEIL(GREATEST(v_eff_years, 0.01))));
    v_term_pct := FN_GET_BONUS_PCT(p_prod_code, 'TERMINAL', v_lookup_yr);
    v_term_basis := FN_GET_CALC_BASIS(p_prod_code, 'TERMINAL', v_lookup_yr);

    IF v_term_basis = 'VESTED_BONUS' THEN
      v_raw_term := ROUND(v_cum_rev * (v_term_pct / 100), 2);
    ELSE
      v_raw_term := ROUND(NVL(p_sum_assured, 0) * (v_term_pct / 100), 2);
    END IF;

    IF UPPER(NVL(p_event_type, 'MATURITY')) = 'SURRENDER' THEN
      -- Pro-rata terminal bonus share on surrender
      p_out_term_bonus := ROUND(v_raw_term * LEAST(1, v_eff_years / v_term_yrs), 2);
    ELSE
      p_out_term_bonus := v_raw_term;
    END IF;

    p_out_rev_bonus := ROUND(v_cum_rev, 2);
    p_out_total_bonus := ROUND(p_out_rev_bonus + p_out_term_bonus, 2);
  END SP_CALC_PRO_RATA_BONUS;

END PKG_BONUS_ENGINE;
/

COMMIT;
EXIT;

-- =============================================================================
-- KINSURE LIFE CORE: Bonus Module (Reversionary & Terminal Bonus)
-- Product-wise & Policy-Year-wise Bonus Rates + Actuarial Bonus Engine
-- =============================================================================
SET DEFINE OFF;
SET SERVEROUTPUT ON;

DECLARE
  v_cnt NUMBER;
BEGIN
  SELECT COUNT(*) INTO v_cnt FROM USER_TABLES WHERE TABLE_NAME = 'MTBL_BONUS_RATE';
  IF v_cnt = 0 THEN
    EXECUTE IMMEDIATE '
      CREATE TABLE MTBL_BONUS_RATE (
        BONUS_RATE_ID  NUMBER PRIMARY KEY,
        PROD_CODE      VARCHAR2(30) NOT NULL,
        BONUS_TYPE     VARCHAR2(20) NOT NULL CHECK (BONUS_TYPE IN (''REVERSIONARY'', ''TERMINAL'')),
        POLICY_YEAR    NUMBER(4) NOT NULL,
        BONUS_PCT      NUMBER(8,4) NOT NULL,
        CALC_BASIS     VARCHAR2(30) DEFAULT ''SUM_ASSURED'' NOT NULL CHECK (CALC_BASIS IN (''SUM_ASSURED'', ''VESTED_BONUS'')),
        EFFECTIVE_FROM DATE DEFAULT TRUNC(SYSDATE),
        EFFECTIVE_TO   DATE,
        REMARKS        VARCHAR2(300),
        IS_ACTIVE      VARCHAR2(1) DEFAULT ''Y'' NOT NULL,
        CREATED_BY     VARCHAR2(50) DEFAULT ''ADMIN'',
        CREATED_ON     DATE DEFAULT SYSDATE NOT NULL,
        MODIFIED_BY    VARCHAR2(50),
        MODIFIED_ON    DATE,
        CONSTRAINT UQ_MTBL_BONUS_PROD_TYPE_YR UNIQUE (PROD_CODE, BONUS_TYPE, POLICY_YEAR)
      )';
    DBMS_OUTPUT.PUT_LINE('Created table MTBL_BONUS_RATE');
  END IF;

  SELECT COUNT(*) INTO v_cnt FROM USER_SEQUENCES WHERE SEQUENCE_NAME = 'SEQ_BONUS_RATE_ID';
  IF v_cnt = 0 THEN
    EXECUTE IMMEDIATE 'CREATE SEQUENCE SEQ_BONUS_RATE_ID START WITH 1001 INCREMENT BY 1 NOCACHE';
    DBMS_OUTPUT.PUT_LINE('Created sequence SEQ_BONUS_RATE_ID');
  END IF;
END;
/

-- Seed initial Reversionary & Terminal Bonus rates for Endowment Product 2001 (idempotent)
DECLARE
  PROCEDURE seed_rate(p_prod VARCHAR2, p_type VARCHAR2, p_yr NUMBER, p_pct NUMBER, p_rem VARCHAR2) IS
  BEGIN
    MERGE INTO MTBL_BONUS_RATE t
    USING (SELECT p_prod AS PROD_CODE, p_type AS BONUS_TYPE, p_yr AS POLICY_YEAR FROM DUAL) s
    ON (t.PROD_CODE = s.PROD_CODE AND t.BONUS_TYPE = s.BONUS_TYPE AND t.POLICY_YEAR = s.POLICY_YEAR)
    WHEN NOT MATCHED THEN
      INSERT (BONUS_RATE_ID, PROD_CODE, BONUS_TYPE, POLICY_YEAR, BONUS_PCT, CALC_BASIS, REMARKS, IS_ACTIVE, CREATED_BY, CREATED_ON)
      VALUES (SEQ_BONUS_RATE_ID.NEXTVAL, p_prod, p_type, p_yr, p_pct, 'SUM_ASSURED', p_rem, 'Y', 'SYSTEM', SYSDATE);
  END;
BEGIN
  -- Endowment 2001: Year-wise Reversionary Bonus %
  FOR y IN 1..5 LOOP
    seed_rate('2001', 'REVERSIONARY', y, 3.50, 'Years 1-5 Reversionary Bonus');
  END LOOP;
  FOR y IN 6..10 LOOP
    seed_rate('2001', 'REVERSIONARY', y, 4.00, 'Years 6-10 Reversionary Bonus');
  END LOOP;
  FOR y IN 11..15 LOOP
    seed_rate('2001', 'REVERSIONARY', y, 4.50, 'Years 11-15 Reversionary Bonus');
  END LOOP;
  FOR y IN 16..20 LOOP
    seed_rate('2001', 'REVERSIONARY', y, 5.00, 'Years 16-20 Reversionary Bonus');
  END LOOP;

  -- Endowment 2001: Year-wise Terminal Bonus %
  seed_rate('2001', 'TERMINAL', 5,  2.50, '5-Year Term Terminal Bonus');
  seed_rate('2001', 'TERMINAL', 10, 5.00, '10-Year Term Terminal Bonus');
  seed_rate('2001', 'TERMINAL', 15, 7.50, '15-Year Term Terminal Bonus');
  seed_rate('2001', 'TERMINAL', 20, 10.00, '20-Year Term Terminal Bonus');
END;
/

-- PL/SQL Package for Product-wise & Year-wise Bonus Lookup and Calculation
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
    -- Exact year match first, otherwise latest defined year <= p_policy_year (or year 0 default)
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

END PKG_BONUS_ENGINE;
/

-- Register submenu under PRODUCT_CONFIG in MTBL_MENU
MERGE INTO MTBL_MENU m
USING (
  SELECT
    'BONUS_SETUP' AS MENU_ID,
    'Bonus Setup' AS MENU_NAME,
    'PRODUCT_CONFIG' AS MENU_PARENT_ID,
    3 AS MENU_SEQ_NO,
    '/product-configuration/bonus' AS MENU_PATH,
    'Gift' AS MENU_ICON,
    'Y' AS IS_ACTIVE
  FROM DUAL
) s
ON (m.MENU_ID = s.MENU_ID)
WHEN MATCHED THEN
  UPDATE SET
    m.MENU_NAME = s.MENU_NAME,
    m.MENU_PARENT_ID = s.MENU_PARENT_ID,
    m.MENU_SEQ_NO = s.MENU_SEQ_NO,
    m.MENU_PATH = s.MENU_PATH,
    m.MENU_ICON = s.MENU_ICON,
    m.IS_ACTIVE = s.IS_ACTIVE
WHEN NOT MATCHED THEN
  INSERT (MENU_ID, MENU_NAME, MENU_PARENT_ID, MENU_SEQ_NO, MENU_PATH, MENU_ICON, IS_ACTIVE)
  VALUES (s.MENU_ID, s.MENU_NAME, s.MENU_PARENT_ID, s.MENU_SEQ_NO, s.MENU_PATH, s.MENU_ICON, s.IS_ACTIVE);

COMMIT;
EXIT;

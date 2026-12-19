-- ============================================================================
-- KINSURE LIFE PLATFORM - ENDOWMENT BENEFIT ILLUSTRATION PACKAGE
-- Oracle 19c | Schema: KINS
-- Dedicated stored procedure SP_BUILD_ENDOWMENT_BI builds year-by-year
-- Endowment Policy Benefit Illustration:
--   - Yearly Premium
--   - Cumulative Paid Premium
--   - Death Benefit
--   - Surrender Value (Cumulative Paid Premium * 0.65)
--   - Maturity Value (Sum Assured payable at end of Policy Term)
-- ============================================================================

CREATE OR REPLACE PACKAGE PKG_BENEFIT_ILLUSTRATION IS

  PROCEDURE SP_BUILD_ENDOWMENT_BI(
    P_PROD_CODE         IN  VARCHAR2,
    P_AGE               IN  NUMBER,
    P_GENDER            IN  VARCHAR2 DEFAULT 'M',
    P_TERM              IN  NUMBER,
    P_SUM_ASSURED       IN  NUMBER,
    P_ANNUAL_PREMIUM    IN  NUMBER   DEFAULT NULL,
    P_SURRENDER_FACTOR  IN  NUMBER   DEFAULT 0.65,
    P_OUT_PROD_NAME     OUT VARCHAR2,
    P_OUT_PROD_TYPE     OUT VARCHAR2,
    P_OUT_SURR_YEARS    OUT NUMBER,
    P_OUT_ANNUAL_PREM   OUT NUMBER,
    P_OUT_TOTAL_PREM    OUT NUMBER,
    P_OUT_MATURITY_VAL  OUT NUMBER,
    P_CURSOR            OUT SYS_REFCURSOR
  );

END PKG_BENEFIT_ILLUSTRATION;
/

CREATE OR REPLACE PACKAGE BODY PKG_BENEFIT_ILLUSTRATION IS

  PROCEDURE SP_BUILD_ENDOWMENT_BI(
    P_PROD_CODE         IN  VARCHAR2,
    P_AGE               IN  NUMBER,
    P_GENDER            IN  VARCHAR2 DEFAULT 'M',
    P_TERM              IN  NUMBER,
    P_SUM_ASSURED       IN  NUMBER,
    P_ANNUAL_PREMIUM    IN  NUMBER   DEFAULT NULL,
    P_SURRENDER_FACTOR  IN  NUMBER   DEFAULT 0.65,
    P_OUT_PROD_NAME     OUT VARCHAR2,
    P_OUT_PROD_TYPE     OUT VARCHAR2,
    P_OUT_SURR_YEARS    OUT NUMBER,
    P_OUT_ANNUAL_PREM   OUT NUMBER,
    P_OUT_TOTAL_PREM    OUT NUMBER,
    P_OUT_MATURITY_VAL  OUT NUMBER,
    P_CURSOR            OUT SYS_REFCURSOR
  ) IS
    V_PROD_NAME     VARCHAR2(200);
    V_PROD_TYPE     VARCHAR2(30);
    V_SURR_YEARS    NUMBER := 2;
    V_COVER_CODE    VARCHAR2(50);
    V_RATE          NUMBER;
    V_RATE_PER      NUMBER;
    V_ANNUAL_PREM   NUMBER := NVL(P_ANNUAL_PREMIUM, 0);
    V_TERM          NUMBER := GREATEST(1, LEAST(NVL(P_TERM, 10), 60));
    V_SA            NUMBER := GREATEST(0, NVL(P_SUM_ASSURED, 0));
    V_AGE           NUMBER := NVL(P_AGE, 30);
    V_SURR_FACTOR   NUMBER := NVL(P_SURRENDER_FACTOR, 0.65);
  BEGIN
    IF P_PROD_CODE IS NULL OR TRIM(P_PROD_CODE) = '' THEN
      RAISE_APPLICATION_ERROR(-20701, 'Product code is required to build Endowment Benefit Illustration.');
    END IF;

    -- 1. Lookup Product metadata from MTBL_PRODUCT
    BEGIN
      SELECT PROD_NAME, NVL(PROD_TYPE, 'E'), NVL(PROD_SURR_YEARS, 2)
        INTO V_PROD_NAME, V_PROD_TYPE, V_SURR_YEARS
        FROM MTBL_PRODUCT
       WHERE UPPER(TRIM(PROD_CODE)) = UPPER(TRIM(P_PROD_CODE))
         AND ROWNUM = 1;
    EXCEPTION
      WHEN NO_DATA_FOUND THEN
        V_PROD_NAME  := P_PROD_CODE;
        V_PROD_TYPE  := 'E';
        V_SURR_YEARS := 2;
    END;

    -- Validate Endowment or Unit Linked / VUL product type
    IF UPPER(TRIM(V_PROD_TYPE)) NOT IN ('E', 'ENDOWMENT', 'U', 'ULIP', 'UNIT_LINKED', 'VUL') THEN
      RAISE_APPLICATION_ERROR(
        -20702,
        'Benefit Illustration is available for Endowment and Unit Linked policies (Product [' || P_PROD_CODE || '] has type ' || V_PROD_TYPE || ').'
      );
    END IF;

    -- 2. If Annual Premium not supplied, resolve via PKG_PROPOSAL_TARIFF
    IF V_ANNUAL_PREM <= 0 THEN
      BEGIN
        SELECT COVER_CODE
          INTO V_COVER_CODE
          FROM (
            SELECT pc.MPC_COVER_CODE AS COVER_CODE
              FROM MTBL_PROD_COVER pc
              LEFT JOIN MTBL_COVER c ON c.COVER_CODE = pc.MPC_COVER_CODE
             WHERE UPPER(TRIM(pc.MPC_PROD_CODE)) = UPPER(TRIM(P_PROD_CODE))
             ORDER BY
               CASE WHEN UPPER(NVL(c.COVER_TYPE, '')) IN ('D', 'B', 'BASIC') THEN 0 ELSE 1 END,
               CASE WHEN UPPER(NVL(pc.MPC_DEFAULT_YN, 'N')) = 'Y' THEN 0 ELSE 1 END,
               pc.MPC_COVER_CODE ASC
          )
         WHERE ROWNUM = 1;
      EXCEPTION
        WHEN NO_DATA_FOUND THEN
          V_COVER_CODE := P_PROD_CODE;
      END;

      BEGIN
        PKG_PROPOSAL_TARIFF.GET_PROPOSAL_RATE(
          P_MTH_CODE    => V_COVER_CODE,
          P_MTH_TYPE    => 'BASE',
          P_AGE         => V_AGE,
          P_TERM        => V_TERM,
          P_GENDER      => NVL(P_GENDER, 'M'),
          P_EFF_DT      => SYSDATE,
          P_RATE        => V_RATE,
          P_RATE_PER    => V_RATE_PER,
          P_SUM_ASSURED => V_SA
        );
        V_ANNUAL_PREM := PKG_PROPOSAL_TARIFF.CALC_PREMIUM(V_SA, V_RATE, V_RATE_PER);
      EXCEPTION
        WHEN OTHERS THEN
          -- Fallback indicative annual rate if tariff not configured for this age/term
          V_ANNUAL_PREM := ROUND((V_SA / 1000) * GREATEST(1.5, (V_AGE * 0.12) + (V_TERM * 0.05)), 2);
      END;
    END IF;

    -- 3. Populate summary OUT parameters
    P_OUT_PROD_NAME    := V_PROD_NAME;
    P_OUT_PROD_TYPE    := V_PROD_TYPE;
    P_OUT_SURR_YEARS   := V_SURR_YEARS;
    P_OUT_ANNUAL_PREM  := ROUND(V_ANNUAL_PREM, 2);
    P_OUT_TOTAL_PREM   := ROUND(V_ANNUAL_PREM * V_TERM, 2);
    P_OUT_MATURITY_VAL := ROUND(V_SA, 2);

    -- 4. Build Year-by-Year Endowment Benefit Illustration Projection (Year 1..Term)
    OPEN P_CURSOR FOR
      SELECT
        LEVEL AS POLICY_YEAR,
        V_AGE + LEVEL AS ATTAINED_AGE,
        ROUND(V_ANNUAL_PREM, 2) AS YEARLY_PREMIUM,
        ROUND(V_ANNUAL_PREM * LEVEL, 2) AS CUMULATIVE_PAID_PREMIUM,
        ROUND(GREATEST(V_SA, V_ANNUAL_PREM * LEVEL), 2) AS DEATH_BENEFIT,
        ROUND((V_ANNUAL_PREM * LEVEL) * V_SURR_FACTOR, 2) AS SURRENDER_VALUE,
        CASE WHEN LEVEL = V_TERM THEN ROUND(V_SA, 2) ELSE 0 END AS MATURITY_VALUE
      FROM DUAL
      CONNECT BY LEVEL <= V_TERM
      ORDER BY LEVEL ASC;
  END SP_BUILD_ENDOWMENT_BI;

END PKG_BENEFIT_ILLUSTRATION;
/

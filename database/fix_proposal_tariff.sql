-- ============================================================================
-- KINS ENTERPRISE LIFE INSURANCE CORE SYSTEM
-- FIX: PKG_PROPOSAL_TARIFF.GET_PROPOSAL_RATE
-- 1) Looks up tariff strictly by the selected Cover / Tariff Code (P_MTH_CODE)
-- 2) Raises ORA-20601 if no active Tariff Head exists for the Cover
-- 3) Raises ORA-20602 if no matching Tariff Rate exists for Age/Term/Gender
--    (removes silent 2.50 default fallback)
-- ============================================================================

CREATE OR REPLACE PACKAGE BODY PKG_PROPOSAL_TARIFF IS
  PROCEDURE GET_PROPOSAL_RATE(
    P_MTH_CODE     IN VARCHAR2,
    P_MTH_TYPE     IN VARCHAR2 DEFAULT 'BASE',
    P_AGE          IN NUMBER,
    P_TERM         IN NUMBER,
    P_GENDER       IN VARCHAR2,
    P_EFF_DT       IN DATE DEFAULT SYSDATE,
    P_RATE         OUT NUMBER,
    P_RATE_PER     OUT NUMBER
  ) IS
    V_RATE_PER   NUMBER := 1000;
    V_RATE       NUMBER := NULL;
    V_HEAD_CNT   NUMBER := 0;
    V_EFF_DT     DATE   := TRUNC(NVL(P_EFF_DT, SYSDATE));
  BEGIN
    IF P_MTH_CODE IS NULL OR TRIM(P_MTH_CODE) = '' THEN
      RAISE_APPLICATION_ERROR(-20601, 'Cover / Tariff code is required for premium calculation.');
    END IF;

    -- 1. Verify active Tariff Head exists for this Cover / Tariff Code
    SELECT COUNT(1)
    INTO V_HEAD_CNT
    FROM M_LIFE_TARIFF_HEAD
    WHERE UPPER(TRIM(MTH_CODE)) = UPPER(TRIM(P_MTH_CODE))
      AND V_EFF_DT BETWEEN TRUNC(NVL(MTH_FM_DT, DATE '1900-01-01')) AND TRUNC(NVL(MTH_TO_DT, DATE '2999-12-31'));

    IF V_HEAD_CNT = 0 THEN
      RAISE_APPLICATION_ERROR(
        -20601,
        'No active tariff rate table configured for Cover [' || P_MTH_CODE || ']. Please define the tariff in Rating Engine.'
      );
    END IF;

    SELECT TO_NUMBER(NVL(MTH_RATE_PER, '1000'))
    INTO V_RATE_PER
    FROM M_LIFE_TARIFF_HEAD
    WHERE UPPER(TRIM(MTH_CODE)) = UPPER(TRIM(P_MTH_CODE))
      AND ROWNUM = 1;

    -- 2. Look up matching rate in M_LIFE_TARIFF_DETAIL for Age / Term / Gender
    BEGIN
      SELECT MAX(TO_NUMBER(MTD_RATE))
      INTO V_RATE
      FROM M_LIFE_TARIFF_DETAIL
      WHERE UPPER(TRIM(MTD_MTH_CODE)) = UPPER(TRIM(P_MTH_CODE))
        AND (MTD_PARAM_01_FM IS NULL OR TO_NUMBER(MTD_PARAM_01_FM) <= P_AGE)
        AND (MTD_PARAM_01_TO IS NULL OR TO_NUMBER(MTD_PARAM_01_TO) >= P_AGE)
        AND (MTD_PARAM_02_FM IS NULL OR TO_NUMBER(MTD_PARAM_02_FM) <= P_TERM)
        AND (MTD_PARAM_02_TO IS NULL OR TO_NUMBER(MTD_PARAM_02_TO) >= P_TERM)
        AND (
          MTD_PARAM_03_FM IS NULL
          OR UPPER(TRIM(MTD_PARAM_03_FM)) IN ('ALL', 'ANY', 'B', 'BOTH')
          OR UPPER(TRIM(MTD_PARAM_03_FM)) = UPPER(TRIM(P_GENDER))
        );
    EXCEPTION
      WHEN OTHERS THEN
        V_RATE := NULL;
    END;

    -- 3. If no rate found in M_LIFE_TARIFF_DETAIL, raise clear error (NO silent 2.50 fallback)
    IF V_RATE IS NULL OR V_RATE <= 0 THEN
      RAISE_APPLICATION_ERROR(
        -20602,
        'No tariff rate defined for Cover [' || P_MTH_CODE || '] with Age=' || P_AGE ||
        ', Term=' || P_TERM || ', Gender=' || NVL(P_GENDER, 'N/A') ||
        '. Please configure the matching tariff rate in Rating Engine.'
      );
    END IF;

    P_RATE := V_RATE;
    P_RATE_PER := NVL(V_RATE_PER, 1000);
  END GET_PROPOSAL_RATE;
END PKG_PROPOSAL_TARIFF;
/

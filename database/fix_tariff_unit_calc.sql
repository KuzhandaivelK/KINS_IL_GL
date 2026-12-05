-- ============================================================================
-- KINSURE LIFE PLATFORM - FIX TARIFF PREMIUM CALCULATION FOR PER 1 UNIT (FIXED)
-- AND DYNAMIC SA (SUM ASSURED) PARAMETER MATCHING IN PKG_PROPOSAL_TARIFF
-- Oracle 19c | Schema: KINS
-- ============================================================================

CREATE OR REPLACE PACKAGE PKG_PROPOSAL_TARIFF IS
  PROCEDURE GET_PROPOSAL_RATE(
    P_MTH_CODE     IN VARCHAR2,
    P_MTH_TYPE     IN VARCHAR2 DEFAULT 'BASE',
    P_AGE          IN NUMBER,
    P_TERM         IN NUMBER,
    P_GENDER       IN VARCHAR2,
    P_EFF_DT       IN DATE     DEFAULT SYSDATE,
    P_RATE         OUT NUMBER,
    P_RATE_PER     OUT NUMBER,
    P_SUM_ASSURED  IN NUMBER   DEFAULT NULL
  );

  FUNCTION CALC_PREMIUM(
    P_SUM_ASSURED  IN NUMBER,
    P_RATE         IN NUMBER,
    P_RATE_PER     IN NUMBER
  ) RETURN NUMBER;
END PKG_PROPOSAL_TARIFF;
/

CREATE OR REPLACE PACKAGE BODY PKG_PROPOSAL_TARIFF IS

  FUNCTION MATCH_PARAM(
    P_PARAM_NAME   IN VARCHAR2,
    P_FM           IN VARCHAR2,
    P_TO           IN VARCHAR2,
    P_AGE          IN NUMBER,
    P_TERM         IN NUMBER,
    P_GENDER       IN VARCHAR2,
    P_SUM_ASSURED  IN NUMBER
  ) RETURN NUMBER IS
    V_NAME VARCHAR2(50) := UPPER(TRIM(NVL(P_PARAM_NAME, '')));
    V_FM   VARCHAR2(100) := TRIM(P_FM);
    V_TO   VARCHAR2(100) := TRIM(P_TO);
    V_VAL  NUMBER;
  BEGIN
    IF V_NAME IS NULL OR (V_FM IS NULL AND V_TO IS NULL) THEN
      RETURN 1;
    END IF;

    IF V_NAME IN ('GENDER', 'SEX') THEN
      IF V_FM IS NULL OR UPPER(V_FM) IN ('ALL', 'ANY', 'B', 'BOTH') OR UPPER(V_FM) = UPPER(TRIM(NVL(P_GENDER, ''))) THEN
        RETURN 1;
      END IF;
      RETURN 0;
    END IF;

    IF V_NAME IN ('AGE', 'ENTRY_AGE') THEN
      V_VAL := P_AGE;
    ELSIF V_NAME IN ('TERM', 'POL_TERM', 'POLICY_TERM', 'PPT') THEN
      V_VAL := P_TERM;
    ELSIF V_NAME IN ('SA', 'SUM_ASSURED', 'SUMASSURED') THEN
      IF P_SUM_ASSURED IS NULL THEN
        RETURN 1;
      END IF;
      V_VAL := P_SUM_ASSURED;
    ELSE
      -- Unrecognized/optional custom parameter slot -> do not reject
      RETURN 1;
    END IF;

    IF V_FM IS NOT NULL AND TO_NUMBER(V_FM) > V_VAL THEN
      RETURN 0;
    END IF;
    IF V_TO IS NOT NULL AND TO_NUMBER(V_TO) < V_VAL THEN
      RETURN 0;
    END IF;
    RETURN 1;
  EXCEPTION
    WHEN OTHERS THEN
      RETURN 0;
  END MATCH_PARAM;

  PROCEDURE GET_PROPOSAL_RATE(
    P_MTH_CODE     IN VARCHAR2,
    P_MTH_TYPE     IN VARCHAR2 DEFAULT 'BASE',
    P_AGE          IN NUMBER,
    P_TERM         IN NUMBER,
    P_GENDER       IN VARCHAR2,
    P_EFF_DT       IN DATE     DEFAULT SYSDATE,
    P_RATE         OUT NUMBER,
    P_RATE_PER     OUT NUMBER,
    P_SUM_ASSURED  IN NUMBER   DEFAULT NULL
  ) IS
    V_RATE_PER   NUMBER := 1000;
    V_RATE       NUMBER := NULL;
    V_HEAD_CNT   NUMBER := 0;
    V_EFF_DT     DATE   := TRUNC(NVL(P_EFF_DT, SYSDATE));
    V_P1         VARCHAR2(50);
    V_P2         VARCHAR2(50);
    V_P3         VARCHAR2(50);
    V_P4         VARCHAR2(50);
  BEGIN
    IF P_MTH_CODE IS NULL OR TRIM(P_MTH_CODE) = '' THEN
      RAISE_APPLICATION_ERROR(-20601, 'Cover / Tariff code is required for premium calculation.');
    END IF;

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

    SELECT TO_NUMBER(NVL(MTH_RATE_PER, '1000')),
           NVL(MTH_PARAM_01, 'AGE'),
           NVL(MTH_PARAM_02, 'TERM'),
           NVL(MTH_PARAM_03, 'GENDER'),
           MTH_PARAM_04
    INTO V_RATE_PER, V_P1, V_P2, V_P3, V_P4
    FROM M_LIFE_TARIFF_HEAD
    WHERE UPPER(TRIM(MTH_CODE)) = UPPER(TRIM(P_MTH_CODE))
      AND ROWNUM = 1;

    V_RATE := NULL;
    FOR rec IN (
      SELECT MTD_PARAM_01_FM, MTD_PARAM_01_TO,
             MTD_PARAM_02_FM, MTD_PARAM_02_TO,
             MTD_PARAM_03_FM, MTD_PARAM_03_TO,
             MTD_PARAM_04_FM, MTD_PARAM_04_TO,
             MTD_RATE
        FROM M_LIFE_TARIFF_DETAIL
       WHERE UPPER(TRIM(MTD_MTH_CODE)) = UPPER(TRIM(P_MTH_CODE))
         AND V_EFF_DT BETWEEN TRUNC(NVL(MTD_EFF_FM_DT, DATE '1900-01-01'))
                          AND TRUNC(NVL(MTD_EFF_TO_DT, DATE '2999-12-31'))
    ) LOOP
      IF MATCH_PARAM(V_P1, rec.MTD_PARAM_01_FM, rec.MTD_PARAM_01_TO, P_AGE, P_TERM, P_GENDER, P_SUM_ASSURED) = 1
         AND MATCH_PARAM(V_P2, rec.MTD_PARAM_02_FM, rec.MTD_PARAM_02_TO, P_AGE, P_TERM, P_GENDER, P_SUM_ASSURED) = 1
         AND MATCH_PARAM(V_P3, rec.MTD_PARAM_03_FM, rec.MTD_PARAM_03_TO, P_AGE, P_TERM, P_GENDER, P_SUM_ASSURED) = 1
         AND MATCH_PARAM(V_P4, rec.MTD_PARAM_04_FM, rec.MTD_PARAM_04_TO, P_AGE, P_TERM, P_GENDER, P_SUM_ASSURED) = 1
      THEN
        BEGIN
          IF V_RATE IS NULL OR TO_NUMBER(rec.MTD_RATE) > V_RATE THEN
            V_RATE := TO_NUMBER(rec.MTD_RATE);
          END IF;
        EXCEPTION
          WHEN OTHERS THEN NULL;
        END;
      END IF;
    END LOOP;

    IF V_RATE IS NULL OR V_RATE <= 0 THEN
      RAISE_APPLICATION_ERROR(
        -20602,
        'No tariff rate defined for Cover [' || P_MTH_CODE || '] with Age=' || P_AGE ||
        ', Term=' || P_TERM || ', Gender=' || NVL(P_GENDER, 'N/A') ||
        CASE WHEN P_SUM_ASSURED IS NOT NULL THEN ', SA=' || P_SUM_ASSURED ELSE '' END ||
        '. Please configure the matching tariff rate in Rating Engine.'
      );
    END IF;

    P_RATE := V_RATE;
    P_RATE_PER := NVL(V_RATE_PER, 1000);
  END GET_PROPOSAL_RATE;

  FUNCTION CALC_PREMIUM(
    P_SUM_ASSURED  IN NUMBER,
    P_RATE         IN NUMBER,
    P_RATE_PER     IN NUMBER
  ) RETURN NUMBER IS
    V_RP NUMBER := NVL(P_RATE_PER, 1000);
  BEGIN
    IF V_RP <= 0 THEN
      V_RP := 1000;
    END IF;
    -- When Rate Basis is 1 (Per 1 Unit / Fixed Premium), Premium = Rate / RatePer directly from Rate Table
    IF V_RP = 1 THEN
      RETURN ROUND(NVL(P_RATE, 0) / V_RP, 2);
    END IF;
    -- Standard SA-based tariff (Per 1,000 SA or Per 100 % SA): (Sum Assured / RatePer) * Rate
    RETURN ROUND((NVL(P_SUM_ASSURED, 0) / V_RP) * NVL(P_RATE, 0), 2);
  END CALC_PREMIUM;

END PKG_PROPOSAL_TARIFF;
/

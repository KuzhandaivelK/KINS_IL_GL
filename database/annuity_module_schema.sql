SET DEFINE OFF;
-- ============================================================================
-- KINS CORE LIFE SYSTEM
-- MODULE: ANNUITY (Product Config, Transactions, Payouts, Actuarial Valuation)
-- Tables: MTBL_ANNUITY_PRODUCT, T_ANNUITY_CONTRACT, T_ANNUITY_PAYOUT,
--         T_ANNUITY_VALUATION_RUN, T_ANNUITY_VALUATION_DETAIL
-- Package: PKG_ANNUITY_ENGINE
-- ============================================================================

-- 1. Sequences
DECLARE
  v_cnt NUMBER;
BEGIN
  SELECT COUNT(*) INTO v_cnt FROM user_sequences WHERE sequence_name = 'SEQ_ANN_PROD_ID';
  IF v_cnt = 0 THEN
    EXECUTE IMMEDIATE 'CREATE SEQUENCE SEQ_ANN_PROD_ID START WITH 101 INCREMENT BY 1 NOCACHE NOCYCLE';
  END IF;

  SELECT COUNT(*) INTO v_cnt FROM user_sequences WHERE sequence_name = 'SEQ_ANN_CONT_ID';
  IF v_cnt = 0 THEN
    EXECUTE IMMEDIATE 'CREATE SEQUENCE SEQ_ANN_CONT_ID START WITH 10001 INCREMENT BY 1 NOCACHE NOCYCLE';
  END IF;

  SELECT COUNT(*) INTO v_cnt FROM user_sequences WHERE sequence_name = 'SEQ_ANN_PAY_ID';
  IF v_cnt = 0 THEN
    EXECUTE IMMEDIATE 'CREATE SEQUENCE SEQ_ANN_PAY_ID START WITH 10001 INCREMENT BY 1 NOCACHE NOCYCLE';
  END IF;

  SELECT COUNT(*) INTO v_cnt FROM user_sequences WHERE sequence_name = 'SEQ_ANN_VAL_ID';
  IF v_cnt = 0 THEN
    EXECUTE IMMEDIATE 'CREATE SEQUENCE SEQ_ANN_VAL_ID START WITH 1001 INCREMENT BY 1 NOCACHE NOCYCLE';
  END IF;

  SELECT COUNT(*) INTO v_cnt FROM user_sequences WHERE sequence_name = 'SEQ_ANN_VAL_DTL_ID';
  IF v_cnt = 0 THEN
    EXECUTE IMMEDIATE 'CREATE SEQUENCE SEQ_ANN_VAL_DTL_ID START WITH 10001 INCREMENT BY 1 NOCACHE NOCYCLE';
  END IF;
END;
/

-- 2. MTBL_ANNUITY_PRODUCT (Annuity Product Configuration)
DECLARE
  v_cnt NUMBER;
BEGIN
  SELECT COUNT(*) INTO v_cnt FROM user_tables WHERE table_name = 'MTBL_ANNUITY_PRODUCT';
  IF v_cnt = 0 THEN
    EXECUTE IMMEDIATE '
      CREATE TABLE MTBL_ANNUITY_PRODUCT (
        ANN_PROD_ID           NUMBER(10,0)    NOT NULL,
        PROD_CODE             VARCHAR2(30)    NOT NULL,
        PROD_NAME             VARCHAR2(150)   NOT NULL,
        ANNUITY_TYPE          VARCHAR2(30)    NOT NULL,
        PAYOUT_MODES          VARCHAR2(100)   DEFAULT ''MONTHLY,QUARTERLY,SEMI_ANNUAL,ANNUAL'' NOT NULL,
        MIN_ENTRY_AGE         NUMBER(3,0)     DEFAULT 40 NOT NULL,
        MAX_ENTRY_AGE         NUMBER(3,0)     DEFAULT 80 NOT NULL,
        MIN_PURCHASE_PRICE    NUMBER(17,2)    DEFAULT 10000 NOT NULL,
        MAX_PURCHASE_PRICE    NUMBER(17,2)    DEFAULT 50000000 NOT NULL,
        MIN_DEFERMENT_YRS     NUMBER(3,0)     DEFAULT 0 NOT NULL,
        MAX_DEFERMENT_YRS     NUMBER(3,0)     DEFAULT 20 NOT NULL,
        GUARANTEE_PERIOD_YRS  NUMBER(3,0)     DEFAULT 0 NOT NULL,
        BASE_ANNUITY_RATE_PCT NUMBER(6,3)     DEFAULT 6.500 NOT NULL,
        ESCALATION_RATE_PCT   NUMBER(6,3)     DEFAULT 0 NOT NULL,
        JOINT_SURVIVOR_PCT    NUMBER(6,2)     DEFAULT 0 NOT NULL,
        DEATH_BENEFIT_PCT     NUMBER(6,2)     DEFAULT 100 NOT NULL,
        DISCOUNT_RATE_PCT     NUMBER(6,3)     DEFAULT 5.500 NOT NULL,
        MORTALITY_LOADING_PCT NUMBER(6,3)     DEFAULT 0 NOT NULL,
        IS_ACTIVE             CHAR(1)         DEFAULT ''Y'' NOT NULL,
        CREATED_BY            VARCHAR2(50)    DEFAULT ''ADMIN'' NOT NULL,
        CREATED_ON            DATE            DEFAULT SYSDATE NOT NULL,
        MODIFIED_BY           VARCHAR2(50),
        MODIFIED_ON           DATE,
        CONSTRAINT PK_MTBL_ANN_PROD PRIMARY KEY (ANN_PROD_ID),
        CONSTRAINT UQ_MTBL_ANN_PROD_CODE UNIQUE (PROD_CODE),
        CONSTRAINT CHK_ANN_PROD_TYPE CHECK (ANNUITY_TYPE IN (''IMMEDIATE'', ''DEFERRED'', ''JOINT_LIFE'', ''PERIOD_CERTAIN'', ''RETURN_OF_CORPUS'')),
        CONSTRAINT CHK_ANN_PROD_ACT CHECK (IS_ACTIVE IN (''Y'', ''N''))
      )
    ';
  END IF;
END;
/

-- 3. T_ANNUITY_CONTRACT (Annuity Transactions / Issued Contracts)
DECLARE
  v_cnt NUMBER;
BEGIN
  SELECT COUNT(*) INTO v_cnt FROM user_tables WHERE table_name = 'T_ANNUITY_CONTRACT';
  IF v_cnt = 0 THEN
    EXECUTE IMMEDIATE '
      CREATE TABLE T_ANNUITY_CONTRACT (
        CONTRACT_ID             NUMBER(10,0)    NOT NULL,
        CONTRACT_NO             VARCHAR2(40)    NOT NULL,
        PROD_CODE               VARCHAR2(30)    NOT NULL,
        PROD_NAME               VARCHAR2(150)   NOT NULL,
        ANNUITY_TYPE            VARCHAR2(30)    NOT NULL,
        SOURCE_CHANNEL          VARCHAR2(20)    DEFAULT ''CORE'' NOT NULL,
        CUST_AUTH_ID            NUMBER(10,0),
        ORG_ID                  NUMBER(10,0),
        ANNUITANT_NAME          VARCHAR2(150)   NOT NULL,
        ANNUITANT_DOB           DATE,
        ANNUITANT_AGE           NUMBER(3,0)     NOT NULL,
        ANNUITANT_GENDER        CHAR(1)         DEFAULT ''M'' NOT NULL,
        JOINT_ANNUITANT_NAME    VARCHAR2(150),
        JOINT_ANNUITANT_AGE     NUMBER(3,0),
        NOMINEE_NAME            VARCHAR2(150),
        NOMINEE_RELATION        VARCHAR2(60),
        PURCHASE_PRICE          NUMBER(17,2)    NOT NULL,
        DEFERMENT_YEARS         NUMBER(3,0)     DEFAULT 0 NOT NULL,
        VESTING_DATE            DATE            NOT NULL,
        PAYOUT_FREQ             VARCHAR2(20)    DEFAULT ''MONTHLY'' NOT NULL,
        EFFECTIVE_RATE_PCT      NUMBER(6,3)     DEFAULT 6.500 NOT NULL,
        ANNUAL_ANNUITY_AMT      NUMBER(17,2)    NOT NULL,
        INSTALLMENT_PAYOUT_AMT  NUMBER(17,2)    NOT NULL,
        GUARANTEE_PERIOD_YRS    NUMBER(3,0)     DEFAULT 0 NOT NULL,
        ESCALATION_RATE_PCT     NUMBER(6,3)     DEFAULT 0 NOT NULL,
        DEATH_BENEFIT_AMT       NUMBER(17,2)    DEFAULT 0 NOT NULL,
        TOTAL_PAYOUTS_PAID      NUMBER(17,2)    DEFAULT 0 NOT NULL,
        NEXT_PAYOUT_DATE        DATE,
        BANK_NAME               VARCHAR2(120),
        IBAN                    VARCHAR2(60),
        CONTRACT_STATUS         VARCHAR2(30)    DEFAULT ''IN_PAYOUT'' NOT NULL,
        GL_PURCHASE_VOUCHER_NO  VARCHAR2(40),
        REMARKS                 VARCHAR2(500),
        IS_ACTIVE               CHAR(1)         DEFAULT ''Y'' NOT NULL,
        CREATED_BY              VARCHAR2(50)    DEFAULT ''ADMIN'' NOT NULL,
        CREATED_ON              DATE            DEFAULT SYSDATE NOT NULL,
        MODIFIED_BY             VARCHAR2(50),
        MODIFIED_ON             DATE,
        CONSTRAINT PK_T_ANN_CONTRACT PRIMARY KEY (CONTRACT_ID),
        CONSTRAINT UQ_T_ANN_CONTRACT_NO UNIQUE (CONTRACT_NO),
        CONSTRAINT FK_ANN_CONT_PROD FOREIGN KEY (PROD_CODE) REFERENCES MTBL_ANNUITY_PRODUCT (PROD_CODE),
        CONSTRAINT CHK_ANN_CONT_STATUS CHECK (CONTRACT_STATUS IN (''PENDING_PAYMENT'', ''DEFERRED'', ''IN_PAYOUT'', ''SUSPENDED'', ''TERMINATED_DEATH'', ''SURRENDERED'')),
        CONSTRAINT CHK_ANN_CONT_ACT CHECK (IS_ACTIVE IN (''Y'', ''N''))
      )
    ';
    EXECUTE IMMEDIATE 'CREATE INDEX IDX_ANN_CONT_ORG ON T_ANNUITY_CONTRACT (ORG_ID)';
    EXECUTE IMMEDIATE 'CREATE INDEX IDX_ANN_CONT_CUST ON T_ANNUITY_CONTRACT (CUST_AUTH_ID)';
    EXECUTE IMMEDIATE 'CREATE INDEX IDX_ANN_CONT_STATUS ON T_ANNUITY_CONTRACT (CONTRACT_STATUS)';
  END IF;
END;
/

-- 4. T_ANNUITY_PAYOUT (Scheduled & Disbursed Annuity Payouts)
DECLARE
  v_cnt NUMBER;
BEGIN
  SELECT COUNT(*) INTO v_cnt FROM user_tables WHERE table_name = 'T_ANNUITY_PAYOUT';
  IF v_cnt = 0 THEN
    EXECUTE IMMEDIATE '
      CREATE TABLE T_ANNUITY_PAYOUT (
        PAYOUT_ID             NUMBER(10,0)    NOT NULL,
        PAYOUT_NO             VARCHAR2(40)    NOT NULL,
        CONTRACT_ID           NUMBER(10,0)    NOT NULL,
        CONTRACT_NO           VARCHAR2(40)    NOT NULL,
        INSTALLMENT_NO        NUMBER(5,0)     NOT NULL,
        DUE_DATE              DATE            NOT NULL,
        PAID_DATE             DATE,
        GROSS_PAYOUT_AMT      NUMBER(17,2)    NOT NULL,
        TAX_DEDUCTED_AMT      NUMBER(17,2)    DEFAULT 0 NOT NULL,
        NET_PAYOUT_AMT        NUMBER(17,2)    NOT NULL,
        PAY_MODE              VARCHAR2(30)    DEFAULT ''BANK_TRANSFER'',
        PAYMENT_REF_NO        VARCHAR2(80),
        GL_VOUCHER_NO         VARCHAR2(40),
        PAYOUT_STATUS         VARCHAR2(20)    DEFAULT ''DUE'' NOT NULL,
        CREATED_BY            VARCHAR2(50)    DEFAULT ''ADMIN'' NOT NULL,
        CREATED_ON            DATE            DEFAULT SYSDATE NOT NULL,
        CONSTRAINT PK_T_ANN_PAYOUT PRIMARY KEY (PAYOUT_ID),
        CONSTRAINT UQ_T_ANN_PAYOUT_NO UNIQUE (PAYOUT_NO),
        CONSTRAINT FK_ANN_PAY_CONT FOREIGN KEY (CONTRACT_ID) REFERENCES T_ANNUITY_CONTRACT (CONTRACT_ID),
        CONSTRAINT CHK_ANN_PAY_STATUS CHECK (PAYOUT_STATUS IN (''DUE'', ''PAID'', ''HOLD''))
      )
    ';
    EXECUTE IMMEDIATE 'CREATE INDEX IDX_ANN_PAY_CONT ON T_ANNUITY_PAYOUT (CONTRACT_ID)';
  END IF;
END;
/

-- 5. T_ANNUITY_VALUATION_RUN & T_ANNUITY_VALUATION_DETAIL (Actuarial Valuation)
DECLARE
  v_cnt NUMBER;
BEGIN
  SELECT COUNT(*) INTO v_cnt FROM user_tables WHERE table_name = 'T_ANNUITY_VALUATION_RUN';
  IF v_cnt = 0 THEN
    EXECUTE IMMEDIATE '
      CREATE TABLE T_ANNUITY_VALUATION_RUN (
        VAL_RUN_ID              NUMBER(10,0)    NOT NULL,
        VAL_RUN_NO              VARCHAR2(40)    NOT NULL,
        VALUATION_DATE          DATE            NOT NULL,
        DISCOUNT_RATE_PCT       NUMBER(6,3)     NOT NULL,
        MORTALITY_BASIS         VARCHAR2(60)    DEFAULT ''IALM_2012_14_ANNUITANT'' NOT NULL,
        INFLATION_RATE_PCT      NUMBER(6,3)     DEFAULT 0 NOT NULL,
        TOTAL_CONTRACTS         NUMBER(10,0)    DEFAULT 0 NOT NULL,
        TOTAL_PURCHASE_CORPUS   NUMBER(17,2)    DEFAULT 0 NOT NULL,
        TOTAL_ANNUAL_LIABILITY  NUMBER(17,2)    DEFAULT 0 NOT NULL,
        MATHEMATICAL_RESERVE    NUMBER(17,2)    DEFAULT 0 NOT NULL,
        STATUTORY_RESERVE       NUMBER(17,2)    DEFAULT 0 NOT NULL,
        SOLVENCY_MARGIN         NUMBER(17,2)    DEFAULT 0 NOT NULL,
        RUN_BY                  VARCHAR2(50)    DEFAULT ''ADMIN'' NOT NULL,
        RUN_ON                  DATE            DEFAULT SYSDATE NOT NULL,
        CONSTRAINT PK_T_ANN_VAL_RUN PRIMARY KEY (VAL_RUN_ID),
        CONSTRAINT UQ_T_ANN_VAL_RUN_NO UNIQUE (VAL_RUN_NO)
      )
    ';
  END IF;

  SELECT COUNT(*) INTO v_cnt FROM user_tables WHERE table_name = 'T_ANNUITY_VALUATION_DETAIL';
  IF v_cnt = 0 THEN
    EXECUTE IMMEDIATE '
      CREATE TABLE T_ANNUITY_VALUATION_DETAIL (
        VAL_DTL_ID              NUMBER(10,0)    NOT NULL,
        VAL_RUN_ID              NUMBER(10,0)    NOT NULL,
        CONTRACT_ID             NUMBER(10,0)    NOT NULL,
        CONTRACT_NO             VARCHAR2(40)    NOT NULL,
        ANNUITANT_NAME          VARCHAR2(150)   NOT NULL,
        PROD_CODE               VARCHAR2(30)    NOT NULL,
        ANNUITY_TYPE            VARCHAR2(30)    NOT NULL,
        CURRENT_AGE             NUMBER(3,0)     NOT NULL,
        REMAINING_LIFE_EXP_YRS  NUMBER(5,2)     NOT NULL,
        ANNUAL_ANNUITY_AMT      NUMBER(17,2)    NOT NULL,
        PV_FUTURE_PAYOUTS       NUMBER(17,2)    NOT NULL,
        PV_DEATH_BENEFIT        NUMBER(17,2)    NOT NULL,
        MATHEMATICAL_RESERVE    NUMBER(17,2)    NOT NULL,
        STATUTORY_RESERVE       NUMBER(17,2)    NOT NULL,
        CONSTRAINT PK_T_ANN_VAL_DTL PRIMARY KEY (VAL_DTL_ID),
        CONSTRAINT FK_ANN_VAL_DTL_RUN FOREIGN KEY (VAL_RUN_ID) REFERENCES T_ANNUITY_VALUATION_RUN (VAL_RUN_ID)
      )
    ';
    EXECUTE IMMEDIATE 'CREATE INDEX IDX_ANN_VAL_DTL_RUN ON T_ANNUITY_VALUATION_DETAIL (VAL_RUN_ID)';
  END IF;
END;
/

-- 6. Seed Default Annuity Products if empty
DECLARE
  v_cnt NUMBER;
BEGIN
  SELECT COUNT(*) INTO v_cnt FROM MTBL_ANNUITY_PRODUCT;
  IF v_cnt = 0 THEN
    INSERT INTO MTBL_ANNUITY_PRODUCT (
      ANN_PROD_ID, PROD_CODE, PROD_NAME, ANNUITY_TYPE, PAYOUT_MODES,
      MIN_ENTRY_AGE, MAX_ENTRY_AGE, MIN_PURCHASE_PRICE, MAX_PURCHASE_PRICE,
      MIN_DEFERMENT_YRS, MAX_DEFERMENT_YRS, GUARANTEE_PERIOD_YRS,
      BASE_ANNUITY_RATE_PCT, ESCALATION_RATE_PCT, JOINT_SURVIVOR_PCT,
      DEATH_BENEFIT_PCT, DISCOUNT_RATE_PCT, MORTALITY_LOADING_PCT, IS_ACTIVE, CREATED_BY
    ) VALUES (
      SEQ_ANN_PROD_ID.NEXTVAL, 'ANN-IMM-LIFE', 'Immediate Single Life Annuity', 'IMMEDIATE',
      'MONTHLY,QUARTERLY,SEMI_ANNUAL,ANNUAL', 40, 85, 25000, 50000000,
      0, 0, 0, 7.250, 0, 0, 0, 5.500, 0, 'Y', 'ADMIN'
    );

    INSERT INTO MTBL_ANNUITY_PRODUCT (
      ANN_PROD_ID, PROD_CODE, PROD_NAME, ANNUITY_TYPE, PAYOUT_MODES,
      MIN_ENTRY_AGE, MAX_ENTRY_AGE, MIN_PURCHASE_PRICE, MAX_PURCHASE_PRICE,
      MIN_DEFERMENT_YRS, MAX_DEFERMENT_YRS, GUARANTEE_PERIOD_YRS,
      BASE_ANNUITY_RATE_PCT, ESCALATION_RATE_PCT, JOINT_SURVIVOR_PCT,
      DEATH_BENEFIT_PCT, DISCOUNT_RATE_PCT, MORTALITY_LOADING_PCT, IS_ACTIVE, CREATED_BY
    ) VALUES (
      SEQ_ANN_PROD_ID.NEXTVAL, 'ANN-IMM-ROP', 'Immediate Annuity with Return of Purchase Price', 'RETURN_OF_CORPUS',
      'MONTHLY,QUARTERLY,SEMI_ANNUAL,ANNUAL', 35, 80, 25000, 50000000,
      0, 0, 10, 6.400, 0, 0, 100, 5.500, 0, 'Y', 'ADMIN'
    );

    INSERT INTO MTBL_ANNUITY_PRODUCT (
      ANN_PROD_ID, PROD_CODE, PROD_NAME, ANNUITY_TYPE, PAYOUT_MODES,
      MIN_ENTRY_AGE, MAX_ENTRY_AGE, MIN_PURCHASE_PRICE, MAX_PURCHASE_PRICE,
      MIN_DEFERMENT_YRS, MAX_DEFERMENT_YRS, GUARANTEE_PERIOD_YRS,
      BASE_ANNUITY_RATE_PCT, ESCALATION_RATE_PCT, JOINT_SURVIVOR_PCT,
      DEATH_BENEFIT_PCT, DISCOUNT_RATE_PCT, MORTALITY_LOADING_PCT, IS_ACTIVE, CREATED_BY
    ) VALUES (
      SEQ_ANN_PROD_ID.NEXTVAL, 'ANN-DEF-RET', 'Deferred Retirement Pension Plan', 'DEFERRED',
      'MONTHLY,QUARTERLY,SEMI_ANNUAL,ANNUAL', 25, 65, 50000, 50000000,
      1, 20, 10, 6.800, 3.000, 0, 100, 5.500, 0, 'Y', 'ADMIN'
    );

    INSERT INTO MTBL_ANNUITY_PRODUCT (
      ANN_PROD_ID, PROD_CODE, PROD_NAME, ANNUITY_TYPE, PAYOUT_MODES,
      MIN_ENTRY_AGE, MAX_ENTRY_AGE, MIN_PURCHASE_PRICE, MAX_PURCHASE_PRICE,
      MIN_DEFERMENT_YRS, MAX_DEFERMENT_YRS, GUARANTEE_PERIOD_YRS,
      BASE_ANNUITY_RATE_PCT, ESCALATION_RATE_PCT, JOINT_SURVIVOR_PCT,
      DEATH_BENEFIT_PCT, DISCOUNT_RATE_PCT, MORTALITY_LOADING_PCT, IS_ACTIVE, CREATED_BY
    ) VALUES (
      SEQ_ANN_PROD_ID.NEXTVAL, 'ANN-JNT-SURV', 'Joint Life Last Survivor Annuity (100%)', 'JOINT_LIFE',
      'MONTHLY,QUARTERLY,SEMI_ANNUAL,ANNUAL', 40, 80, 50000, 50000000,
      0, 10, 5, 6.100, 0, 100, 100, 5.500, 0, 'Y', 'ADMIN'
    );
  END IF;
END;
/

-- 7. PL/SQL Package: PKG_ANNUITY_ENGINE
CREATE OR REPLACE PACKAGE PKG_ANNUITY_ENGINE AS
  PROCEDURE SP_CALC_ANNUITY_QUOTE(
    p_prod_code          IN  VARCHAR2,
    p_purchase_price     IN  NUMBER,
    p_age                IN  NUMBER,
    p_deferment_years    IN  NUMBER,
    p_payout_freq        IN  VARCHAR2,
    p_effective_rate_pct OUT NUMBER,
    p_annual_annuity     OUT NUMBER,
    p_installment_payout OUT NUMBER,
    p_death_benefit      OUT NUMBER,
    p_vesting_date       OUT DATE
  );

  PROCEDURE SP_GENERATE_PAYOUT_SCHEDULE(
    p_contract_id        IN  NUMBER,
    p_app_user           IN  VARCHAR2
  );

  PROCEDURE SP_RUN_ANNUITY_VALUATION(
    p_val_date           IN  DATE,
    p_discount_rate_pct  IN  NUMBER,
    p_mortality_basis    IN  VARCHAR2,
    p_inflation_rate_pct IN  NUMBER,
    p_app_user           IN  VARCHAR2,
    p_val_run_id         OUT NUMBER
  );
END PKG_ANNUITY_ENGINE;
/

CREATE OR REPLACE PACKAGE BODY PKG_ANNUITY_ENGINE AS

  PROCEDURE SP_CALC_ANNUITY_QUOTE(
    p_prod_code          IN  VARCHAR2,
    p_purchase_price     IN  NUMBER,
    p_age                IN  NUMBER,
    p_deferment_years    IN  NUMBER,
    p_payout_freq        IN  VARCHAR2,
    p_effective_rate_pct OUT NUMBER,
    p_annual_annuity     OUT NUMBER,
    p_installment_payout OUT NUMBER,
    p_death_benefit      OUT NUMBER,
    p_vesting_date       OUT DATE
  ) IS
    v_prod          MTBL_ANNUITY_PRODUCT%ROWTYPE;
    v_age_adj       NUMBER := 0;
    v_defer_factor  NUMBER := 1;
    v_modal_div     NUMBER := 12;
    v_modal_factor  NUMBER := 0.98;
    v_def_yrs       NUMBER := GREATEST(0, NVL(p_deferment_years, 0));
  BEGIN
    SELECT * INTO v_prod
    FROM MTBL_ANNUITY_PRODUCT
    WHERE PROD_CODE = p_prod_code AND IS_ACTIVE = 'Y';

    -- Age adjustment: +0.08% per year above age 55, -0.05% per year below age 55
    IF p_age >= 55 THEN
      v_age_adj := LEAST(2.5, (p_age - 55) * 0.08);
    ELSE
      v_age_adj := GREATEST(-1.2, (p_age - 55) * 0.05);
    END IF;

    -- Deferment accumulation boost (compounded at discount rate during deferment)
    IF v_def_yrs > 0 THEN
      v_defer_factor := POWER(1 + (NVL(v_prod.DISCOUNT_RATE_PCT, 5.5) / 100), v_def_yrs);
    END IF;

    p_effective_rate_pct := ROUND((v_prod.BASE_ANNUITY_RATE_PCT + v_age_adj) * v_defer_factor, 3);
    p_annual_annuity := ROUND(p_purchase_price * (p_effective_rate_pct / 100), 2);

    IF UPPER(p_payout_freq) = 'ANNUAL' THEN
      v_modal_div := 1;
      v_modal_factor := 1.00;
    ELSIF UPPER(p_payout_freq) = 'SEMI_ANNUAL' THEN
      v_modal_div := 2;
      v_modal_factor := 0.99;
    ELSIF UPPER(p_payout_freq) = 'QUARTERLY' THEN
      v_modal_div := 4;
      v_modal_factor := 0.985;
    ELSE
      v_modal_div := 12;
      v_modal_factor := 0.98;
    END IF;

    p_installment_payout := ROUND((p_annual_annuity * v_modal_factor) / v_modal_div, 2);
    p_death_benefit := ROUND(p_purchase_price * (NVL(v_prod.DEATH_BENEFIT_PCT, 0) / 100), 2);
    p_vesting_date := ADD_MONTHS(TRUNC(SYSDATE), v_def_yrs * 12);
  END SP_CALC_ANNUITY_QUOTE;

  PROCEDURE SP_GENERATE_PAYOUT_SCHEDULE(
    p_contract_id IN NUMBER,
    p_app_user    IN VARCHAR2
  ) IS
    v_cont       T_ANNUITY_CONTRACT%ROWTYPE;
    v_step_mths  NUMBER := 1;
    v_count      NUMBER := 12;
    v_due_date   DATE;
    v_pay_id     NUMBER;
    v_pay_no     VARCHAR2(40);
  BEGIN
    SELECT * INTO v_cont
    FROM T_ANNUITY_CONTRACT
    WHERE CONTRACT_ID = p_contract_id;

    IF UPPER(v_cont.PAYOUT_FREQ) = 'ANNUAL' THEN
      v_step_mths := 12;
      v_count := 5;
    ELSIF UPPER(v_cont.PAYOUT_FREQ) = 'SEMI_ANNUAL' THEN
      v_step_mths := 6;
      v_count := 6;
    ELSIF UPPER(v_cont.PAYOUT_FREQ) = 'QUARTERLY' THEN
      v_step_mths := 3;
      v_count := 8;
    ELSE
      v_step_mths := 1;
      v_count := 12;
    END IF;

    FOR i IN 1 .. v_count LOOP
      v_due_date := ADD_MONTHS(v_cont.VESTING_DATE, i * v_step_mths);
      SELECT SEQ_ANN_PAY_ID.NEXTVAL INTO v_pay_id FROM DUAL;
      v_pay_no := 'ANP-' || TO_CHAR(SYSDATE, 'YYYYMM') || '-' || LPAD(v_pay_id, 5, '0');

      INSERT INTO T_ANNUITY_PAYOUT (
        PAYOUT_ID, PAYOUT_NO, CONTRACT_ID, CONTRACT_NO, INSTALLMENT_NO,
        DUE_DATE, GROSS_PAYOUT_AMT, TAX_DEDUCTED_AMT, NET_PAYOUT_AMT,
        PAY_MODE, PAYOUT_STATUS, CREATED_BY, CREATED_ON
      ) VALUES (
        v_pay_id, v_pay_no, v_cont.CONTRACT_ID, v_cont.CONTRACT_NO, i,
        v_due_date, v_cont.INSTALLMENT_PAYOUT_AMT, 0, v_cont.INSTALLMENT_PAYOUT_AMT,
        'BANK_TRANSFER', 'DUE', NVL(p_app_user, 'ADMIN'), SYSDATE
      );
    END LOOP;

    UPDATE T_ANNUITY_CONTRACT
    SET NEXT_PAYOUT_DATE = ADD_MONTHS(v_cont.VESTING_DATE, v_step_mths)
    WHERE CONTRACT_ID = p_contract_id;
  END SP_GENERATE_PAYOUT_SCHEDULE;

  PROCEDURE SP_RUN_ANNUITY_VALUATION(
    p_val_date           IN  DATE,
    p_discount_rate_pct  IN  NUMBER,
    p_mortality_basis    IN  VARCHAR2,
    p_inflation_rate_pct IN  NUMBER,
    p_app_user           IN  VARCHAR2,
    p_val_run_id         OUT NUMBER
  ) IS
    v_run_no          VARCHAR2(40);
    v_disc            NUMBER := GREATEST(0.005, NVL(p_discount_rate_pct, 5.5) / 100);
    v_infl            NUMBER := GREATEST(0, NVL(p_inflation_rate_pct, 0) / 100);
    v_real_r          NUMBER;
    v_rem_yrs         NUMBER;
    v_defer_rem       NUMBER;
    v_ann_factor      NUMBER;
    v_pv_payouts      NUMBER;
    v_pv_death        NUMBER;
    v_math_res        NUMBER;
    v_stat_res        NUMBER;

    v_tot_contracts   NUMBER := 0;
    v_tot_corpus      NUMBER := 0;
    v_tot_ann_liab    NUMBER := 0;
    v_tot_math_res    NUMBER := 0;
    v_tot_stat_res    NUMBER := 0;
  BEGIN
    SELECT SEQ_ANN_VAL_ID.NEXTVAL INTO p_val_run_id FROM DUAL;
    v_run_no := 'AVAL-' || TO_CHAR(NVL(p_val_date, SYSDATE), 'YYYYMM') || '-' || LPAD(p_val_run_id, 5, '0');

    INSERT INTO T_ANNUITY_VALUATION_RUN (
      VAL_RUN_ID, VAL_RUN_NO, VALUATION_DATE, DISCOUNT_RATE_PCT,
      MORTALITY_BASIS, INFLATION_RATE_PCT, RUN_BY, RUN_ON
    ) VALUES (
      p_val_run_id, v_run_no, NVL(p_val_date, TRUNC(SYSDATE)), NVL(p_discount_rate_pct, 5.5),
      NVL(p_mortality_basis, 'IALM_2012_14_ANNUITANT'), NVL(p_inflation_rate_pct, 0),
      NVL(p_app_user, 'ADMIN'), SYSDATE
    );

    FOR c IN (
      SELECT *
      FROM T_ANNUITY_CONTRACT
      WHERE IS_ACTIVE = 'Y'
        AND CONTRACT_STATUS IN ('IN_PAYOUT', 'DEFERRED')
      ORDER BY CONTRACT_ID ASC
    ) LOOP
      v_tot_contracts := v_tot_contracts + 1;
      v_tot_corpus := v_tot_corpus + NVL(c.PURCHASE_PRICE, 0);
      v_tot_ann_liab := v_tot_ann_liab + NVL(c.ANNUAL_ANNUITY_AMT, 0);

      -- Remaining life expectancy (annuitant mortality assumption: target age 86, min 3 yrs; joint adds +4 yrs)
      v_rem_yrs := GREATEST(3, 86 - NVL(c.ANNUITANT_AGE, 60));
      IF c.ANNUITY_TYPE = 'JOINT_LIFE' THEN
        v_rem_yrs := v_rem_yrs + 4;
      END IF;
      v_rem_yrs := GREATEST(v_rem_yrs, NVL(c.GUARANTEE_PERIOD_YRS, 0));

      -- Real discount rate net of escalation/inflation
      v_real_r := GREATEST(0.01, v_disc - LEAST(v_disc - 0.01, (NVL(c.ESCALATION_RATE_PCT, 0) / 100) + v_infl));
      v_ann_factor := (1 - POWER(1 + v_real_r, -v_rem_yrs)) / v_real_r;

      -- Discount back for remaining deferment period if contract is still deferred
      v_defer_rem := GREATEST(0, MONTHS_BETWEEN(c.VESTING_DATE, NVL(p_val_date, TRUNC(SYSDATE))) / 12);
      v_pv_payouts := ROUND((c.ANNUAL_ANNUITY_AMT * v_ann_factor) / POWER(1 + v_disc, v_defer_rem), 2);

      -- PV of Return-of-Corpus Death Benefit payable at end of expected lifetime
      v_pv_death := ROUND(NVL(c.DEATH_BENEFIT_AMT, 0) / POWER(1 + v_disc, v_rem_yrs + v_defer_rem), 2);

      v_math_res := ROUND(v_pv_payouts + v_pv_death, 2);
      v_stat_res := ROUND(v_math_res * 1.05, 2); -- 5% MAD (Margin for Adverse Deviation)

      v_tot_math_res := v_tot_math_res + v_math_res;
      v_tot_stat_res := v_tot_stat_res + v_stat_res;

      INSERT INTO T_ANNUITY_VALUATION_DETAIL (
        VAL_DTL_ID, VAL_RUN_ID, CONTRACT_ID, CONTRACT_NO, ANNUITANT_NAME,
        PROD_CODE, ANNUITY_TYPE, CURRENT_AGE, REMAINING_LIFE_EXP_YRS,
        ANNUAL_ANNUITY_AMT, PV_FUTURE_PAYOUTS, PV_DEATH_BENEFIT,
        MATHEMATICAL_RESERVE, STATUTORY_RESERVE
      ) VALUES (
        SEQ_ANN_VAL_DTL_ID.NEXTVAL, p_val_run_id, c.CONTRACT_ID, c.CONTRACT_NO, c.ANNUITANT_NAME,
        c.PROD_CODE, c.ANNUITY_TYPE, c.ANNUITANT_AGE, ROUND(v_rem_yrs, 2),
        c.ANNUAL_ANNUITY_AMT, v_pv_payouts, v_pv_death, v_math_res, v_stat_res
      );
    END LOOP;

    UPDATE T_ANNUITY_VALUATION_RUN
    SET TOTAL_CONTRACTS        = v_tot_contracts,
        TOTAL_PURCHASE_CORPUS  = ROUND(v_tot_corpus, 2),
        TOTAL_ANNUAL_LIABILITY = ROUND(v_tot_ann_liab, 2),
        MATHEMATICAL_RESERVE   = ROUND(v_tot_math_res, 2),
        STATUTORY_RESERVE      = ROUND(v_tot_stat_res, 2),
        SOLVENCY_MARGIN        = ROUND(v_tot_stat_res * 0.04, 2)
    WHERE VAL_RUN_ID = p_val_run_id;
  END SP_RUN_ANNUITY_VALUATION;

END PKG_ANNUITY_ENGINE;
/

-- 8. Register Separate ANNUITY Parent Menu & 3 Submenus in MTBL_MENU
MERGE INTO MTBL_MENU m
USING (
  SELECT 'ANNUITY' AS MENU_ID, 'Annuity' AS MENU_NAME, NULL AS MENU_PARENT_ID,
         7 AS MENU_SEQ_NO, '/annuity' AS MENU_PATH, 'Landmark' AS MENU_ICON, 'Y' AS IS_ACTIVE
  FROM DUAL
) s
ON (m.MENU_ID = s.MENU_ID)
WHEN MATCHED THEN
  UPDATE SET m.MENU_NAME = s.MENU_NAME, m.MENU_PATH = s.MENU_PATH, m.MENU_ICON = s.MENU_ICON, m.IS_ACTIVE = s.IS_ACTIVE
WHEN NOT MATCHED THEN
  INSERT (MENU_ID, MENU_NAME, MENU_PARENT_ID, MENU_SEQ_NO, MENU_PATH, MENU_ICON, IS_ACTIVE)
  VALUES (s.MENU_ID, s.MENU_NAME, s.MENU_PARENT_ID, s.MENU_SEQ_NO, s.MENU_PATH, s.MENU_ICON, s.IS_ACTIVE);

MERGE INTO MTBL_MENU m
USING (
  SELECT 'ANNUITY_PRODUCTS' AS MENU_ID, 'Annuity Product Config' AS MENU_NAME, 'ANNUITY' AS MENU_PARENT_ID,
         1 AS MENU_SEQ_NO, '/annuity/products' AS MENU_PATH, 'Settings2' AS MENU_ICON, 'Y' AS IS_ACTIVE
  FROM DUAL
) s
ON (m.MENU_ID = s.MENU_ID)
WHEN MATCHED THEN
  UPDATE SET m.MENU_NAME = s.MENU_NAME, m.MENU_PARENT_ID = s.MENU_PARENT_ID, m.MENU_SEQ_NO = s.MENU_SEQ_NO,
             m.MENU_PATH = s.MENU_PATH, m.MENU_ICON = s.MENU_ICON, m.IS_ACTIVE = s.IS_ACTIVE
WHEN NOT MATCHED THEN
  INSERT (MENU_ID, MENU_NAME, MENU_PARENT_ID, MENU_SEQ_NO, MENU_PATH, MENU_ICON, IS_ACTIVE)
  VALUES (s.MENU_ID, s.MENU_NAME, s.MENU_PARENT_ID, s.MENU_SEQ_NO, s.MENU_PATH, s.MENU_ICON, s.IS_ACTIVE);

MERGE INTO MTBL_MENU m
USING (
  SELECT 'ANNUITY_TRANSACTIONS' AS MENU_ID, 'Annuity Transactions' AS MENU_NAME, 'ANNUITY' AS MENU_PARENT_ID,
         2 AS MENU_SEQ_NO, '/annuity/transactions' AS MENU_PATH, 'Coins' AS MENU_ICON, 'Y' AS IS_ACTIVE
  FROM DUAL
) s
ON (m.MENU_ID = s.MENU_ID)
WHEN MATCHED THEN
  UPDATE SET m.MENU_NAME = s.MENU_NAME, m.MENU_PARENT_ID = s.MENU_PARENT_ID, m.MENU_SEQ_NO = s.MENU_SEQ_NO,
             m.MENU_PATH = s.MENU_PATH, m.MENU_ICON = s.MENU_ICON, m.IS_ACTIVE = s.IS_ACTIVE
WHEN NOT MATCHED THEN
  INSERT (MENU_ID, MENU_NAME, MENU_PARENT_ID, MENU_SEQ_NO, MENU_PATH, MENU_ICON, IS_ACTIVE)
  VALUES (s.MENU_ID, s.MENU_NAME, s.MENU_PARENT_ID, s.MENU_SEQ_NO, s.MENU_PATH, s.MENU_ICON, s.IS_ACTIVE);

MERGE INTO MTBL_MENU m
USING (
  SELECT 'ANNUITY_VALUATION' AS MENU_ID, 'Annuity Valuation Reports' AS MENU_NAME, 'ANNUITY' AS MENU_PARENT_ID,
         3 AS MENU_SEQ_NO, '/annuity/valuation' AS MENU_PATH, 'BarChart3' AS MENU_ICON, 'Y' AS IS_ACTIVE
  FROM DUAL
) s
ON (m.MENU_ID = s.MENU_ID)
WHEN MATCHED THEN
  UPDATE SET m.MENU_NAME = s.MENU_NAME, m.MENU_PARENT_ID = s.MENU_PARENT_ID, m.MENU_SEQ_NO = s.MENU_SEQ_NO,
             m.MENU_PATH = s.MENU_PATH, m.MENU_ICON = s.MENU_ICON, m.IS_ACTIVE = s.IS_ACTIVE
WHEN NOT MATCHED THEN
  INSERT (MENU_ID, MENU_NAME, MENU_PARENT_ID, MENU_SEQ_NO, MENU_PATH, MENU_ICON, IS_ACTIVE)
  VALUES (s.MENU_ID, s.MENU_NAME, s.MENU_PARENT_ID, s.MENU_SEQ_NO, s.MENU_PATH, s.MENU_ICON, s.IS_ACTIVE);

COMMIT;

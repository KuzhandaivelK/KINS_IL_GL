SET DEFINE OFF;
-- ============================================================================
-- KINS CORE LIFE SYSTEM
-- MODULE: ANNUITY LIFECYCLE SCREENS & 10-STEP PAYOUT ENGINE
-- Tables:
--   1. T_ANNUITY_CUSTOMER         (Customer Registration)
--   2. T_ANNUITY_PROPOSAL         (Annuity Proposal, Options, Quotation, Payment Collection, Issuance)
--   3. T_ANNUITY_BENEFICIARY      (Beneficiary Details)
--   4. T_ANNUITY_SURVIVAL_VERIF   (Survival Verification)
--   5. T_ANNUITY_DEATH_CLAIM      (Death Processing)
--   6. T_ANNUITY_PAYOUT_AUDIT     (Payment History, Payment Advice & 10-Step Engine Audit)
-- Stored Procedure: PKG_ANNUITY_ENGINE.SP_EXECUTE_PAYOUT_ENGINE
-- ============================================================================

-- 1. Sequences
DECLARE
  v_cnt NUMBER;
BEGIN
  FOR s IN (
    SELECT 'SEQ_ANN_CUST_ID' AS nm, 1001 AS st FROM DUAL UNION ALL
    SELECT 'SEQ_ANN_PROP_ID', 10001 FROM DUAL UNION ALL
    SELECT 'SEQ_ANN_BENEF_ID', 10001 FROM DUAL UNION ALL
    SELECT 'SEQ_ANN_SURV_ID', 10001 FROM DUAL UNION ALL
    SELECT 'SEQ_ANN_DEATH_ID', 10001 FROM DUAL UNION ALL
    SELECT 'SEQ_ANN_AUDIT_ID', 10001 FROM DUAL
  ) LOOP
    SELECT COUNT(*) INTO v_cnt FROM user_sequences WHERE sequence_name = s.nm;
    IF v_cnt = 0 THEN
      EXECUTE IMMEDIATE 'CREATE SEQUENCE ' || s.nm || ' START WITH ' || s.st || ' INCREMENT BY 1 NOCACHE NOCYCLE';
    END IF;
  END LOOP;
END;
/

-- 2. T_ANNUITY_CUSTOMER (Customer Registration)
DECLARE
  v_cnt NUMBER;
BEGIN
  SELECT COUNT(*) INTO v_cnt FROM user_tables WHERE table_name = 'T_ANNUITY_CUSTOMER';
  IF v_cnt = 0 THEN
    EXECUTE IMMEDIATE '
      CREATE TABLE T_ANNUITY_CUSTOMER (
        CUST_ID           NUMBER(10,0)    NOT NULL,
        CUSTOMER_CODE     VARCHAR2(30)    NOT NULL,
        FULL_NAME         VARCHAR2(150)   NOT NULL,
        DOB               DATE            NOT NULL,
        AGE               NUMBER(3,0)     NOT NULL,
        GENDER            CHAR(1)         DEFAULT ''M'' NOT NULL,
        NATIONAL_ID       VARCHAR2(60),
        MOBILE            VARCHAR2(40),
        EMAIL             VARCHAR2(120),
        ADDRESS           VARCHAR2(400)   NOT NULL,
        CITY              VARCHAR2(80),
        BANK_NAME         VARCHAR2(120),
        IBAN              VARCHAR2(60),
        KYC_STATUS        VARCHAR2(20)    DEFAULT ''VERIFIED'' NOT NULL,
        IS_ACTIVE         CHAR(1)         DEFAULT ''Y'' NOT NULL,
        CREATED_BY        VARCHAR2(50)    DEFAULT ''ADMIN'' NOT NULL,
        CREATED_ON        DATE            DEFAULT SYSDATE NOT NULL,
        CONSTRAINT PK_T_ANN_CUST PRIMARY KEY (CUST_ID),
        CONSTRAINT UQ_T_ANN_CUST_CODE UNIQUE (CUSTOMER_CODE),
        CONSTRAINT CHK_ANN_CUST_ACT CHECK (IS_ACTIVE IN (''Y'', ''N''))
      )
    ';
  END IF;
END;
/

-- 3. T_ANNUITY_PROPOSAL (Annuity Proposal + Options + Quotation + Payment Collection + Policy Issuance)
DECLARE
  v_cnt NUMBER;
BEGIN
  SELECT COUNT(*) INTO v_cnt FROM user_tables WHERE table_name = 'T_ANNUITY_PROPOSAL';
  IF v_cnt = 0 THEN
    EXECUTE IMMEDIATE '
      CREATE TABLE T_ANNUITY_PROPOSAL (
        ANN_PROP_ID           NUMBER(10,0)    NOT NULL,
        ANN_PROP_NO           VARCHAR2(40)    NOT NULL,
        CUST_ID               NUMBER(10,0)    NOT NULL,
        CUSTOMER_CODE         VARCHAR2(30)    NOT NULL,
        CUSTOMER_NAME         VARCHAR2(150)   NOT NULL,
        PROD_CODE             VARCHAR2(30)    NOT NULL,
        PROD_NAME             VARCHAR2(150)   NOT NULL,
        ANNUITY_TYPE          VARCHAR2(30)    NOT NULL,
        ANNUITY_OPTION        VARCHAR2(30)    DEFAULT ''LIFE_ONLY'' NOT NULL,
        PURCHASE_PRICE        NUMBER(17,2)    NOT NULL,
        DEFERMENT_YEARS       NUMBER(3,0)     DEFAULT 0 NOT NULL,
        PAYOUT_FREQ           VARCHAR2(20)    DEFAULT ''MONTHLY'' NOT NULL,
        JOINT_ANNUITANT_NAME  VARCHAR2(150),
        JOINT_ANNUITANT_DOB   DATE,
        JOINT_ANNUITANT_AGE   NUMBER(3,0),
        GUARANTEE_PERIOD_YRS  NUMBER(3,0)     DEFAULT 0 NOT NULL,
        ROP_PCT               NUMBER(6,2)     DEFAULT 0 NOT NULL,
        QUOTATION_NO          VARCHAR2(40),
        ANNUITY_RATE_PCT      NUMBER(6,3)     DEFAULT 0 NOT NULL,
        ANNUAL_INCOME_AMT     NUMBER(17,2)    DEFAULT 0 NOT NULL,
        MONTHLY_INCOME_AMT    NUMBER(17,2)    DEFAULT 0 NOT NULL,
        INSTALLMENT_AMT       NUMBER(17,2)    DEFAULT 0 NOT NULL,
        DEATH_BENEFIT_AMT     NUMBER(17,2)    DEFAULT 0 NOT NULL,
        VESTING_DATE          DATE,
        PAYMENT_STATUS        VARCHAR2(20)    DEFAULT ''PENDING'' NOT NULL,
        PAYMENT_METHOD        VARCHAR2(30),
        TRANSACTION_REF       VARCHAR2(80),
        PAYMENT_DATE          DATE,
        RECEIPT_NO            VARCHAR2(40),
        GL_RECEIPT_VOUCHER_NO VARCHAR2(40),
        PROPOSAL_STATUS       VARCHAR2(30)    DEFAULT ''QUOTED'' NOT NULL,
        ISSUED_CONTRACT_NO    VARCHAR2(40),
        COMMENCEMENT_DATE     DATE,
        ISSUED_BY             VARCHAR2(50),
        ISSUED_ON             DATE,
        IS_ACTIVE             CHAR(1)         DEFAULT ''Y'' NOT NULL,
        CREATED_BY            VARCHAR2(50)    DEFAULT ''ADMIN'' NOT NULL,
        CREATED_ON            DATE            DEFAULT SYSDATE NOT NULL,
        CONSTRAINT PK_T_ANN_PROP PRIMARY KEY (ANN_PROP_ID),
        CONSTRAINT UQ_T_ANN_PROP_NO UNIQUE (ANN_PROP_NO),
        CONSTRAINT FK_ANN_PROP_CUST FOREIGN KEY (CUST_ID) REFERENCES T_ANNUITY_CUSTOMER (CUST_ID),
        CONSTRAINT FK_ANN_PROP_PROD FOREIGN KEY (PROD_CODE) REFERENCES MTBL_ANNUITY_PRODUCT (PROD_CODE),
        CONSTRAINT CHK_ANN_PROP_OPT CHECK (ANNUITY_OPTION IN (''LIFE_ONLY'', ''JOINT_LIFE'', ''RETURN_OF_PURCHASE_PRICE'', ''PERIOD_CERTAIN'')),
        CONSTRAINT CHK_ANN_PROP_ST CHECK (PROPOSAL_STATUS IN (''DRAFT'', ''QUOTED'', ''PAYMENT_COLLECTED'', ''ISSUED''))
      )
    ';
  END IF;
END;
/

-- Add ANNUITY_OPTION column to T_ANNUITY_CONTRACT safely if not present
DECLARE
  v_cnt NUMBER;
BEGIN
  SELECT COUNT(*) INTO v_cnt FROM user_tab_columns WHERE table_name = 'T_ANNUITY_CONTRACT' AND column_name = 'ANNUITY_OPTION';
  IF v_cnt = 0 THEN
    EXECUTE IMMEDIATE 'ALTER TABLE T_ANNUITY_CONTRACT ADD (ANNUITY_OPTION VARCHAR2(30) DEFAULT ''LIFE_ONLY'')';
  END IF;
  SELECT COUNT(*) INTO v_cnt FROM user_tab_columns WHERE table_name = 'T_ANNUITY_CONTRACT' AND column_name = 'COMMENCEMENT_DATE';
  IF v_cnt = 0 THEN
    EXECUTE IMMEDIATE 'ALTER TABLE T_ANNUITY_CONTRACT ADD (COMMENCEMENT_DATE DATE)';
  END IF;
END;
/

-- 4. T_ANNUITY_BENEFICIARY (Beneficiary Details)
DECLARE
  v_cnt NUMBER;
BEGIN
  SELECT COUNT(*) INTO v_cnt FROM user_tables WHERE table_name = 'T_ANNUITY_BENEFICIARY';
  IF v_cnt = 0 THEN
    EXECUTE IMMEDIATE '
      CREATE TABLE T_ANNUITY_BENEFICIARY (
        BENEF_ID          NUMBER(10,0)    NOT NULL,
        ANN_PROP_NO       VARCHAR2(40),
        CONTRACT_NO       VARCHAR2(40),
        NOMINEE_NAME      VARCHAR2(150)   NOT NULL,
        RELATIONSHIP      VARCHAR2(60)    NOT NULL,
        SHARE_PCT         NUMBER(6,2)     DEFAULT 100 NOT NULL,
        CONTACT_NO        VARCHAR2(40),
        ID_NO             VARCHAR2(60),
        IS_ACTIVE         CHAR(1)         DEFAULT ''Y'' NOT NULL,
        CREATED_BY        VARCHAR2(50)    DEFAULT ''ADMIN'' NOT NULL,
        CREATED_ON        DATE            DEFAULT SYSDATE NOT NULL,
        CONSTRAINT PK_T_ANN_BENEF PRIMARY KEY (BENEF_ID),
        CONSTRAINT CHK_ANN_BENEF_SHARE CHECK (SHARE_PCT > 0 AND SHARE_PCT <= 100)
      )
    ';
    EXECUTE IMMEDIATE 'CREATE INDEX IDX_ANN_BENEF_CONT ON T_ANNUITY_BENEFICIARY (CONTRACT_NO)';
  END IF;
END;
/

-- 5. T_ANNUITY_SURVIVAL_VERIF (Survival Verification)
DECLARE
  v_cnt NUMBER;
BEGIN
  SELECT COUNT(*) INTO v_cnt FROM user_tables WHERE table_name = 'T_ANNUITY_SURVIVAL_VERIF';
  IF v_cnt = 0 THEN
    EXECUTE IMMEDIATE '
      CREATE TABLE T_ANNUITY_SURVIVAL_VERIF (
        SURV_ID              NUMBER(10,0)    NOT NULL,
        SURV_REF_NO          VARCHAR2(40)    NOT NULL,
        CONTRACT_ID          NUMBER(10,0)    NOT NULL,
        CONTRACT_NO          VARCHAR2(40)    NOT NULL,
        ANNUITANT_NAME       VARCHAR2(150)   NOT NULL,
        VERIFICATION_DATE    DATE            NOT NULL,
        VERIFICATION_METHOD  VARCHAR2(40)    DEFAULT ''LIFE_CERTIFICATE'' NOT NULL,
        CERTIFICATE_REF      VARCHAR2(80),
        VERIFICATION_STATUS  VARCHAR2(20)    DEFAULT ''VERIFIED'' NOT NULL,
        VALID_UNTIL_DATE     DATE            NOT NULL,
        VERIFIED_BY          VARCHAR2(50)    DEFAULT ''ADMIN'' NOT NULL,
        REMARKS              VARCHAR2(400),
        CREATED_ON           DATE            DEFAULT SYSDATE NOT NULL,
        CONSTRAINT PK_T_ANN_SURV PRIMARY KEY (SURV_ID),
        CONSTRAINT UQ_T_ANN_SURV_NO UNIQUE (SURV_REF_NO),
        CONSTRAINT FK_ANN_SURV_CONT FOREIGN KEY (CONTRACT_ID) REFERENCES T_ANNUITY_CONTRACT (CONTRACT_ID),
        CONSTRAINT CHK_ANN_SURV_ST CHECK (VERIFICATION_STATUS IN (''VERIFIED'', ''PENDING'', ''EXPIRED'', ''FAILED''))
      )
    ';
    EXECUTE IMMEDIATE 'CREATE INDEX IDX_ANN_SURV_CONT ON T_ANNUITY_SURVIVAL_VERIF (CONTRACT_NO)';
  END IF;
END;
/

-- 6. T_ANNUITY_DEATH_CLAIM (Death Processing)
DECLARE
  v_cnt NUMBER;
BEGIN
  SELECT COUNT(*) INTO v_cnt FROM user_tables WHERE table_name = 'T_ANNUITY_DEATH_CLAIM';
  IF v_cnt = 0 THEN
    EXECUTE IMMEDIATE '
      CREATE TABLE T_ANNUITY_DEATH_CLAIM (
        DEATH_CLAIM_ID          NUMBER(10,0)    NOT NULL,
        DEATH_CLAIM_NO          VARCHAR2(40)    NOT NULL,
        CONTRACT_ID             NUMBER(10,0)    NOT NULL,
        CONTRACT_NO             VARCHAR2(40)    NOT NULL,
        ANNUITANT_NAME          VARCHAR2(150)   NOT NULL,
        ANNUITY_OPTION          VARCHAR2(30)    NOT NULL,
        DATE_OF_DEATH           DATE            NOT NULL,
        INTIMATION_DATE         DATE            DEFAULT SYSDATE NOT NULL,
        CAUSE_OF_DEATH          VARCHAR2(200),
        APPLICABLE_BENEFIT_TYPE VARCHAR2(50)    NOT NULL,
        APPLICABLE_BENEFIT_AMT  NUMBER(17,2)    DEFAULT 0 NOT NULL,
        PAYEE_NAME              VARCHAR2(150),
        CLAIM_STATUS            VARCHAR2(20)    DEFAULT ''SETTLED'' NOT NULL,
        GL_VOUCHER_NO           VARCHAR2(40),
        SETTLED_ON              DATE,
        REMARKS                 VARCHAR2(500),
        CREATED_BY              VARCHAR2(50)    DEFAULT ''ADMIN'' NOT NULL,
        CREATED_ON              DATE            DEFAULT SYSDATE NOT NULL,
        CONSTRAINT PK_T_ANN_DEATH PRIMARY KEY (DEATH_CLAIM_ID),
        CONSTRAINT UQ_T_ANN_DEATH_NO UNIQUE (DEATH_CLAIM_NO),
        CONSTRAINT FK_ANN_DEATH_CONT FOREIGN KEY (CONTRACT_ID) REFERENCES T_ANNUITY_CONTRACT (CONTRACT_ID)
      )
    ';
  END IF;
END;
/

-- 7. T_ANNUITY_PAYOUT_AUDIT (10-Step Payout Engine Audit & Payment Advice)
DECLARE
  v_cnt NUMBER;
BEGIN
  SELECT COUNT(*) INTO v_cnt FROM user_tables WHERE table_name = 'T_ANNUITY_PAYOUT_AUDIT';
  IF v_cnt = 0 THEN
    EXECUTE IMMEDIATE '
      CREATE TABLE T_ANNUITY_PAYOUT_AUDIT (
        AUDIT_ID              NUMBER(10,0)    NOT NULL,
        ADVICE_NO             VARCHAR2(40)    NOT NULL,
        PAYOUT_ID             NUMBER(10,0)    NOT NULL,
        PAYOUT_NO             VARCHAR2(40)    NOT NULL,
        CONTRACT_NO           VARCHAR2(40)    NOT NULL,
        ANNUITANT_NAME        VARCHAR2(150)   NOT NULL,
        ANNUITY_OPTION        VARCHAR2(30)    NOT NULL,
        APPROVED_AMOUNT       NUMBER(17,2)    NOT NULL,
        PAYOUT_FREQ           VARCHAR2(20)    NOT NULL,
        NEXT_DUE_DATE         DATE,
        ELIGIBILITY_STATUS    VARCHAR2(40)    NOT NULL,
        SURVIVAL_VERIF_STATUS VARCHAR2(40)    NOT NULL,
        GATEWAY_CHANNEL       VARCHAR2(40)    NOT NULL,
        BANK_REFERENCE        VARCHAR2(80)    NOT NULL,
        PAYMENT_STATUS        VARCHAR2(20)    NOT NULL,
        GL_VOUCHER_NO         VARCHAR2(40)    NOT NULL,
        AUDIT_SUMMARY         VARCHAR2(1000),
        GENERATED_BY          VARCHAR2(50)    DEFAULT ''ADMIN'' NOT NULL,
        GENERATED_ON          DATE            DEFAULT SYSDATE NOT NULL,
        CONSTRAINT PK_T_ANN_PAY_AUDIT PRIMARY KEY (AUDIT_ID),
        CONSTRAINT UQ_T_ANN_ADVICE_NO UNIQUE (ADVICE_NO)
      )
    ';
    EXECUTE IMMEDIATE 'CREATE INDEX IDX_ANN_AUDIT_CONT ON T_ANNUITY_PAYOUT_AUDIT (CONTRACT_NO)';
  END IF;
END;
/

-- 8. Extend PKG_ANNUITY_ENGINE with SP_EXECUTE_PAYOUT_ENGINE (All 10 Business Rules)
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

  PROCEDURE SP_EXECUTE_PAYOUT_ENGINE(
    p_payout_id          IN  NUMBER,
    p_gateway_channel    IN  VARCHAR2,
    p_bank_reference     IN  VARCHAR2,
    p_tax_deducted       IN  NUMBER,
    p_app_user           IN  VARCHAR2,
    p_advice_no          OUT VARCHAR2,
    p_gl_voucher_no      OUT VARCHAR2,
    p_next_due_date      OUT DATE,
    p_net_paid_amt       OUT NUMBER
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

    IF p_age >= 55 THEN
      v_age_adj := LEAST(2.5, (p_age - 55) * 0.08);
    ELSE
      v_age_adj := GREATEST(-1.2, (p_age - 55) * 0.05);
    END IF;

    IF v_def_yrs > 0 THEN
      v_defer_factor := POWER(1 + (NVL(v_prod.DISCOUNT_RATE_PCT, 5.5) / 100), v_def_yrs);
    END IF;

    p_effective_rate_pct := ROUND((v_prod.BASE_ANNUITY_RATE_PCT + v_age_adj) * v_defer_factor, 3);
    p_annual_annuity := ROUND(p_purchase_price * (p_effective_rate_pct / 100), 2);

    IF UPPER(p_payout_freq) = 'ANNUAL' THEN
      v_modal_div := 1; v_modal_factor := 1.00;
    ELSIF UPPER(p_payout_freq) = 'SEMI_ANNUAL' THEN
      v_modal_div := 2; v_modal_factor := 0.99;
    ELSIF UPPER(p_payout_freq) = 'QUARTERLY' THEN
      v_modal_div := 4; v_modal_factor := 0.985;
    ELSE
      v_modal_div := 12; v_modal_factor := 0.98;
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
    SELECT * INTO v_cont FROM T_ANNUITY_CONTRACT WHERE CONTRACT_ID = p_contract_id;

    IF UPPER(v_cont.PAYOUT_FREQ) = 'ANNUAL' THEN v_step_mths := 12; v_count := 5;
    ELSIF UPPER(v_cont.PAYOUT_FREQ) = 'SEMI_ANNUAL' THEN v_step_mths := 6; v_count := 6;
    ELSIF UPPER(v_cont.PAYOUT_FREQ) = 'QUARTERLY' THEN v_step_mths := 3; v_count := 8;
    ELSE v_step_mths := 1; v_count := 12;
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
      SELECT * FROM T_ANNUITY_CONTRACT
      WHERE IS_ACTIVE = 'Y' AND CONTRACT_STATUS IN ('IN_PAYOUT', 'DEFERRED')
      ORDER BY CONTRACT_ID ASC
    ) LOOP
      v_tot_contracts := v_tot_contracts + 1;
      v_tot_corpus := v_tot_corpus + NVL(c.PURCHASE_PRICE, 0);
      v_tot_ann_liab := v_tot_ann_liab + NVL(c.ANNUAL_ANNUITY_AMT, 0);

      v_rem_yrs := GREATEST(3, 86 - NVL(c.ANNUITANT_AGE, 60));
      IF c.ANNUITY_TYPE = 'JOINT_LIFE' THEN v_rem_yrs := v_rem_yrs + 4; END IF;
      v_rem_yrs := GREATEST(v_rem_yrs, NVL(c.GUARANTEE_PERIOD_YRS, 0));

      v_real_r := GREATEST(0.01, v_disc - LEAST(v_disc - 0.01, (NVL(c.ESCALATION_RATE_PCT, 0) / 100) + v_infl));
      v_ann_factor := (1 - POWER(1 + v_real_r, -v_rem_yrs)) / v_real_r;
      v_defer_rem := GREATEST(0, MONTHS_BETWEEN(c.VESTING_DATE, NVL(p_val_date, TRUNC(SYSDATE))) / 12);

      v_pv_payouts := ROUND((c.ANNUAL_ANNUITY_AMT * v_ann_factor) / POWER(1 + v_disc, v_defer_rem), 2);
      v_pv_death := ROUND(NVL(c.DEATH_BENEFIT_AMT, 0) / POWER(1 + v_disc, v_rem_yrs + v_defer_rem), 2);
      v_math_res := ROUND(v_pv_payouts + v_pv_death, 2);
      v_stat_res := ROUND(v_math_res * 1.05, 2);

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

  -- =========================================================================
  -- 10-STEP ANNUITY PAYOUT ENGINE & BUSINESS RULES
  -- =========================================================================
  PROCEDURE SP_EXECUTE_PAYOUT_ENGINE(
    p_payout_id          IN  NUMBER,
    p_gateway_channel    IN  VARCHAR2,
    p_bank_reference     IN  VARCHAR2,
    p_tax_deducted       IN  NUMBER,
    p_app_user           IN  VARCHAR2,
    p_advice_no          OUT VARCHAR2,
    p_gl_voucher_no      OUT VARCHAR2,
    p_next_due_date      OUT DATE,
    p_net_paid_amt       OUT NUMBER
  ) IS
    v_pay         T_ANNUITY_PAYOUT%ROWTYPE;
    v_cont        T_ANNUITY_CONTRACT%ROWTYPE;
    v_option      VARCHAR2(30);
    v_step_mths   NUMBER := 1;
    v_surv_cnt    NUMBER := 0;
    v_vouch_seq   NUMBER;
    v_audit_seq   NUMBER;
    v_bank_ref    VARCHAR2(80);
    v_gateway     VARCHAR2(40);
    v_tax         NUMBER;
  BEGIN
    -- Rule 1: Identify the policy and annuity option
    SELECT * INTO v_pay FROM T_ANNUITY_PAYOUT WHERE PAYOUT_ID = p_payout_id;
    SELECT * INTO v_cont FROM T_ANNUITY_CONTRACT WHERE CONTRACT_ID = v_pay.CONTRACT_ID;
    v_option := NVL(v_cont.ANNUITY_OPTION, v_cont.ANNUITY_TYPE);

    -- Rule 2 & 3: Retrieve approved annuity amount & identify payout frequency
    IF v_pay.PAYOUT_STATUS = 'PAID' THEN
      RAISE_APPLICATION_ERROR(-20401, 'Payout ' || v_pay.PAYOUT_NO || ' is already PAID.');
    END IF;

    IF UPPER(v_cont.PAYOUT_FREQ) = 'ANNUAL' THEN v_step_mths := 12;
    ELSIF UPPER(v_cont.PAYOUT_FREQ) = 'SEMI_ANNUAL' THEN v_step_mths := 6;
    ELSIF UPPER(v_cont.PAYOUT_FREQ) = 'QUARTERLY' THEN v_step_mths := 3;
    ELSE v_step_mths := 1;
    END IF;

    -- Rule 4: Calculate next due date
    p_next_due_date := ADD_MONTHS(v_pay.DUE_DATE, v_step_mths);

    -- Rule 5: Validate policy status and payment eligibility
    IF v_cont.CONTRACT_STATUS NOT IN ('IN_PAYOUT', 'DEFERRED') THEN
      RAISE_APPLICATION_ERROR(-20402, 'Policy ' || v_cont.CONTRACT_NO || ' is in ' || v_cont.CONTRACT_STATUS || ' status and not eligible for payout.');
    END IF;

    -- Rule 6: Check survival verification requirements
    SELECT COUNT(1) INTO v_surv_cnt
    FROM T_ANNUITY_SURVIVAL_VERIF
    WHERE CONTRACT_ID = v_cont.CONTRACT_ID
      AND VERIFICATION_STATUS = 'VERIFIED'
      AND TRUNC(VALID_UNTIL_DATE) >= TRUNC(SYSDATE);

    IF v_surv_cnt = 0 THEN
      RAISE_APPLICATION_ERROR(-20403, 'Survival Verification required: No active VERIFIED life certificate on file for ' || v_cont.CONTRACT_NO || '. Please complete Survival Verification first.');
    END IF;

    -- Rule 7 & 8: Generate payout instruction & integrate with banking/gateway
    v_tax := GREATEST(0, LEAST(v_pay.GROSS_PAYOUT_AMT, NVL(p_tax_deducted, 0)));
    p_net_paid_amt := ROUND(v_pay.GROSS_PAYOUT_AMT - v_tax, 2);

    SELECT SEQ_VOUCHER_ID.NEXTVAL INTO v_vouch_seq FROM DUAL;
    p_gl_voucher_no := 'ANP-' || TO_CHAR(SYSDATE, 'YYYYMM') || '-' || LPAD(v_vouch_seq, 5, '0');
    v_gateway := NVL(NULLIF(TRIM(p_gateway_channel), ''), 'BANK_EFT_GATEWAY');
    v_bank_ref := NVL(NULLIF(TRIM(p_bank_reference), ''), 'BNK-' || TO_CHAR(SYSDATE, 'YYYYMMDD') || '-' || LPAD(v_vouch_seq, 5, '0'));

    -- Rule 9: Update payment status & post balanced GL entries
    UPDATE T_ANNUITY_PAYOUT
    SET PAYOUT_STATUS    = 'PAID',
        PAID_DATE        = SYSDATE,
        TAX_DEDUCTED_AMT = v_tax,
        NET_PAYOUT_AMT   = p_net_paid_amt,
        PAY_MODE         = v_gateway,
        PAYMENT_REF_NO   = v_bank_ref,
        GL_VOUCHER_NO    = p_gl_voucher_no
    WHERE PAYOUT_ID = p_payout_id;

    UPDATE T_ANNUITY_CONTRACT
    SET TOTAL_PAYOUTS_PAID = NVL(TOTAL_PAYOUTS_PAID, 0) + v_pay.GROSS_PAYOUT_AMT,
        CONTRACT_STATUS    = 'IN_PAYOUT',
        NEXT_PAYOUT_DATE   = NVL(
          (SELECT MIN(DUE_DATE) FROM T_ANNUITY_PAYOUT WHERE CONTRACT_ID = v_cont.CONTRACT_ID AND PAYOUT_STATUS = 'DUE'),
          p_next_due_date
        ),
        MODIFIED_BY        = NVL(p_app_user, 'ADMIN'),
        MODIFIED_ON        = SYSDATE
    WHERE CONTRACT_ID = v_cont.CONTRACT_ID;

    -- Balanced GL Double Entry (DR Annuity Payout Expense / CR Bank Disbursement)
    INSERT INTO T_GL_JOURNAL_ENTRY (
      ENTRY_ID, JOURNAL_VOUCHER_NO, VOUCHER_DATE, TXN_SOURCE, SOURCE_REF_NO,
      GL_ACCOUNT_CODE, GL_ACCOUNT_NAME, DR_CR_FLAG, AMOUNT, NARRATION, CREATED_BY, CREATED_ON
    ) VALUES (
      SEQ_VOUCHER_ID.NEXTVAL, p_gl_voucher_no, SYSDATE, 'ANNUITY_PAYOUT', v_pay.PAYOUT_NO,
      '5105-ANNUITY-BENEFIT-PAYOUT', 'Annuity Benefit Payout Expense', 'D', p_net_paid_amt,
      'Annuity Payout Engine ' || v_pay.PAYOUT_NO || ' (' || v_cont.CONTRACT_NO || ')', NVL(p_app_user, 'ADMIN'), SYSDATE
    );

    INSERT INTO T_GL_JOURNAL_ENTRY (
      ENTRY_ID, JOURNAL_VOUCHER_NO, VOUCHER_DATE, TXN_SOURCE, SOURCE_REF_NO,
      GL_ACCOUNT_CODE, GL_ACCOUNT_NAME, DR_CR_FLAG, AMOUNT, NARRATION, CREATED_BY, CREATED_ON
    ) VALUES (
      SEQ_VOUCHER_ID.NEXTVAL, p_gl_voucher_no, SYSDATE, 'ANNUITY_PAYOUT', v_pay.PAYOUT_NO,
      '1101-BANK-CLEARING', 'Cash / Bank Disbursement Account', 'C', p_net_paid_amt,
      'Annuity Payout Engine ' || v_pay.PAYOUT_NO || ' (' || v_bank_ref || ')', NVL(p_app_user, 'ADMIN'), SYSDATE
    );

    -- Rule 10: Generate Payment Advice & Audit Record
    SELECT SEQ_ANN_AUDIT_ID.NEXTVAL INTO v_audit_seq FROM DUAL;
    p_advice_no := 'PADV-' || TO_CHAR(SYSDATE, 'YYYYMM') || '-' || LPAD(v_audit_seq, 5, '0');

    INSERT INTO T_ANNUITY_PAYOUT_AUDIT (
      AUDIT_ID, ADVICE_NO, PAYOUT_ID, PAYOUT_NO, CONTRACT_NO, ANNUITANT_NAME,
      ANNUITY_OPTION, APPROVED_AMOUNT, PAYOUT_FREQ, NEXT_DUE_DATE,
      ELIGIBILITY_STATUS, SURVIVAL_VERIF_STATUS, GATEWAY_CHANNEL, BANK_REFERENCE,
      PAYMENT_STATUS, GL_VOUCHER_NO, AUDIT_SUMMARY, GENERATED_BY, GENERATED_ON
    ) VALUES (
      v_audit_seq, p_advice_no, v_pay.PAYOUT_ID, v_pay.PAYOUT_NO, v_cont.CONTRACT_NO, v_cont.ANNUITANT_NAME,
      v_option, p_net_paid_amt, v_cont.PAYOUT_FREQ, p_next_due_date,
      'ELIGIBLE', 'VERIFIED_ACTIVE', v_gateway, v_bank_ref,
      'PAID', p_gl_voucher_no,
      'All 10 Payout Engine Rules Passed: Policy & Option (' || v_option || ') -> Approved Amt -> Freq (' || v_cont.PAYOUT_FREQ || ') -> Next Due -> Eligibility OK -> Survival Verified -> Instruction -> Gateway (' || v_gateway || ') -> Paid & GL Posted -> Advice ' || p_advice_no,
      NVL(p_app_user, 'ADMIN'), SYSDATE
    );
  END SP_EXECUTE_PAYOUT_ENGINE;

END PKG_ANNUITY_ENGINE;
/

-- 9. Register Submenu ANNUITY_LIFECYCLE under ANNUITY in MTBL_MENU
MERGE INTO MTBL_MENU m
USING (
  SELECT 'ANNUITY_LIFECYCLE' AS MENU_ID, 'Annuity Lifecycle & Payouts' AS MENU_NAME, 'ANNUITY' AS MENU_PARENT_ID,
         2 AS MENU_SEQ_NO, '/annuity/lifecycle' AS MENU_PATH, 'ClipboardList' AS MENU_ICON, 'Y' AS IS_ACTIVE
  FROM DUAL
) s
ON (m.MENU_ID = s.MENU_ID)
WHEN MATCHED THEN
  UPDATE SET m.MENU_NAME = s.MENU_NAME, m.MENU_PARENT_ID = s.MENU_PARENT_ID, m.MENU_SEQ_NO = s.MENU_SEQ_NO,
             m.MENU_PATH = s.MENU_PATH, m.MENU_ICON = s.MENU_ICON, m.IS_ACTIVE = s.IS_ACTIVE
WHEN NOT MATCHED THEN
  INSERT (MENU_ID, MENU_NAME, MENU_PARENT_ID, MENU_SEQ_NO, MENU_PATH, MENU_ICON, IS_ACTIVE)
  VALUES (s.MENU_ID, s.MENU_NAME, s.MENU_PARENT_ID, s.MENU_SEQ_NO, s.MENU_PATH, s.MENU_ICON, s.IS_ACTIVE);

UPDATE MTBL_MENU SET MENU_SEQ_NO = 3 WHERE MENU_ID = 'ANNUITY_TRANSACTIONS';
UPDATE MTBL_MENU SET MENU_SEQ_NO = 4 WHERE MENU_ID = 'ANNUITY_VALUATION';

COMMIT;

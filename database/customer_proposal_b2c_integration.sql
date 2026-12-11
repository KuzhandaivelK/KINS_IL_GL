-- =============================================================================
-- KINSURE LIFE CORE:
-- 1. Add CUST_CODE link to T_PROPOSAL_ASSURED and T_POLICY_ASSURED
-- 2. Stored Procedure SP_GET_CUSTOMER_FOR_PROPOSAL to fetch assured details
-- 3. T_EMAIL_OUTBOX table for B2C credential email delivery & audit trail
-- =============================================================================
SET DEFINE OFF;
SET SERVEROUTPUT ON;

DECLARE
  v_tbl_cnt NUMBER;
  v_seq_cnt NUMBER;

  PROCEDURE add_col_if_missing(p_tbl VARCHAR2, p_col VARCHAR2, p_def VARCHAR2) IS
    v_cnt NUMBER;
  BEGIN
    SELECT COUNT(*) INTO v_cnt
    FROM USER_TAB_COLUMNS
    WHERE TABLE_NAME = UPPER(p_tbl)
      AND COLUMN_NAME = UPPER(p_col);
    IF v_cnt = 0 THEN
      EXECUTE IMMEDIATE 'ALTER TABLE ' || p_tbl || ' ADD (' || p_col || ' ' || p_def || ')';
      DBMS_OUTPUT.PUT_LINE('Added ' || UPPER(p_tbl) || '.' || UPPER(p_col));
    END IF;
  END;
BEGIN
  add_col_if_missing('T_PROPOSAL_ASSURED', 'CUST_CODE', 'VARCHAR2(20)');
  add_col_if_missing('T_POLICY_ASSURED',   'CUST_CODE', 'VARCHAR2(20)');

  SELECT COUNT(*) INTO v_tbl_cnt FROM USER_TABLES WHERE TABLE_NAME = 'T_EMAIL_OUTBOX';
  IF v_tbl_cnt = 0 THEN
    EXECUTE IMMEDIATE '
      CREATE TABLE T_EMAIL_OUTBOX (
        MAIL_ID         NUMBER PRIMARY KEY,
        RECIPIENT_EMAIL VARCHAR2(200) NOT NULL,
        SUBJECT         VARCHAR2(300) NOT NULL,
        BODY_TEXT       CLOB,
        REF_TYPE        VARCHAR2(50),
        REF_NO          VARCHAR2(60),
        DELIVERY_STATUS VARCHAR2(30) DEFAULT ''QUEUED'' NOT NULL,
        ERROR_MSG       VARCHAR2(500),
        CREATED_BY      VARCHAR2(50),
        SENT_ON         DATE DEFAULT SYSDATE NOT NULL
      )';
    DBMS_OUTPUT.PUT_LINE('Created table T_EMAIL_OUTBOX');
  END IF;

  SELECT COUNT(*) INTO v_seq_cnt FROM USER_SEQUENCES WHERE SEQUENCE_NAME = 'SEQ_EMAIL_OUTBOX_ID';
  IF v_seq_cnt = 0 THEN
    EXECUTE IMMEDIATE 'CREATE SEQUENCE SEQ_EMAIL_OUTBOX_ID START WITH 10001 INCREMENT BY 1 NOCACHE';
    DBMS_OUTPUT.PUT_LINE('Created sequence SEQ_EMAIL_OUTBOX_ID');
  END IF;
END;
/

CREATE OR REPLACE PROCEDURE SP_GET_CUSTOMER_FOR_PROPOSAL (
  p_cust_code   IN  VARCHAR2,
  p_found       OUT VARCHAR2,
  p_full_name   OUT VARCHAR2,
  p_dob         OUT VARCHAR2,
  p_age         OUT NUMBER,
  p_gender      OUT VARCHAR2,
  p_occupation  OUT VARCHAR2,
  p_ann_income  OUT NUMBER,
  p_id_type     OUT VARCHAR2,
  p_id_no       OUT VARCHAR2,
  p_mobile      OUT VARCHAR2,
  p_email       OUT VARCHAR2,
  p_address     OUT VARCHAR2,
  p_kyc_status  OUT VARCHAR2
) AS
  v_dob         DATE;
  v_addr        VARCHAR2(500);
  v_city        VARCHAR2(100);
  v_state       VARCHAR2(100);
  v_postal      VARCHAR2(20);
  v_country     VARCHAR2(80);
  v_first       VARCHAR2(100);
  v_mid         VARCHAR2(100);
  v_last        VARCHAR2(100);
  v_name        VARCHAR2(200);
BEGIN
  SELECT
    CUST_NAME,
    CUST_FIRST_NAME,
    CUST_MID_NAME,
    CUST_LAST_NAME,
    CUST_DOB,
    NVL(CUST_GENDER, 'M'),
    CUST_OCCUPATION,
    NVL(CUST_ANNUAL_INCOME, 0),
    NVL(KYC_ID_TYPE, 'NATIONAL_ID'),
    KYC_ID_NUMBER,
    CUST_MOBILE,
    CUST_EMAIL,
    CUST_ADDRESS,
    CUST_CITY,
    CUST_STATE,
    CUST_POSTAL_CODE,
    CUST_COUNTRY,
    NVL(KYC_STATUS, 'PENDING')
  INTO
    v_name, v_first, v_mid, v_last, v_dob, p_gender, p_occupation, p_ann_income,
    p_id_type, p_id_no, p_mobile, p_email, v_addr, v_city, v_state, v_postal, v_country, p_kyc_status
  FROM MTBL_CUSTOMER
  WHERE UPPER(TRIM(CUST_CODE)) = UPPER(TRIM(p_cust_code));

  p_found := 'Y';
  p_full_name := NVL(TRIM(v_name), TRIM(v_first || ' ' || NVL(v_mid || ' ', '') || v_last));

  IF v_dob IS NOT NULL THEN
    p_dob := TO_CHAR(v_dob, 'YYYY-MM-DD');
    p_age := GREATEST(0, FLOOR(MONTHS_BETWEEN(TRUNC(SYSDATE), v_dob) / 12));
  ELSE
    p_dob := NULL;
    p_age := 30;
  END IF;

  p_address := TRIM(
    NVL(v_addr, '') ||
    CASE WHEN v_city IS NOT NULL AND INSTR(UPPER(NVL(v_addr, '')), UPPER(v_city)) = 0 THEN ', ' || v_city ELSE '' END ||
    CASE WHEN v_state IS NOT NULL AND INSTR(UPPER(NVL(v_addr, '')), UPPER(v_state)) = 0 THEN ', ' || v_state ELSE '' END ||
    CASE WHEN v_postal IS NOT NULL AND INSTR(NVL(v_addr, ''), v_postal) = 0 THEN ' - ' || v_postal ELSE '' END ||
    CASE WHEN v_country IS NOT NULL AND INSTR(UPPER(NVL(v_addr, '')), UPPER(v_country)) = 0 THEN ', ' || v_country ELSE '' END
  );
  IF SUBSTR(p_address, 1, 2) = ', ' THEN
    p_address := SUBSTR(p_address, 3);
  END IF;
EXCEPTION
  WHEN NO_DATA_FOUND THEN
    p_found := 'N';
END SP_GET_CUSTOMER_FOR_PROPOSAL;
/

COMMIT;
EXIT;

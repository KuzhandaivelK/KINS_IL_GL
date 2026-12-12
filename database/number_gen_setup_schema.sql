-- =============================================================================
-- KINSURE LIFE CORE: Configurable Gap-Free Number Generation Setup
-- Uses transactional row-level locking (SELECT ... FOR UPDATE) inside the
-- caller's transaction so sequential numbers NEVER skip on rollback or restart.
-- =============================================================================
SET DEFINE OFF;
SET SERVEROUTPUT ON;

DECLARE
  v_cnt NUMBER;
BEGIN
  SELECT COUNT(*) INTO v_cnt FROM USER_TABLES WHERE TABLE_NAME = 'MTBL_NUMBER_GEN_SETUP';
  IF v_cnt = 0 THEN
    EXECUTE IMMEDIATE '
      CREATE TABLE MTBL_NUMBER_GEN_SETUP (
        SETUP_ID        NUMBER PRIMARY KEY,
        ENTITY_CODE     VARCHAR2(40) NOT NULL UNIQUE,
        ENTITY_NAME     VARCHAR2(120) NOT NULL,
        PREFIX          VARCHAR2(20) NOT NULL,
        SUFFIX          VARCHAR2(20),
        SEPARATOR       VARCHAR2(5) DEFAULT ''-'',
        DATE_FORMAT     VARCHAR2(20) DEFAULT ''YYYYMMDD'' NOT NULL,
        SEQ_PADDING     NUMBER(2) DEFAULT 4 NOT NULL,
        START_SEQ_NO    NUMBER(12) DEFAULT 1 NOT NULL,
        LAST_SEQ_NO     NUMBER(12) DEFAULT 0 NOT NULL,
        RESET_FREQ      VARCHAR2(20) DEFAULT ''NONE'' NOT NULL,
        LAST_RESET_KEY  VARCHAR2(10),
        IS_ACTIVE       VARCHAR2(1) DEFAULT ''Y'' NOT NULL,
        CREATED_BY      VARCHAR2(50) DEFAULT ''ADMIN'',
        CREATED_ON      DATE DEFAULT SYSDATE NOT NULL,
        MODIFIED_BY     VARCHAR2(50),
        MODIFIED_ON     DATE
      )';
    DBMS_OUTPUT.PUT_LINE('Created table MTBL_NUMBER_GEN_SETUP');
  END IF;

  SELECT COUNT(*) INTO v_cnt FROM USER_SEQUENCES WHERE SEQUENCE_NAME = 'SEQ_NUM_GEN_SETUP_ID';
  IF v_cnt = 0 THEN
    EXECUTE IMMEDIATE 'CREATE SEQUENCE SEQ_NUM_GEN_SETUP_ID START WITH 101 INCREMENT BY 1 NOCACHE';
    DBMS_OUTPUT.PUT_LINE('Created sequence SEQ_NUM_GEN_SETUP_ID');
  END IF;
END;
/

-- Seed core entities: CUSTOMER, PROPOSAL, POLICY, SURRENDER
MERGE INTO MTBL_NUMBER_GEN_SETUP t
USING (
  SELECT 'CUSTOMER'  AS ENTITY_CODE, 'Customer ID'      AS ENTITY_NAME, 'CUST' AS PREFIX, NULL AS SUFFIX, ''  AS SEPARATOR, 'NONE'     AS DATE_FORMAT, 5 AS SEQ_PADDING, 1 AS START_SEQ_NO, 'NONE' AS RESET_FREQ FROM DUAL UNION ALL
  SELECT 'PROPOSAL'  AS ENTITY_CODE, 'Proposal Number'  AS ENTITY_NAME, 'PRP'  AS PREFIX, NULL AS SUFFIX, '-' AS SEPARATOR, 'YYYYMMDD' AS DATE_FORMAT, 4 AS SEQ_PADDING, 1 AS START_SEQ_NO, 'NONE' AS RESET_FREQ FROM DUAL UNION ALL
  SELECT 'POLICY'    AS ENTITY_CODE, 'Policy Number'    AS ENTITY_NAME, 'POL'  AS PREFIX, NULL AS SUFFIX, '-' AS SEPARATOR, 'YYYYMMDD' AS DATE_FORMAT, 4 AS SEQ_PADDING, 1 AS START_SEQ_NO, 'NONE' AS RESET_FREQ FROM DUAL UNION ALL
  SELECT 'SURRENDER' AS ENTITY_CODE, 'Surrender Number' AS ENTITY_NAME, 'SUR'  AS PREFIX, NULL AS SUFFIX, '-' AS SEPARATOR, 'YYYYMM'   AS DATE_FORMAT, 5 AS SEQ_PADDING, 1 AS START_SEQ_NO, 'NONE' AS RESET_FREQ FROM DUAL
) s
ON (t.ENTITY_CODE = s.ENTITY_CODE)
WHEN NOT MATCHED THEN
  INSERT (
    SETUP_ID, ENTITY_CODE, ENTITY_NAME, PREFIX, SUFFIX, SEPARATOR,
    DATE_FORMAT, SEQ_PADDING, START_SEQ_NO, LAST_SEQ_NO, RESET_FREQ,
    IS_ACTIVE, CREATED_BY, CREATED_ON
  ) VALUES (
    SEQ_NUM_GEN_SETUP_ID.NEXTVAL, s.ENTITY_CODE, s.ENTITY_NAME, s.PREFIX, s.SUFFIX, s.SEPARATOR,
    s.DATE_FORMAT, s.SEQ_PADDING, s.START_SEQ_NO, 0, s.RESET_FREQ,
    'Y', 'SYSTEM', SYSDATE
  );

-- PL/SQL Package for Gap-Free Transactional Number Generation
CREATE OR REPLACE PACKAGE PKG_NUMBER_GEN AS
  FUNCTION FN_FORMAT_NUMBER(
    p_prefix      IN VARCHAR2,
    p_separator   IN VARCHAR2,
    p_date_format IN VARCHAR2,
    p_seq_no      IN NUMBER,
    p_padding     IN NUMBER,
    p_suffix      IN VARCHAR2
  ) RETURN VARCHAR2;

  FUNCTION FN_PREVIEW_NEXT(
    p_entity_code IN VARCHAR2
  ) RETURN VARCHAR2;

  PROCEDURE SP_NEXT_NUMBER(
    p_entity_code  IN  VARCHAR2,
    p_generated_no OUT VARCHAR2
  );
END PKG_NUMBER_GEN;
/

CREATE OR REPLACE PACKAGE BODY PKG_NUMBER_GEN AS

  FUNCTION FN_GET_RESET_KEY(p_reset_freq IN VARCHAR2) RETURN VARCHAR2 IS
  BEGIN
    IF UPPER(NVL(p_reset_freq, 'NONE')) = 'YEARLY' THEN
      RETURN TO_CHAR(SYSDATE, 'YYYY');
    ELSIF UPPER(NVL(p_reset_freq, 'NONE')) = 'MONTHLY' THEN
      RETURN TO_CHAR(SYSDATE, 'YYYYMM');
    ELSE
      RETURN 'NONE';
    END IF;
  END FN_GET_RESET_KEY;

  FUNCTION FN_FORMAT_NUMBER(
    p_prefix      IN VARCHAR2,
    p_separator   IN VARCHAR2,
    p_date_format IN VARCHAR2,
    p_seq_no      IN NUMBER,
    p_padding     IN NUMBER,
    p_suffix      IN VARCHAR2
  ) RETURN VARCHAR2 IS
    v_sep      VARCHAR2(5)  := NVL(p_separator, '');
    v_date_str VARCHAR2(20) := '';
    v_seq_str  VARCHAR2(30);
    v_res      VARCHAR2(120);
  BEGIN
    IF UPPER(NVL(p_date_format, 'NONE')) IN ('YYYY', 'YYYYMM', 'YYYYMMDD', 'YYMM', 'YYMMDD') THEN
      v_date_str := TO_CHAR(SYSDATE, UPPER(p_date_format));
    END IF;

    v_seq_str := LPAD(TO_CHAR(p_seq_no), GREATEST(1, LEAST(12, NVL(p_padding, 4))), '0');
    v_res := TRIM(p_prefix);

    IF v_date_str IS NOT NULL THEN
      v_res := v_res || v_sep || v_date_str;
    END IF;

    v_res := v_res || v_sep || v_seq_str;

    IF TRIM(p_suffix) IS NOT NULL THEN
      v_res := v_res || v_sep || TRIM(p_suffix);
    END IF;

    RETURN v_res;
  END FN_FORMAT_NUMBER;

  FUNCTION FN_PREVIEW_NEXT(
    p_entity_code IN VARCHAR2
  ) RETURN VARCHAR2 IS
    v_rec       MTBL_NUMBER_GEN_SETUP%ROWTYPE;
    v_reset_key VARCHAR2(10);
    v_next_seq  NUMBER;
  BEGIN
    SELECT * INTO v_rec
    FROM MTBL_NUMBER_GEN_SETUP
    WHERE UPPER(ENTITY_CODE) = UPPER(TRIM(p_entity_code))
      AND IS_ACTIVE = 'Y';

    v_reset_key := FN_GET_RESET_KEY(v_rec.RESET_FREQ);

    IF v_reset_key <> 'NONE' AND NVL(v_rec.LAST_RESET_KEY, 'X') <> v_reset_key THEN
      v_next_seq := GREATEST(1, NVL(v_rec.START_SEQ_NO, 1));
    ELSE
      v_next_seq := GREATEST(NVL(v_rec.LAST_SEQ_NO, 0) + 1, NVL(v_rec.START_SEQ_NO, 1));
    END IF;

    RETURN FN_FORMAT_NUMBER(
      v_rec.PREFIX, v_rec.SEPARATOR, v_rec.DATE_FORMAT,
      v_next_seq, v_rec.SEQ_PADDING, v_rec.SUFFIX
    );
  EXCEPTION
    WHEN NO_DATA_FOUND THEN
      RETURN NULL;
  END FN_PREVIEW_NEXT;

  PROCEDURE SP_NEXT_NUMBER(
    p_entity_code  IN  VARCHAR2,
    p_generated_no OUT VARCHAR2
  ) IS
    v_rec       MTBL_NUMBER_GEN_SETUP%ROWTYPE;
    v_reset_key VARCHAR2(10);
    v_next_seq  NUMBER;
  BEGIN
    -- Row-level lock inside caller's transaction: guarantees gap-free sequential numbering!
    -- If caller rolls back, LAST_SEQ_NO rolls back automatically.
    SELECT * INTO v_rec
    FROM MTBL_NUMBER_GEN_SETUP
    WHERE UPPER(ENTITY_CODE) = UPPER(TRIM(p_entity_code))
      AND IS_ACTIVE = 'Y'
    FOR UPDATE;

    v_reset_key := FN_GET_RESET_KEY(v_rec.RESET_FREQ);

    IF v_reset_key <> 'NONE' AND NVL(v_rec.LAST_RESET_KEY, 'X') <> v_reset_key THEN
      v_next_seq := GREATEST(1, NVL(v_rec.START_SEQ_NO, 1));
    ELSE
      v_next_seq := GREATEST(NVL(v_rec.LAST_SEQ_NO, 0) + 1, NVL(v_rec.START_SEQ_NO, 1));
    END IF;

    UPDATE MTBL_NUMBER_GEN_SETUP
       SET LAST_SEQ_NO    = v_next_seq,
           LAST_RESET_KEY = CASE WHEN v_reset_key = 'NONE' THEN LAST_RESET_KEY ELSE v_reset_key END,
           MODIFIED_ON    = SYSDATE
     WHERE SETUP_ID = v_rec.SETUP_ID;

    p_generated_no := FN_FORMAT_NUMBER(
      v_rec.PREFIX, v_rec.SEPARATOR, v_rec.DATE_FORMAT,
      v_next_seq, v_rec.SEQ_PADDING, v_rec.SUFFIX
    );
  EXCEPTION
    WHEN NO_DATA_FOUND THEN
      RAISE_APPLICATION_ERROR(-20510, 'Active Number Generation Setup not found for entity: ' || p_entity_code);
  END SP_NEXT_NUMBER;

END PKG_NUMBER_GEN;
/

-- Register submenu under ADMINISTRATION in MTBL_MENU
MERGE INTO MTBL_MENU m
USING (
  SELECT
    'NUMBER_GEN_SETUP' AS MENU_ID,
    'Number Generation Setup' AS MENU_NAME,
    'ADMINISTRATION' AS MENU_PARENT_ID,
    6 AS MENU_SEQ_NO,
    '/administration/number-generation' AS MENU_PATH,
    'Hash' AS MENU_ICON,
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

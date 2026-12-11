-- =============================================================================
-- KINSURE LIFE CORE: Comprehensive Customer & KYC Schema Extension
-- Extends MTBL_CUSTOMER with full personal, contact, financial, KYC & OCR fields
-- =============================================================================
SET DEFINE OFF;
SET SERVEROUTPUT ON;

DECLARE
  PROCEDURE add_col_if_missing(p_col VARCHAR2, p_def VARCHAR2) IS
    v_cnt NUMBER;
  BEGIN
    SELECT COUNT(*) INTO v_cnt
    FROM USER_TAB_COLUMNS
    WHERE TABLE_NAME = 'MTBL_CUSTOMER'
      AND COLUMN_NAME = UPPER(p_col);
    IF v_cnt = 0 THEN
      EXECUTE IMMEDIATE 'ALTER TABLE MTBL_CUSTOMER ADD (' || p_col || ' ' || p_def || ')';
      DBMS_OUTPUT.PUT_LINE('Added column MTBL_CUSTOMER.' || UPPER(p_col));
    END IF;
  END;
BEGIN
  -- Widen CUST_OCCUPATION from VARCHAR2(20) to VARCHAR2(100)
  EXECUTE IMMEDIATE 'ALTER TABLE MTBL_CUSTOMER MODIFY (CUST_OCCUPATION VARCHAR2(100))';

  -- Personal & Contact Extensions
  add_col_if_missing('CUST_NATIONALITY',        'VARCHAR2(60)');
  add_col_if_missing('CUST_FATHER_SPOUSE_NAME', 'VARCHAR2(150)');
  add_col_if_missing('CUST_ALT_PHONE',          'VARCHAR2(30)');
  add_col_if_missing('CUST_PERM_ADDRESS',       'VARCHAR2(500)');
  add_col_if_missing('CUST_CITY',               'VARCHAR2(100)');
  add_col_if_missing('CUST_STATE',              'VARCHAR2(100)');
  add_col_if_missing('CUST_POSTAL_CODE',        'VARCHAR2(20)');
  add_col_if_missing('CUST_COUNTRY',            'VARCHAR2(80)');

  -- Employment, Financial & Banking
  add_col_if_missing('CUST_EMPLOYER_NAME',      'VARCHAR2(150)');
  add_col_if_missing('CUST_ANNUAL_INCOME',      'NUMBER(18,2)');
  add_col_if_missing('CUST_SOURCE_OF_FUNDS',    'VARCHAR2(100)');
  add_col_if_missing('CUST_BANK_NAME',          'VARCHAR2(150)');
  add_col_if_missing('CUST_BANK_ACCOUNT',       'VARCHAR2(60)');
  add_col_if_missing('CUST_IFSC_SWIFT',         'VARCHAR2(40)');

  -- KYC, Compliance & OCR Document Metadata
  add_col_if_missing('KYC_ID_TYPE',             'VARCHAR2(40)');
  add_col_if_missing('KYC_ID_NUMBER',           'VARCHAR2(80)');
  add_col_if_missing('KYC_ID_ISSUE_DATE',       'DATE');
  add_col_if_missing('KYC_ID_EXPIRY_DATE',      'DATE');
  add_col_if_missing('KYC_TAX_ID',              'VARCHAR2(60)');
  add_col_if_missing('KYC_STATUS',              'VARCHAR2(30) DEFAULT ''PENDING''');
  add_col_if_missing('KYC_VERIFIED_BY',         'VARCHAR2(50)');
  add_col_if_missing('KYC_VERIFIED_AT',         'DATE');
  add_col_if_missing('KYC_PEP_FLAG',            'VARCHAR2(1) DEFAULT ''N''');
  add_col_if_missing('KYC_RISK_RATING',         'VARCHAR2(20) DEFAULT ''LOW''');
  add_col_if_missing('KYC_DOC_FILENAME',        'VARCHAR2(255)');
  add_col_if_missing('KYC_DOC_PATH',            'VARCHAR2(500)');
  add_col_if_missing('KYC_OCR_RAW_TEXT',        'CLOB');
  add_col_if_missing('KYC_REMARKS',             'VARCHAR2(500)');
END;
/

COMMIT;
EXIT;

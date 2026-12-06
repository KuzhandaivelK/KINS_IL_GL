-- ============================================================================
-- KINSURE LIFE PLATFORM - RECEIPT REVERSAL AUDIT COLUMNS
-- Adds REVERSED_BY, REVERSED_ON, REVERSAL_REASON, REVERSAL_VOUCHER_NO to
-- T_POLICY_PREMIUM_RECEIPT (idempotent).
-- ============================================================================

DECLARE
  PROCEDURE add_col(p_col VARCHAR2, p_def VARCHAR2) IS
    v_cnt NUMBER;
  BEGIN
    SELECT COUNT(1) INTO v_cnt
      FROM USER_TAB_COLUMNS
     WHERE TABLE_NAME = 'T_POLICY_PREMIUM_RECEIPT'
       AND COLUMN_NAME = UPPER(p_col);
    IF v_cnt = 0 THEN
      EXECUTE IMMEDIATE 'ALTER TABLE T_POLICY_PREMIUM_RECEIPT ADD (' || p_col || ' ' || p_def || ')';
    END IF;
  END;
BEGIN
  add_col('REVERSED_BY',         'VARCHAR2(50)');
  add_col('REVERSED_ON',         'DATE');
  add_col('REVERSAL_REASON',     'VARCHAR2(500)');
  add_col('REVERSAL_VOUCHER_NO', 'VARCHAR2(40)');
END;
/

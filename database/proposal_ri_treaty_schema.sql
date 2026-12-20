SET DEFINE OFF;
-- ============================================================================
-- KINSURE Life Core - Proposal & Policy Reinsurance (RI) Treaty Integration
-- 1. Adds RI_TREATY_ID, RI_TREATY_CODE, RI_APPROVAL_STATUS, RI_APPROVED_BY,
--    RI_APPROVED_ON, RI_APPROVAL_REMARKS to T_PROPOSAL_INFO
-- 2. Adds RI_TREATY_ID, RI_TREATY_CODE to T_POLICY_INFO
-- ============================================================================

DECLARE
  PROCEDURE add_col(p_tbl VARCHAR2, p_col VARCHAR2, p_def VARCHAR2) IS
    v_cnt NUMBER;
  BEGIN
    SELECT COUNT(*) INTO v_cnt FROM USER_TAB_COLUMNS
     WHERE TABLE_NAME = UPPER(p_tbl) AND COLUMN_NAME = UPPER(p_col);
    IF v_cnt = 0 THEN
      EXECUTE IMMEDIATE 'ALTER TABLE ' || p_tbl || ' ADD (' || p_col || ' ' || p_def || ')';
    END IF;
  END;
BEGIN
  -- Proposal-stage RI Treaty Selection & Pre-FPR RI Approval Gate
  add_col('T_PROPOSAL_INFO', 'RI_TREATY_ID',        'NUMBER(10)');
  add_col('T_PROPOSAL_INFO', 'RI_TREATY_CODE',      'VARCHAR2(30)');
  add_col('T_PROPOSAL_INFO', 'RI_APPROVAL_STATUS',  'VARCHAR2(25) DEFAULT ''NOT_REQUIRED'' NOT NULL');
  add_col('T_PROPOSAL_INFO', 'RI_APPROVED_BY',      'VARCHAR2(50)');
  add_col('T_PROPOSAL_INFO', 'RI_APPROVED_ON',      'DATE');
  add_col('T_PROPOSAL_INFO', 'RI_APPROVAL_REMARKS', 'VARCHAR2(500)');

  -- Policy-level RI Treaty carry-forward for automatic allocation on Policy Approval
  add_col('T_POLICY_INFO',   'RI_TREATY_ID',        'NUMBER(10)');
  add_col('T_POLICY_INFO',   'RI_TREATY_CODE',      'VARCHAR2(30)');
END;
/

EXIT;

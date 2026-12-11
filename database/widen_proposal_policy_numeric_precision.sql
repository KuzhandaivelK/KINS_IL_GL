-- =============================================================================
-- KINSURE LIFE CORE: Widen NUMBER column precisions on T_PROPOSAL_* and T_POLICY_*
-- Resolves ORA-01438: value larger than specified precision allowed for this column
-- Preserves existing DATA_SCALE so ALTER TABLE works safely on populated tables.
-- =============================================================================
SET DEFINE OFF;
SET SERVEROUTPUT ON;

DECLARE
  v_new_prec NUMBER;
  v_sql      VARCHAR2(500);
BEGIN
  FOR r IN (
    SELECT TABLE_NAME, COLUMN_NAME, DATA_PRECISION, NVL(DATA_SCALE, 0) AS DATA_SCALE
    FROM USER_TAB_COLUMNS
    WHERE (TABLE_NAME LIKE 'T_PROPOSAL_%' OR TABLE_NAME LIKE 'T_POLICY_%')
      AND DATA_TYPE = 'NUMBER'
      AND DATA_PRECISION IS NOT NULL
    ORDER BY TABLE_NAME, COLUMN_ID
  ) LOOP
    v_new_prec := NULL;

    IF r.DATA_SCALE = 0 AND r.DATA_PRECISION < 10 THEN
      v_new_prec := 10;
    ELSIF r.DATA_SCALE = 2 AND r.DATA_PRECISION < 22 THEN
      v_new_prec := 22;
    ELSIF r.DATA_SCALE = 3 AND r.DATA_PRECISION < 24 THEN
      v_new_prec := 24;
    ELSIF r.DATA_SCALE = 4 AND r.DATA_PRECISION < 18 THEN
      v_new_prec := 18;
    ELSIF r.DATA_SCALE = 6 AND r.DATA_PRECISION < 20 THEN
      v_new_prec := 20;
    END IF;

    IF v_new_prec IS NOT NULL AND v_new_prec > r.DATA_PRECISION THEN
      v_sql := 'ALTER TABLE ' || r.TABLE_NAME ||
               ' MODIFY (' || r.COLUMN_NAME || ' NUMBER(' || v_new_prec || ',' || r.DATA_SCALE || '))';
      EXECUTE IMMEDIATE v_sql;
      DBMS_OUTPUT.PUT_LINE('Widened ' || r.TABLE_NAME || '.' || r.COLUMN_NAME ||
                           ' from NUMBER(' || r.DATA_PRECISION || ',' || r.DATA_SCALE || ')' ||
                           ' to NUMBER(' || v_new_prec || ',' || r.DATA_SCALE || ')');
    END IF;
  END LOOP;
END;
/

COMMIT;
EXIT;

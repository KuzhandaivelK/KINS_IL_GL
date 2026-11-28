-- ============================================================================
-- KINS ENTERPRISE LIFE INSURANCE CORE SYSTEM
-- MODULE: REPORT EXECUTION AUDIT & FULL SYSTEM AUDIT TRAIL
-- Controlled by STBL_SYS_PARAM (SYS_PARAM_CODE = 'AUDIT_LOG_ENABLED')
-- Target Database: Oracle Database 19c Enterprise Edition
-- ============================================================================

-- 1. Create Sequences
DECLARE
  v_cnt NUMBER;
BEGIN
  SELECT COUNT(*) INTO v_cnt FROM user_sequences WHERE sequence_name = 'SEQ_REPORT_AUDIT_ID';
  IF v_cnt = 0 THEN
    EXECUTE IMMEDIATE 'CREATE SEQUENCE SEQ_REPORT_AUDIT_ID START WITH 1 INCREMENT BY 1 NOCACHE NOCYCLE';
  END IF;

  SELECT COUNT(*) INTO v_cnt FROM user_sequences WHERE sequence_name = 'SEQ_SYSTEM_AUDIT_ID';
  IF v_cnt = 0 THEN
    EXECUTE IMMEDIATE 'CREATE SEQUENCE SEQ_SYSTEM_AUDIT_ID START WITH 1 INCREMENT BY 1 NOCACHE NOCYCLE';
  END IF;
END;
/

-- 2. Table: T_REPORT_AUDIT_LOG (Who ran which report, when, filters, duration)
DECLARE
  v_cnt NUMBER;
BEGIN
  SELECT COUNT(*) INTO v_cnt FROM user_tables WHERE table_name = 'T_REPORT_AUDIT_LOG';
  IF v_cnt = 0 THEN
    EXECUTE IMMEDIATE '
      CREATE TABLE T_REPORT_AUDIT_LOG (
        AUDIT_ID                    NUMBER(12,0)      NOT NULL,
        REPORT_CODE                 VARCHAR2(60)      NOT NULL,
        REPORT_NAME                 VARCHAR2(150)     NOT NULL,
        RUN_BY                      VARCHAR2(60)      NOT NULL,
        USER_GROUP                  VARCHAR2(50),
        RUN_ON                      DATE              DEFAULT SYSDATE NOT NULL,
        FILTER_PARAMS_JSON          VARCHAR2(1000),
        RECORD_COUNT                NUMBER(10,0)      DEFAULT 0,
        EXECUTION_MS                NUMBER(10,0)      DEFAULT 0,
        STATUS                      VARCHAR2(20)      DEFAULT ''SUCCESS'' NOT NULL,
        ERROR_MESSAGE               VARCHAR2(500),
        CLIENT_IP                   VARCHAR2(60),
        CONSTRAINT PK_T_REPORT_AUDIT PRIMARY KEY (AUDIT_ID)
      )
    ';
    EXECUTE IMMEDIATE 'CREATE INDEX IDX_RPT_AUD_DT ON T_REPORT_AUDIT_LOG (RUN_ON DESC)';
    EXECUTE IMMEDIATE 'CREATE INDEX IDX_RPT_AUD_USR ON T_REPORT_AUDIT_LOG (RUN_BY, REPORT_CODE)';
  END IF;
END;
/

-- 3. Table: T_SYSTEM_AUDIT_LOG (Full System Audit Trail across all modules)
DECLARE
  v_cnt NUMBER;
BEGIN
  SELECT COUNT(*) INTO v_cnt FROM user_tables WHERE table_name = 'T_SYSTEM_AUDIT_LOG';
  IF v_cnt = 0 THEN
    EXECUTE IMMEDIATE '
      CREATE TABLE T_SYSTEM_AUDIT_LOG (
        AUDIT_ID                    NUMBER(12,0)      NOT NULL,
        EVENT_TIME                  DATE              DEFAULT SYSDATE NOT NULL,
        USER_ID                     VARCHAR2(60)      NOT NULL,
        USER_GROUP                  VARCHAR2(50),
        MODULE_NAME                 VARCHAR2(80)      NOT NULL,
        ACTION_TYPE                 VARCHAR2(40)      NOT NULL,
        HTTP_METHOD                 VARCHAR2(15)      NOT NULL,
        ENDPOINT_PATH               VARCHAR2(250)     NOT NULL,
        ENTITY_REF                  VARCHAR2(120),
        STATUS_CODE                 NUMBER(4,0)       DEFAULT 200,
        DURATION_MS                 NUMBER(10,0)      DEFAULT 0,
        REQUEST_SUMMARY             VARCHAR2(1000),
        CLIENT_IP                   VARCHAR2(60),
        OUTCOME                     VARCHAR2(20)      DEFAULT ''SUCCESS'' NOT NULL,
        CONSTRAINT PK_T_SYSTEM_AUDIT PRIMARY KEY (AUDIT_ID)
      )
    ';
    EXECUTE IMMEDIATE 'CREATE INDEX IDX_SYS_AUD_DT ON T_SYSTEM_AUDIT_LOG (EVENT_TIME DESC)';
    EXECUTE IMMEDIATE 'CREATE INDEX IDX_SYS_AUD_MOD ON T_SYSTEM_AUDIT_LOG (MODULE_NAME, USER_ID)';
  END IF;
END;
/

-- 4. Seed System Parameter in STBL_SYS_PARAM (AUDIT_LOG_ENABLED = 'Y')
MERGE INTO STBL_SYS_PARAM tgt
USING (
  SELECT
    'AUDIT_LOG_ENABLED' AS SYS_PARAM_CODE,
    'Y'                 AS SYS_PARAM_DESC,
    'SYSTEM_AUDIT'      AS SYS_SUB_PARAM,
    'Enable or Disable Report Execution & Full System Audit Logging (Y/N)' AS CODE_SUB_CODE_DESC
  FROM DUAL
) src
ON (tgt.SYS_PARAM_CODE = src.SYS_PARAM_CODE AND tgt.SYS_SUB_PARAM = src.SYS_SUB_PARAM)
WHEN NOT MATCHED THEN
  INSERT (SYS_PARAM_CODE, SYS_PARAM_DESC, SYS_SUB_PARAM, CODE_SUB_CODE_DESC, SYS_CREATED_AT, SYS_CREATED_BY)
  VALUES (src.SYS_PARAM_CODE, src.SYS_PARAM_DESC, src.SYS_SUB_PARAM, src.CODE_SUB_CODE_DESC, SYSDATE, 'ADMIN');
/

-- 5. Register Audit Information Screen under ADMINISTRATION in MTBL_MENU
MERGE INTO MTBL_MENU tgt
USING (
  SELECT
    'AUDIT_LOG'                  AS MENU_ID,
    'Audit Information'          AS MENU_NAME,
    'ADMINISTRATION'             AS MENU_PARENT_ID,
    '/administration/audit-log'  AS MENU_PATH,
    18                           AS MENU_SEQ_NO
  FROM DUAL
) src
ON (tgt.MENU_ID = src.MENU_ID)
WHEN MATCHED THEN
  UPDATE SET
    tgt.MENU_NAME = src.MENU_NAME,
    tgt.MENU_PARENT_ID = src.MENU_PARENT_ID,
    tgt.MENU_PATH = src.MENU_PATH,
    tgt.MENU_SEQ_NO = src.MENU_SEQ_NO
WHEN NOT MATCHED THEN
  INSERT (MENU_ID, MENU_NAME, MENU_PARENT_ID, MENU_PATH, MENU_SEQ_NO)
  VALUES (src.MENU_ID, src.MENU_NAME, src.MENU_PARENT_ID, src.MENU_PATH, src.MENU_SEQ_NO);
/

-- 6. PL/SQL Package: PKG_AUDIT (Enforces STBL_SYS_PARAM flag at Database Level)
CREATE OR REPLACE PACKAGE PKG_AUDIT AS

  -- Returns 'Y' if AUDIT_LOG_ENABLED in STBL_SYS_PARAM is Y/YES, otherwise 'N'
  FUNCTION FN_IS_AUDIT_ENABLED RETURN VARCHAR2;

  -- Log Report Execution Audit (only inserts when FN_IS_AUDIT_ENABLED = 'Y')
  PROCEDURE SP_LOG_REPORT_AUDIT(
    p_report_code           IN VARCHAR2,
    p_report_name           IN VARCHAR2,
    p_run_by                IN VARCHAR2,
    p_user_group            IN VARCHAR2,
    p_filter_json           IN VARCHAR2,
    p_record_count          IN NUMBER,
    p_execution_ms          IN NUMBER,
    p_status                IN VARCHAR2,
    p_error_msg             IN VARCHAR2,
    p_client_ip             IN VARCHAR2
  );

  -- Log System-wide Audit Event (only inserts when FN_IS_AUDIT_ENABLED = 'Y')
  PROCEDURE SP_LOG_SYSTEM_AUDIT(
    p_user_id               IN VARCHAR2,
    p_user_group            IN VARCHAR2,
    p_module_name           IN VARCHAR2,
    p_action_type           IN VARCHAR2,
    p_http_method           IN VARCHAR2,
    p_endpoint_path         IN VARCHAR2,
    p_entity_ref            IN VARCHAR2,
    p_status_code           IN NUMBER,
    p_duration_ms           IN NUMBER,
    p_request_summary       IN VARCHAR2,
    p_client_ip             IN VARCHAR2,
    p_outcome               IN VARCHAR2
  );

END PKG_AUDIT;
/

CREATE OR REPLACE PACKAGE BODY PKG_AUDIT AS

  FUNCTION FN_IS_AUDIT_ENABLED RETURN VARCHAR2 IS
    v_val VARCHAR2(50);
  BEGIN
    SELECT UPPER(TRIM(SYS_PARAM_DESC))
    INTO v_val
    FROM STBL_SYS_PARAM
    WHERE SYS_PARAM_CODE = 'AUDIT_LOG_ENABLED'
      AND ROWNUM = 1;

    IF v_val IN ('Y', 'YES', 'TRUE', '1') THEN
      RETURN 'Y';
    END IF;
    RETURN 'N';
  EXCEPTION
    WHEN NO_DATA_FOUND THEN
      RETURN 'N';
  END FN_IS_AUDIT_ENABLED;

  PROCEDURE SP_LOG_REPORT_AUDIT(
    p_report_code           IN VARCHAR2,
    p_report_name           IN VARCHAR2,
    p_run_by                IN VARCHAR2,
    p_user_group            IN VARCHAR2,
    p_filter_json           IN VARCHAR2,
    p_record_count          IN NUMBER,
    p_execution_ms          IN NUMBER,
    p_status                IN VARCHAR2,
    p_error_msg             IN VARCHAR2,
    p_client_ip             IN VARCHAR2
  ) IS
  BEGIN
    IF FN_IS_AUDIT_ENABLED <> 'Y' THEN
      RETURN;
    END IF;

    INSERT INTO T_REPORT_AUDIT_LOG (
      AUDIT_ID, REPORT_CODE, REPORT_NAME, RUN_BY, USER_GROUP, RUN_ON,
      FILTER_PARAMS_JSON, RECORD_COUNT, EXECUTION_MS, STATUS, ERROR_MESSAGE, CLIENT_IP
    ) VALUES (
      SEQ_REPORT_AUDIT_ID.NEXTVAL,
      SUBSTR(NVL(p_report_code, 'UNKNOWN'), 1, 60),
      SUBSTR(NVL(p_report_name, 'Report'), 1, 150),
      SUBSTR(NVL(p_run_by, 'SYSTEM'), 1, 60),
      SUBSTR(p_user_group, 1, 50),
      SYSDATE,
      SUBSTR(p_filter_json, 1, 1000),
      NVL(p_record_count, 0),
      NVL(p_execution_ms, 0),
      SUBSTR(NVL(p_status, 'SUCCESS'), 1, 20),
      SUBSTR(p_error_msg, 1, 500),
      SUBSTR(p_client_ip, 1, 60)
    );
    COMMIT;
  END SP_LOG_REPORT_AUDIT;

  PROCEDURE SP_LOG_SYSTEM_AUDIT(
    p_user_id               IN VARCHAR2,
    p_user_group            IN VARCHAR2,
    p_module_name           IN VARCHAR2,
    p_action_type           IN VARCHAR2,
    p_http_method           IN VARCHAR2,
    p_endpoint_path         IN VARCHAR2,
    p_entity_ref            IN VARCHAR2,
    p_status_code           IN NUMBER,
    p_duration_ms           IN NUMBER,
    p_request_summary       IN VARCHAR2,
    p_client_ip             IN VARCHAR2,
    p_outcome               IN VARCHAR2
  ) IS
  BEGIN
    IF FN_IS_AUDIT_ENABLED <> 'Y' THEN
      RETURN;
    END IF;

    INSERT INTO T_SYSTEM_AUDIT_LOG (
      AUDIT_ID, EVENT_TIME, USER_ID, USER_GROUP, MODULE_NAME, ACTION_TYPE,
      HTTP_METHOD, ENDPOINT_PATH, ENTITY_REF, STATUS_CODE, DURATION_MS,
      REQUEST_SUMMARY, CLIENT_IP, OUTCOME
    ) VALUES (
      SEQ_SYSTEM_AUDIT_ID.NEXTVAL,
      SYSDATE,
      SUBSTR(NVL(p_user_id, 'ANONYMOUS'), 1, 60),
      SUBSTR(p_user_group, 1, 50),
      SUBSTR(NVL(p_module_name, 'SYSTEM'), 1, 80),
      SUBSTR(NVL(p_action_type, 'ACTION'), 1, 40),
      SUBSTR(NVL(p_http_method, 'GET'), 1, 15),
      SUBSTR(NVL(p_endpoint_path, '/'), 1, 250),
      SUBSTR(p_entity_ref, 1, 120),
      NVL(p_status_code, 200),
      NVL(p_duration_ms, 0),
      SUBSTR(p_request_summary, 1, 1000),
      SUBSTR(p_client_ip, 1, 60),
      SUBSTR(NVL(p_outcome, 'SUCCESS'), 1, 20)
    );
    COMMIT;
  END SP_LOG_SYSTEM_AUDIT;

END PKG_AUDIT;
/
COMMIT;

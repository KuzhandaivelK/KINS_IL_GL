import oracledb from 'oracledb';
import { getConnection, releaseConnection } from '../config/database';

export interface AuditConfig {
  enabled: boolean;
  paramCode: string;
  subParam: string;
  rawValue: string;
  description: string;
  modifiedBy: string | null;
  modifiedAt: string | null;
}

export const auditRepository = {
  /**
   * Read AUDIT_LOG_ENABLED flag directly from STBL_SYS_PARAM
   */
  async getAuditConfig(): Promise<AuditConfig> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const res = await connection.execute<any>(
        `SELECT
           SYS_PARAM_CODE,
           NVL(SYS_PARAM_DESC, 'N') AS SYS_PARAM_DESC,
           SYS_SUB_PARAM,
           CODE_SUB_CODE_DESC,
           SYS_MODIFIED_BY,
           TO_CHAR(SYS_MODIFIED_AT, 'YYYY-MM-DD HH24:MI:SS') AS SYS_MODIFIED_AT
         FROM STBL_SYS_PARAM
         WHERE SYS_PARAM_CODE = 'AUDIT_LOG_ENABLED'
           AND ROWNUM = 1`,
        {},
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );

      if (!res.rows || res.rows.length === 0) {
        return {
          enabled: false,
          paramCode: 'AUDIT_LOG_ENABLED',
          subParam: 'SYSTEM_AUDIT',
          rawValue: 'N',
          description: 'Audit logging parameter not configured in STBL_SYS_PARAM',
          modifiedBy: null,
          modifiedAt: null
        };
      }

      const row = res.rows[0];
      const raw = String(row.SYS_PARAM_DESC || 'N').trim().toUpperCase();
      return {
        enabled: ['Y', 'YES', 'TRUE', '1'].includes(raw),
        paramCode: row.SYS_PARAM_CODE,
        subParam: row.SYS_SUB_PARAM,
        rawValue: raw,
        description: row.CODE_SUB_CODE_DESC || '',
        modifiedBy: row.SYS_MODIFIED_BY || null,
        modifiedAt: row.SYS_MODIFIED_AT || null
      };
    } finally {
      await releaseConnection(connection);
    }
  },

  /**
   * Toggle AUDIT_LOG_ENABLED ('Y' / 'N') in STBL_SYS_PARAM
   */
  async setAuditEnabled(enabled: boolean, user: string): Promise<AuditConfig> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const val = enabled ? 'Y' : 'N';
      await connection.execute(
        `MERGE INTO STBL_SYS_PARAM tgt
         USING (SELECT 'AUDIT_LOG_ENABLED' AS SYS_PARAM_CODE, 'SYSTEM_AUDIT' AS SYS_SUB_PARAM FROM DUAL) src
         ON (tgt.SYS_PARAM_CODE = src.SYS_PARAM_CODE AND tgt.SYS_SUB_PARAM = src.SYS_SUB_PARAM)
         WHEN MATCHED THEN
           UPDATE SET
             SYS_PARAM_DESC = :val,
             SYS_MODIFIED_AT = SYSDATE,
             SYS_MODIFIED_BY = :usr
         WHEN NOT MATCHED THEN
           INSERT (SYS_PARAM_CODE, SYS_PARAM_DESC, SYS_SUB_PARAM, CODE_SUB_CODE_DESC, SYS_CREATED_AT, SYS_CREATED_BY)
           VALUES ('AUDIT_LOG_ENABLED', :val, 'SYSTEM_AUDIT', 'Enable or Disable Report Execution & Full System Audit Logging (Y/N)', SYSDATE, :usr)`,
        { val, usr: user },
        { autoCommit: true }
      );
      return this.getAuditConfig();
    } finally {
      await releaseConnection(connection);
    }
  },

  /**
   * Log a Report Execution event via PKG_AUDIT.SP_LOG_REPORT_AUDIT
   * (PL/SQL checks STBL_SYS_PARAM.AUDIT_LOG_ENABLED = 'Y' before inserting)
   */
  async logReportAudit(entry: {
    reportCode: string;
    reportName: string;
    runBy: string;
    userGroup?: string;
    filters?: any;
    recordCount?: number;
    executionMs?: number;
    status?: 'SUCCESS' | 'FAILED';
    errorMsg?: string;
    clientIp?: string;
  }): Promise<void> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      await connection.execute(
        `BEGIN
           PKG_AUDIT.SP_LOG_REPORT_AUDIT(
             p_report_code  => :rc,
             p_report_name  => :rn,
             p_run_by       => :rb,
             p_user_group   => :ug,
             p_filter_json  => :fj,
             p_record_count => :cnt,
             p_execution_ms => :ms,
             p_status       => :st,
             p_error_msg    => :err,
             p_client_ip    => :ip
           );
         END;`,
        {
          rc: entry.reportCode,
          rn: entry.reportName,
          rb: entry.runBy || 'SYSTEM',
          ug: entry.userGroup || null,
          fj: entry.filters ? JSON.stringify(entry.filters).slice(0, 990) : null,
          cnt: Number(entry.recordCount || 0),
          ms: Number(entry.executionMs || 0),
          st: entry.status || 'SUCCESS',
          err: entry.errorMsg ? String(entry.errorMsg).slice(0, 490) : null,
          ip: entry.clientIp || null
        }
      );
    } catch (e) {
      // Never break business transactions if audit logging fails
      console.error('[Audit] Failed to log report audit:', (e as any)?.message);
    } finally {
      await releaseConnection(connection);
    }
  },

  /**
   * Log a Full System Audit event via PKG_AUDIT.SP_LOG_SYSTEM_AUDIT
   * (PL/SQL checks STBL_SYS_PARAM.AUDIT_LOG_ENABLED = 'Y' before inserting)
   */
  async logSystemAudit(entry: {
    userId: string;
    userGroup?: string;
    moduleName: string;
    actionType: string;
    httpMethod: string;
    endpointPath: string;
    entityRef?: string;
    statusCode: number;
    durationMs: number;
    requestSummary?: string;
    clientIp?: string;
    outcome: 'SUCCESS' | 'FAILED';
  }): Promise<void> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      await connection.execute(
        `BEGIN
           PKG_AUDIT.SP_LOG_SYSTEM_AUDIT(
             p_user_id         => :usr,
             p_user_group      => :ug,
             p_module_name     => :mod,
             p_action_type     => :act,
             p_http_method     => :mth,
             p_endpoint_path   => :ep,
             p_entity_ref      => :ref,
             p_status_code     => :sc,
             p_duration_ms     => :ms,
             p_request_summary => :sum,
             p_client_ip       => :ip,
             p_outcome         => :out
           );
         END;`,
        {
          usr: entry.userId || 'ANONYMOUS',
          ug: entry.userGroup || null,
          mod: entry.moduleName,
          act: entry.actionType,
          mth: entry.httpMethod,
          ep: entry.endpointPath,
          ref: entry.entityRef || null,
          sc: Number(entry.statusCode || 200),
          ms: Number(entry.durationMs || 0),
          sum: entry.requestSummary ? entry.requestSummary.slice(0, 990) : null,
          ip: entry.clientIp || null,
          out: entry.outcome
        }
      );
    } catch (e) {
      console.error('[Audit] Failed to log system audit:', (e as any)?.message);
    } finally {
      await releaseConnection(connection);
    }
  },

  /**
   * List Report Execution Audits (respects STBL_SYS_PARAM.AUDIT_LOG_ENABLED)
   */
  async listReportAudits(filters?: { reportCode?: string; runBy?: string; fromDate?: string; toDate?: string }) {
    const config = await this.getAuditConfig();
    if (!config.enabled) {
      return {
        enabled: false,
        config,
        summary: { totalRuns: 0, uniqueUsers: 0, avgMs: 0, failedRuns: 0 },
        rows: []
      };
    }

    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const binds: Record<string, any> = {};
      let where = `WHERE 1 = 1`;
      if (filters?.reportCode && filters.reportCode !== 'ALL') {
        where += ` AND REPORT_CODE = :rc`;
        binds.rc = filters.reportCode;
      }
      if (filters?.runBy && filters.runBy.trim() !== '') {
        where += ` AND UPPER(RUN_BY) LIKE :rb`;
        binds.rb = `%${filters.runBy.trim().toUpperCase()}%`;
      }
      if (filters?.fromDate) {
        where += ` AND TRUNC(RUN_ON) >= TO_DATE(:fd, 'YYYY-MM-DD')`;
        binds.fd = filters.fromDate;
      }
      if (filters?.toDate) {
        where += ` AND TRUNC(RUN_ON) <= TO_DATE(:td, 'YYYY-MM-DD')`;
        binds.td = filters.toDate;
      }

      const res = await connection.execute<any>(
        `SELECT * FROM (
           SELECT
             AUDIT_ID, REPORT_CODE, REPORT_NAME, RUN_BY, USER_GROUP,
             TO_CHAR(RUN_ON, 'YYYY-MM-DD HH24:MI:SS') AS RUN_ON,
             FILTER_PARAMS_JSON, RECORD_COUNT, EXECUTION_MS,
             STATUS, ERROR_MESSAGE, CLIENT_IP
           FROM T_REPORT_AUDIT_LOG
           ${where}
           ORDER BY AUDIT_ID DESC
         ) WHERE ROWNUM <= 500`,
        binds,
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );

      const rows = res.rows || [];
      const uniqueUsers = new Set(rows.map((r) => r.RUN_BY)).size;
      const avgMs = rows.length > 0 ? Math.round(rows.reduce((s, r) => s + Number(r.EXECUTION_MS || 0), 0) / rows.length) : 0;
      const failedRuns = rows.filter((r) => r.STATUS !== 'SUCCESS').length;

      return {
        enabled: true,
        config,
        summary: { totalRuns: rows.length, uniqueUsers, avgMs, failedRuns },
        rows
      };
    } finally {
      await releaseConnection(connection);
    }
  },

  /**
   * List Full System Audits (respects STBL_SYS_PARAM.AUDIT_LOG_ENABLED)
   */
  async listSystemAudits(filters?: { moduleName?: string; userId?: string; actionType?: string; fromDate?: string; toDate?: string }) {
    const config = await this.getAuditConfig();
    if (!config.enabled) {
      return {
        enabled: false,
        config,
        summary: { totalEvents: 0, uniqueUsers: 0, modulesCount: 0, failedEvents: 0 },
        rows: []
      };
    }

    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const binds: Record<string, any> = {};
      let where = `WHERE 1 = 1`;
      if (filters?.moduleName && filters.moduleName !== 'ALL') {
        where += ` AND MODULE_NAME = :mod`;
        binds.mod = filters.moduleName;
      }
      if (filters?.actionType && filters.actionType !== 'ALL') {
        where += ` AND ACTION_TYPE = :act`;
        binds.act = filters.actionType;
      }
      if (filters?.userId && filters.userId.trim() !== '') {
        where += ` AND UPPER(USER_ID) LIKE :usr`;
        binds.usr = `%${filters.userId.trim().toUpperCase()}%`;
      }
      if (filters?.fromDate) {
        where += ` AND TRUNC(EVENT_TIME) >= TO_DATE(:fd, 'YYYY-MM-DD')`;
        binds.fd = filters.fromDate;
      }
      if (filters?.toDate) {
        where += ` AND TRUNC(EVENT_TIME) <= TO_DATE(:td, 'YYYY-MM-DD')`;
        binds.td = filters.toDate;
      }

      const res = await connection.execute<any>(
        `SELECT * FROM (
           SELECT
             AUDIT_ID,
             TO_CHAR(EVENT_TIME, 'YYYY-MM-DD HH24:MI:SS') AS EVENT_TIME,
             USER_ID, USER_GROUP, MODULE_NAME, ACTION_TYPE,
             HTTP_METHOD, ENDPOINT_PATH, ENTITY_REF, STATUS_CODE,
             DURATION_MS, REQUEST_SUMMARY, CLIENT_IP, OUTCOME
           FROM T_SYSTEM_AUDIT_LOG
           ${where}
           ORDER BY AUDIT_ID DESC
         ) WHERE ROWNUM <= 500`,
        binds,
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );

      const rows = res.rows || [];
      const uniqueUsers = new Set(rows.map((r) => r.USER_ID)).size;
      const modulesCount = new Set(rows.map((r) => r.MODULE_NAME)).size;
      const failedEvents = rows.filter((r) => r.OUTCOME !== 'SUCCESS').length;

      return {
        enabled: true,
        config,
        summary: { totalEvents: rows.length, uniqueUsers, modulesCount, failedEvents },
        rows
      };
    } finally {
      await releaseConnection(connection);
    }
  }
};

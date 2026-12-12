import oracledb from 'oracledb';
import { getConnection, releaseConnection } from '../config/database';

export interface NumberGenSetupRecord {
  SETUP_ID: number;
  ENTITY_CODE: string;
  ENTITY_NAME: string;
  PREFIX: string;
  SUFFIX: string | null;
  SEPARATOR: string | null;
  DATE_FORMAT: 'NONE' | 'YYYY' | 'YYYYMM' | 'YYYYMMDD' | 'YYMM' | 'YYMMDD';
  SEQ_PADDING: number;
  START_SEQ_NO: number;
  LAST_SEQ_NO: number;
  RESET_FREQ: 'NONE' | 'YEARLY' | 'MONTHLY';
  LAST_RESET_KEY: string | null;
  IS_ACTIVE: 'Y' | 'N';
  NEXT_PREVIEW: string | null;
  CREATED_BY: string | null;
  CREATED_ON: string | null;
  MODIFIED_BY: string | null;
  MODIFIED_ON: string | null;
}

const CORE_ENTITIES = new Set(['CUSTOMER', 'PROPOSAL', 'POLICY', 'SURRENDER']);

export const numberGenRepository = {
  /**
   * Lists all configured number generation setups with live next-number preview
   */
  async getAllSetups(): Promise<NumberGenSetupRecord[]> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const res = await connection.execute<NumberGenSetupRecord>(
        `SELECT
           SETUP_ID,
           ENTITY_CODE,
           ENTITY_NAME,
           PREFIX,
           SUFFIX,
           NVL(SEPARATOR, '') AS SEPARATOR,
           DATE_FORMAT,
           SEQ_PADDING,
           START_SEQ_NO,
           LAST_SEQ_NO,
           RESET_FREQ,
           LAST_RESET_KEY,
           IS_ACTIVE,
           PKG_NUMBER_GEN.FN_PREVIEW_NEXT(ENTITY_CODE) AS NEXT_PREVIEW,
           CREATED_BY,
           TO_CHAR(CREATED_ON, 'YYYY-MM-DD HH24:MI:SS') AS CREATED_ON,
           MODIFIED_BY,
           TO_CHAR(MODIFIED_ON, 'YYYY-MM-DD HH24:MI:SS') AS MODIFIED_ON
         FROM MTBL_NUMBER_GEN_SETUP
         ORDER BY
           CASE ENTITY_CODE
             WHEN 'CUSTOMER'  THEN 1
             WHEN 'PROPOSAL'  THEN 2
             WHEN 'POLICY'    THEN 3
             WHEN 'SURRENDER' THEN 4
             ELSE 10
           END,
           ENTITY_CODE ASC`,
        {},
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      return res.rows || [];
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  /**
   * Read-only preview of the next number for an entity (does NOT consume a sequence)
   */
  async previewNextNumber(entityCode: string): Promise<string | null> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const res = await connection.execute<{ NEXT_NO: string | null }>(
        `SELECT PKG_NUMBER_GEN.FN_PREVIEW_NEXT(:entityCode) AS NEXT_NO FROM DUAL`,
        { entityCode: entityCode.trim().toUpperCase() },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      return res.rows?.[0]?.NEXT_NO || null;
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  /**
   * Generates the next GAP-FREE sequential number INSIDE THE CALLER'S TRANSACTION.
   * Uses SELECT ... FOR UPDATE inside PKG_NUMBER_GEN.SP_NEXT_NUMBER so if the
   * caller's transaction rolls back, the sequence number rolls back atomically.
   */
  async generateNextNumber(connection: oracledb.Connection, entityCode: string): Promise<string> {
    const res = await connection.execute<{ generatedNo: string }>(
      `BEGIN
         PKG_NUMBER_GEN.SP_NEXT_NUMBER(
           p_entity_code  => :entityCode,
           p_generated_no => :generatedNo
         );
       END;`,
      {
        entityCode: entityCode.trim().toUpperCase(),
        generatedNo: { dir: oracledb.BIND_OUT, type: oracledb.STRING, maxSize: 120 }
      },
      { autoCommit: false }
    );
    const val = String(res.outBinds?.generatedNo || '').trim();
    if (!val) {
      throw new Error(`Failed to generate sequential number for '${entityCode}'.`);
    }
    return val;
  },

  async createSetup(
    payload: {
      entityCode: string;
      entityName: string;
      prefix: string;
      suffix?: string | null;
      separator?: string | null;
      dateFormat?: string;
      seqPadding?: number;
      startSeqNo?: number;
      lastSeqNo?: number;
      resetFreq?: string;
      isActive?: 'Y' | 'N';
    },
    appUser: string = 'ADMIN'
  ): Promise<NumberGenSetupRecord> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const entityCode = payload.entityCode.trim().toUpperCase().replace(/[^A-Z0-9_]/g, '_');
      const entityName = payload.entityName.trim();
      const prefix = payload.prefix.trim().toUpperCase();
      if (!entityCode) throw new Error('Entity Code is required.');
      if (!entityName) throw new Error('Entity Name is required.');
      if (!prefix) throw new Error('Prefix is required.');

      const dup = await connection.execute<{ CNT: number }>(
        `SELECT COUNT(1) AS CNT FROM MTBL_NUMBER_GEN_SETUP WHERE UPPER(ENTITY_CODE) = :entityCode`,
        { entityCode },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      if (Number(dup.rows?.[0]?.CNT || 0) > 0) {
        throw new Error(`Number Generation Setup for '${entityCode}' already exists.`);
      }

      await connection.execute(
        `INSERT INTO MTBL_NUMBER_GEN_SETUP (
           SETUP_ID, ENTITY_CODE, ENTITY_NAME, PREFIX, SUFFIX, SEPARATOR,
           DATE_FORMAT, SEQ_PADDING, START_SEQ_NO, LAST_SEQ_NO, RESET_FREQ,
           IS_ACTIVE, CREATED_BY, CREATED_ON
         ) VALUES (
           SEQ_NUM_GEN_SETUP_ID.NEXTVAL, :entityCode, :entityName, :prefix, :suffix, :separator,
           :dateFormat, :seqPadding, :startSeqNo, :lastSeqNo, :resetFreq,
           :isActive, :appUser, SYSDATE
         )`,
        {
          entityCode,
          entityName,
          prefix,
          suffix: payload.suffix ? payload.suffix.trim().toUpperCase() : null,
          separator: payload.separator ?? '',
          dateFormat: (payload.dateFormat || 'YYYYMMDD').toUpperCase(),
          seqPadding: Math.max(2, Math.min(10, Number(payload.seqPadding || 4))),
          startSeqNo: Math.max(1, Number(payload.startSeqNo || 1)),
          lastSeqNo: Math.max(0, Number(payload.lastSeqNo ?? 0)),
          resetFreq: (payload.resetFreq || 'NONE').toUpperCase(),
          isActive: payload.isActive === 'N' ? 'N' : 'Y',
          appUser: appUser.slice(0, 40)
        },
        { autoCommit: true }
      );

      const all = await this.getAllSetups();
      return all.find((s) => s.ENTITY_CODE === entityCode)!;
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  async updateSetup(
    entityCode: string,
    payload: {
      entityName?: string;
      prefix?: string;
      suffix?: string | null;
      separator?: string | null;
      dateFormat?: string;
      seqPadding?: number;
      startSeqNo?: number;
      lastSeqNo?: number;
      resetFreq?: string;
      isActive?: 'Y' | 'N';
    },
    appUser: string = 'ADMIN'
  ): Promise<NumberGenSetupRecord> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const code = entityCode.trim().toUpperCase();

      const res = await connection.execute(
        `UPDATE MTBL_NUMBER_GEN_SETUP
            SET ENTITY_NAME  = NVL(:entityName, ENTITY_NAME),
                PREFIX       = NVL(:prefix, PREFIX),
                SUFFIX       = :suffix,
                SEPARATOR    = :separator,
                DATE_FORMAT  = NVL(:dateFormat, DATE_FORMAT),
                SEQ_PADDING  = NVL(:seqPadding, SEQ_PADDING),
                START_SEQ_NO = NVL(:startSeqNo, START_SEQ_NO),
                LAST_SEQ_NO  = NVL(:lastSeqNo, LAST_SEQ_NO),
                RESET_FREQ   = NVL(:resetFreq, RESET_FREQ),
                IS_ACTIVE    = NVL(:isActive, IS_ACTIVE),
                MODIFIED_BY  = :appUser,
                MODIFIED_ON  = SYSDATE
          WHERE UPPER(ENTITY_CODE) = :code`,
        {
          code,
          entityName: payload.entityName ? payload.entityName.trim() : null,
          prefix: payload.prefix ? payload.prefix.trim().toUpperCase() : null,
          suffix: payload.suffix ? payload.suffix.trim().toUpperCase() : null,
          separator: payload.separator ?? '',
          dateFormat: payload.dateFormat ? payload.dateFormat.toUpperCase() : null,
          seqPadding: payload.seqPadding !== undefined ? Math.max(2, Math.min(10, Number(payload.seqPadding))) : null,
          startSeqNo: payload.startSeqNo !== undefined ? Math.max(1, Number(payload.startSeqNo)) : null,
          lastSeqNo: payload.lastSeqNo !== undefined ? Math.max(0, Number(payload.lastSeqNo)) : null,
          resetFreq: payload.resetFreq ? payload.resetFreq.toUpperCase() : null,
          isActive: payload.isActive || null,
          appUser: appUser.slice(0, 40)
        },
        { autoCommit: true }
      );

      if (!res.rowsAffected) {
        throw new Error(`Number Generation Setup '${code}' not found.`);
      }

      const all = await this.getAllSetups();
      return all.find((s) => s.ENTITY_CODE === code)!;
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  async deleteSetup(entityCode: string): Promise<void> {
    const code = entityCode.trim().toUpperCase();
    if (CORE_ENTITIES.has(code)) {
      throw new Error(`Core entity '${code}' cannot be deleted. You can edit its format instead.`);
    }
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const res = await connection.execute(
        `DELETE FROM MTBL_NUMBER_GEN_SETUP WHERE UPPER(ENTITY_CODE) = :code`,
        { code },
        { autoCommit: true }
      );
      if (!res.rowsAffected) {
        throw new Error(`Number Generation Setup '${code}' not found.`);
      }
    } finally {
      if (connection) await releaseConnection(connection);
    }
  }
};

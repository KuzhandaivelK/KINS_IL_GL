import oracledb from 'oracledb';
import { getConnection, releaseConnection } from '../config/database';
import { OracleCustomerRecord, CreateCustomerInput, UpdateCustomerInput, CustomerListItem } from '../types/customer';
import { numberGenRepository } from './numberGenRepository';

const SELECT_CUSTOMER_COLUMNS = `
  CUST_CODE,
  CUST_NAME,
  CUST_SALUTATION,
  CUST_FIRST_NAME,
  CUST_MID_NAME,
  CUST_LAST_NAME,
  TO_CHAR(CUST_DOB, 'YYYY-MM-DD') AS CUST_DOB,
  CUST_GENDER,
  CUST_MARITAL_STATUS,
  CUST_RELIGION,
  CUST_NATIONALITY,
  CUST_FATHER_SPOUSE_NAME,
  CUST_CATEGORY,
  CUST_MOBILE,
  CUST_ALT_PHONE,
  CUST_EMAIL,
  CUST_ADDRESS,
  NVL(CUST_SAME_AS_PERMANENT, 'Y') AS CUST_SAME_AS_PERMANENT,
  CUST_PERM_ADDRESS,
  CUST_CITY,
  CUST_STATE,
  CUST_POSTAL_CODE,
  CUST_COUNTRY,
  CUST_OCCUPATION,
  CUST_EMPLOYER_NAME,
  CUST_ANNUAL_INCOME,
  CUST_SOURCE_OF_FUNDS,
  CUST_BANK_NAME,
  CUST_BANK_ACCOUNT,
  CUST_IFSC_SWIFT,
  KYC_ID_TYPE,
  KYC_ID_NUMBER,
  TO_CHAR(KYC_ID_ISSUE_DATE, 'YYYY-MM-DD') AS KYC_ID_ISSUE_DATE,
  TO_CHAR(KYC_ID_EXPIRY_DATE, 'YYYY-MM-DD') AS KYC_ID_EXPIRY_DATE,
  KYC_TAX_ID,
  NVL(KYC_STATUS, 'PENDING') AS KYC_STATUS,
  KYC_VERIFIED_BY,
  TO_CHAR(KYC_VERIFIED_AT, 'YYYY-MM-DD HH24:MI:SS') AS KYC_VERIFIED_AT,
  NVL(KYC_PEP_FLAG, 'N') AS KYC_PEP_FLAG,
  NVL(KYC_RISK_RATING, 'LOW') AS KYC_RISK_RATING,
  KYC_DOC_FILENAME,
  KYC_DOC_PATH,
  KYC_REMARKS,
  NVL(CUST_STATUS, 'Y') AS CUST_STATUS,
  CUST_CREATED_AT,
  CUST_CREATED_BY,
  CUST_MODIFIED_AT,
  CUST_MODIFIED_BY
`;

function mapRowToCustomer(row: any): CustomerListItem {
  const kycStatusRaw = String(row.KYC_STATUS || 'PENDING').toUpperCase();
  const kycStatus = (['PENDING', 'VERIFIED', 'REJECTED', 'EXPIRED'].includes(kycStatusRaw)
    ? kycStatusRaw
    : 'PENDING') as CustomerListItem['kycStatus'];

  const riskRaw = String(row.KYC_RISK_RATING || 'LOW').toUpperCase();
  const kycRiskRating = (['LOW', 'MEDIUM', 'HIGH'].includes(riskRaw)
    ? riskRaw
    : 'LOW') as 'LOW' | 'MEDIUM' | 'HIGH';

  return {
    customerId: row.CUST_CODE,
    customerName: row.CUST_NAME || row.CUST_CODE,
    salutation: row.CUST_SALUTATION || null,
    firstName: row.CUST_FIRST_NAME || null,
    middleName: row.CUST_MID_NAME || null,
    lastName: row.CUST_LAST_NAME || null,
    dob: row.CUST_DOB || null,
    gender: row.CUST_GENDER || null,
    maritalStatus: row.CUST_MARITAL_STATUS || null,
    religion: row.CUST_RELIGION || null,
    nationality: row.CUST_NATIONALITY || null,
    fatherSpouseName: row.CUST_FATHER_SPOUSE_NAME || null,
    customerType: row.CUST_CATEGORY || null,
    phone: row.CUST_MOBILE ? String(row.CUST_MOBILE) : null,
    altPhone: row.CUST_ALT_PHONE || null,
    email: row.CUST_EMAIL || null,
    address: row.CUST_ADDRESS || null,
    sameAsPermanent: row.CUST_SAME_AS_PERMANENT === 'N' ? 'N' : 'Y',
    permAddress: row.CUST_PERM_ADDRESS || null,
    city: row.CUST_CITY || null,
    state: row.CUST_STATE || null,
    postalCode: row.CUST_POSTAL_CODE || null,
    country: row.CUST_COUNTRY || null,
    occupation: row.CUST_OCCUPATION || null,
    employerName: row.CUST_EMPLOYER_NAME || null,
    annualIncome: row.CUST_ANNUAL_INCOME !== null && row.CUST_ANNUAL_INCOME !== undefined ? Number(row.CUST_ANNUAL_INCOME) : null,
    sourceOfFunds: row.CUST_SOURCE_OF_FUNDS || null,
    bankName: row.CUST_BANK_NAME || null,
    bankAccount: row.CUST_BANK_ACCOUNT || null,
    ifscSwift: row.CUST_IFSC_SWIFT || null,
    kycIdType: row.KYC_ID_TYPE || null,
    kycIdNumber: row.KYC_ID_NUMBER || null,
    kycIdIssueDate: row.KYC_ID_ISSUE_DATE || null,
    kycIdExpiryDate: row.KYC_ID_EXPIRY_DATE || null,
    kycTaxId: row.KYC_TAX_ID || null,
    kycStatus,
    kycVerifiedBy: row.KYC_VERIFIED_BY || null,
    kycVerifiedAt: row.KYC_VERIFIED_AT || null,
    kycPepFlag: row.KYC_PEP_FLAG === 'Y' ? 'Y' : 'N',
    kycRiskRating,
    kycDocFilename: row.KYC_DOC_FILENAME || null,
    kycDocPath: row.KYC_DOC_PATH || null,
    kycRemarks: row.KYC_REMARKS || null,
    status: (row.CUST_STATUS === 'N' ? 'N' : 'Y') as 'Y' | 'N',
    createdAt: row.CUST_CREATED_AT || null,
    createdBy: row.CUST_CREATED_BY || null,
    modifiedAt: row.CUST_MODIFIED_AT || null,
    modifiedBy: row.CUST_MODIFIED_BY || null
  };
}

export class CustomerRepository {
  /**
   * Retrieves all customers with optional search & KYC status filters.
   */
  async findAll(search?: string, kycStatus?: string): Promise<CustomerListItem[]> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();

      let sql = `SELECT ${SELECT_CUSTOMER_COLUMNS} FROM MTBL_CUSTOMER WHERE 1=1`;
      const binds: Record<string, any> = {};

      if (search && search.trim()) {
        sql += ` AND (
          LOWER(CUST_CODE) LIKE :search
          OR LOWER(CUST_NAME) LIKE :search
          OR LOWER(NVL(CUST_EMAIL, '')) LIKE :search
          OR LOWER(NVL(CUST_MOBILE, '')) LIKE :search
          OR LOWER(NVL(KYC_ID_NUMBER, '')) LIKE :search
        )`;
        binds.search = `%${search.trim().toLowerCase()}%`;
      }

      if (kycStatus && kycStatus !== 'ALL') {
        sql += ` AND NVL(KYC_STATUS, 'PENDING') = :kycStatus`;
        binds.kycStatus = kycStatus.toUpperCase();
      }

      sql += ` ORDER BY NVL(CUST_MODIFIED_AT, CUST_CREATED_AT) DESC NULLS LAST, CUST_CODE ASC`;

      const result = await connection.execute<any>(sql, binds, {
        outFormat: oracledb.OUT_FORMAT_OBJECT
      });

      return (result.rows || []).map(mapRowToCustomer);
    } finally {
      await releaseConnection(connection);
    }
  }

  /**
   * Finds raw customer row by CUST_CODE
   */
  async findByCustomerId(customerId: string): Promise<OracleCustomerRecord | null> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const sql = `SELECT ${SELECT_CUSTOMER_COLUMNS} FROM MTBL_CUSTOMER WHERE CUST_CODE = :customerId`;
      const result = await connection.execute<OracleCustomerRecord>(
        sql,
        { customerId },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      return result.rows && result.rows.length > 0 ? result.rows[0] : null;
    } finally {
      await releaseConnection(connection);
    }
  }

  /**
   * Finds mapped customer DTO by CUST_CODE
   */
  async findMappedByCustomerId(customerId: string): Promise<CustomerListItem | null> {
    const row = await this.findByCustomerId(customerId);
    return row ? mapRowToCustomer(row) : null;
  }

  /**
   * Creates a new comprehensive customer record in MTBL_CUSTOMER
   */
  async create(input: CreateCustomerInput): Promise<CustomerListItem> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const isVerified = input.kycStatus === 'VERIFIED';

      const requestedId = String(input.customerId || '').trim().toUpperCase();
      const resolvedCustomerId =
        !requestedId || requestedId === 'AUTO'
          ? await numberGenRepository.generateNextNumber(connection, 'CUSTOMER')
          : requestedId;

      const sql = `
        INSERT INTO MTBL_CUSTOMER (
          CUST_CODE, CUST_NAME, CUST_SALUTATION, CUST_FIRST_NAME, CUST_MID_NAME, CUST_LAST_NAME,
          CUST_DOB, CUST_GENDER, CUST_MARITAL_STATUS, CUST_RELIGION, CUST_NATIONALITY, CUST_FATHER_SPOUSE_NAME,
          CUST_CATEGORY, CUST_MOBILE, CUST_ALT_PHONE, CUST_EMAIL,
          CUST_ADDRESS, CUST_SAME_AS_PERMANENT, CUST_PERM_ADDRESS, CUST_CITY, CUST_STATE, CUST_POSTAL_CODE, CUST_COUNTRY,
          CUST_OCCUPATION, CUST_EMPLOYER_NAME, CUST_ANNUAL_INCOME, CUST_SOURCE_OF_FUNDS,
          CUST_BANK_NAME, CUST_BANK_ACCOUNT, CUST_IFSC_SWIFT,
          KYC_ID_TYPE, KYC_ID_NUMBER, KYC_ID_ISSUE_DATE, KYC_ID_EXPIRY_DATE, KYC_TAX_ID,
          KYC_STATUS, KYC_VERIFIED_BY, KYC_VERIFIED_AT, KYC_PEP_FLAG, KYC_RISK_RATING,
          KYC_DOC_FILENAME, KYC_DOC_PATH, KYC_OCR_RAW_TEXT, KYC_REMARKS,
          CUST_STATUS, CUST_CREATED_AT, CUST_CREATED_BY
        ) VALUES (
          :customerId, :customerName, :salutation, :firstName, :middleName, :lastName,
          CASE WHEN :dob IS NOT NULL THEN TO_DATE(:dob, 'YYYY-MM-DD') ELSE NULL END,
          :gender, :maritalStatus, :religion, :nationality, :fatherSpouseName,
          :customerType, :phone, :altPhone, :email,
          :address, :sameAsPermanent, :permAddress, :city, :state, :postalCode, :country,
          :occupation, :employerName, :annualIncome, :sourceOfFunds,
          :bankName, :bankAccount, :ifscSwift,
          :kycIdType, :kycIdNumber,
          CASE WHEN :kycIdIssueDate IS NOT NULL THEN TO_DATE(:kycIdIssueDate, 'YYYY-MM-DD') ELSE NULL END,
          CASE WHEN :kycIdExpiryDate IS NOT NULL THEN TO_DATE(:kycIdExpiryDate, 'YYYY-MM-DD') ELSE NULL END,
          :kycTaxId,
          :kycStatus,
          CASE WHEN :isVerified = 1 THEN :createdBy ELSE NULL END,
          CASE WHEN :isVerified = 1 THEN SYSDATE ELSE NULL END,
          :kycPepFlag, :kycRiskRating,
          :kycDocFilename, :kycDocPath, :kycOcrRawText, :kycRemarks,
          :status, SYSDATE, :createdBy
        )
      `;

      await connection.execute(
        sql,
        {
          customerId: resolvedCustomerId,
          customerName: input.customerName,
          salutation: input.salutation || null,
          firstName: input.firstName || null,
          middleName: input.middleName || null,
          lastName: input.lastName || null,
          dob: input.dob ? String(input.dob).slice(0, 10) : null,
          gender: input.gender ? String(input.gender).slice(0, 1).toUpperCase() : null,
          maritalStatus: input.maritalStatus ? String(input.maritalStatus).slice(0, 1).toUpperCase() : null,
          religion: input.religion || null,
          nationality: input.nationality || null,
          fatherSpouseName: input.fatherSpouseName || null,
          customerType: input.customerType || 'INDIVIDUAL',
          phone: input.phone || null,
          altPhone: input.altPhone || null,
          email: input.email || null,
          address: input.address || null,
          sameAsPermanent: input.sameAsPermanent === 'N' ? 'N' : 'Y',
          permAddress: input.sameAsPermanent === 'N' ? (input.permAddress || null) : (input.address || null),
          city: input.city || null,
          state: input.state || null,
          postalCode: input.postalCode || null,
          country: input.country || null,
          occupation: input.occupation || null,
          employerName: input.employerName || null,
          annualIncome: input.annualIncome !== undefined && input.annualIncome !== null && !Number.isNaN(Number(input.annualIncome))
            ? Number(input.annualIncome)
            : null,
          sourceOfFunds: input.sourceOfFunds || null,
          bankName: input.bankName || null,
          bankAccount: input.bankAccount || null,
          ifscSwift: input.ifscSwift || null,
          kycIdType: input.kycIdType || null,
          kycIdNumber: input.kycIdNumber || null,
          kycIdIssueDate: input.kycIdIssueDate ? String(input.kycIdIssueDate).slice(0, 10) : null,
          kycIdExpiryDate: input.kycIdExpiryDate ? String(input.kycIdExpiryDate).slice(0, 10) : null,
          kycTaxId: input.kycTaxId || null,
          kycStatus: input.kycStatus || 'PENDING',
          isVerified: isVerified ? 1 : 0,
          kycPepFlag: input.kycPepFlag === 'Y' ? 'Y' : 'N',
          kycRiskRating: input.kycRiskRating || 'LOW',
          kycDocFilename: input.kycDocFilename || null,
          kycDocPath: input.kycDocPath || null,
          kycOcrRawText: input.kycOcrRawText || null,
          kycRemarks: input.kycRemarks || null,
          status: input.status || 'Y',
          createdBy: input.createdBy || 'admin'
        },
        { autoCommit: false }
      );

      await connection.commit();
      const created = await this.findMappedByCustomerId(resolvedCustomerId);
      if (!created) throw new Error('Customer created but could not be reloaded');
      return created;
    } catch (err) {
      if (connection) {
        try { await connection.rollback(); } catch { /* ignore */ }
      }
      throw err;
    } finally {
      await releaseConnection(connection);
    }
  }

  /**
   * Updates an existing customer in MTBL_CUSTOMER
   */
  async update(customerId: string, input: UpdateCustomerInput): Promise<CustomerListItem> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();

      const setClauses: string[] = ['CUST_MODIFIED_AT = SYSDATE', 'CUST_MODIFIED_BY = :modifiedBy'];
      const binds: Record<string, any> = {
        customerId,
        modifiedBy: input.modifiedBy || 'admin'
      };

      const addField = (prop: keyof UpdateCustomerInput, col: string, transform?: (v: any) => any) => {
        if (input[prop] !== undefined) {
          const val = transform ? transform(input[prop]) : input[prop];
          setClauses.push(`${col} = :${String(prop)}`);
          binds[String(prop)] = val === '' ? null : val;
        }
      };

      const addDateField = (prop: keyof UpdateCustomerInput, col: string) => {
        if (input[prop] !== undefined) {
          const raw = input[prop] ? String(input[prop]).slice(0, 10) : null;
          setClauses.push(`${col} = CASE WHEN :${String(prop)} IS NOT NULL THEN TO_DATE(:${String(prop)}, 'YYYY-MM-DD') ELSE NULL END`);
          binds[String(prop)] = raw || null;
        }
      };

      addField('customerName', 'CUST_NAME');
      addField('salutation', 'CUST_SALUTATION');
      addField('firstName', 'CUST_FIRST_NAME');
      addField('middleName', 'CUST_MID_NAME');
      addField('lastName', 'CUST_LAST_NAME');
      addDateField('dob', 'CUST_DOB');
      addField('gender', 'CUST_GENDER', (v) => (v ? String(v).slice(0, 1).toUpperCase() : null));
      addField('maritalStatus', 'CUST_MARITAL_STATUS', (v) => (v ? String(v).slice(0, 1).toUpperCase() : null));
      addField('religion', 'CUST_RELIGION');
      addField('nationality', 'CUST_NATIONALITY');
      addField('fatherSpouseName', 'CUST_FATHER_SPOUSE_NAME');
      addField('customerType', 'CUST_CATEGORY');
      addField('phone', 'CUST_MOBILE');
      addField('altPhone', 'CUST_ALT_PHONE');
      addField('email', 'CUST_EMAIL');
      addField('address', 'CUST_ADDRESS');
      addField('sameAsPermanent', 'CUST_SAME_AS_PERMANENT');
      addField('permAddress', 'CUST_PERM_ADDRESS');
      addField('city', 'CUST_CITY');
      addField('state', 'CUST_STATE');
      addField('postalCode', 'CUST_POSTAL_CODE');
      addField('country', 'CUST_COUNTRY');
      addField('occupation', 'CUST_OCCUPATION');
      addField('employerName', 'CUST_EMPLOYER_NAME');
      addField('annualIncome', 'CUST_ANNUAL_INCOME', (v) => (v === null || v === '' ? null : Number(v)));
      addField('sourceOfFunds', 'CUST_SOURCE_OF_FUNDS');
      addField('bankName', 'CUST_BANK_NAME');
      addField('bankAccount', 'CUST_BANK_ACCOUNT');
      addField('ifscSwift', 'CUST_IFSC_SWIFT');
      addField('kycIdType', 'KYC_ID_TYPE');
      addField('kycIdNumber', 'KYC_ID_NUMBER');
      addDateField('kycIdIssueDate', 'KYC_ID_ISSUE_DATE');
      addDateField('kycIdExpiryDate', 'KYC_ID_EXPIRY_DATE');
      addField('kycTaxId', 'KYC_TAX_ID');
      addField('kycStatus', 'KYC_STATUS');
      if (input.kycStatus === 'VERIFIED') {
        setClauses.push('KYC_VERIFIED_BY = :modifiedBy', 'KYC_VERIFIED_AT = SYSDATE');
      }
      addField('kycPepFlag', 'KYC_PEP_FLAG');
      addField('kycRiskRating', 'KYC_RISK_RATING');
      addField('kycDocFilename', 'KYC_DOC_FILENAME');
      addField('kycDocPath', 'KYC_DOC_PATH');
      addField('kycOcrRawText', 'KYC_OCR_RAW_TEXT');
      addField('kycRemarks', 'KYC_REMARKS');
      addField('status', 'CUST_STATUS');

      const sql = `
        UPDATE MTBL_CUSTOMER
        SET ${setClauses.join(', ')}
        WHERE CUST_CODE = :customerId
      `;

      await connection.execute(sql, binds, { autoCommit: true });

      const updated = await this.findMappedByCustomerId(customerId);
      if (!updated) {
        throw new Error(`Customer '${customerId}' not found after update`);
      }
      return updated;
    } finally {
      await releaseConnection(connection);
    }
  }

  /**
   * Fetches assured information for Proposal Entry via DB Procedure SP_GET_CUSTOMER_FOR_PROPOSAL
   */
  async fetchCustomerForProposal(customerCode: string): Promise<{
    customerCode: string;
    fullName: string;
    dob: string | null;
    age: number;
    gender: 'M' | 'F' | 'O';
    occupation: string | null;
    annualIncome: number;
    idType: string;
    idNo: string | null;
    mobile: string | null;
    email: string | null;
    address: string | null;
    kycStatus: string;
  } | null> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const res = await connection.execute<any>(
        `BEGIN
           SP_GET_CUSTOMER_FOR_PROPOSAL(
             p_cust_code  => :custCode,
             p_found      => :found,
             p_full_name  => :fullName,
             p_dob        => :dob,
             p_age        => :age,
             p_gender     => :gender,
             p_occupation => :occupation,
             p_ann_income => :annIncome,
             p_id_type    => :idType,
             p_id_no      => :idNo,
             p_mobile     => :mobile,
             p_email      => :email,
             p_address    => :address,
             p_kyc_status => :kycStatus
           );
         END;`,
        {
          custCode: customerCode.trim().toUpperCase(),
          found: { dir: oracledb.BIND_OUT, type: oracledb.STRING, maxSize: 4 },
          fullName: { dir: oracledb.BIND_OUT, type: oracledb.STRING, maxSize: 220 },
          dob: { dir: oracledb.BIND_OUT, type: oracledb.STRING, maxSize: 20 },
          age: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
          gender: { dir: oracledb.BIND_OUT, type: oracledb.STRING, maxSize: 4 },
          occupation: { dir: oracledb.BIND_OUT, type: oracledb.STRING, maxSize: 120 },
          annIncome: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
          idType: { dir: oracledb.BIND_OUT, type: oracledb.STRING, maxSize: 40 },
          idNo: { dir: oracledb.BIND_OUT, type: oracledb.STRING, maxSize: 80 },
          mobile: { dir: oracledb.BIND_OUT, type: oracledb.STRING, maxSize: 40 },
          email: { dir: oracledb.BIND_OUT, type: oracledb.STRING, maxSize: 200 },
          address: { dir: oracledb.BIND_OUT, type: oracledb.STRING, maxSize: 800 },
          kycStatus: { dir: oracledb.BIND_OUT, type: oracledb.STRING, maxSize: 40 }
        }
      );

      const out = res.outBinds || {};
      if (out.found !== 'Y') return null;

      const rawGender = String(out.gender || 'M').toUpperCase();
      const gender = (rawGender === 'F' || rawGender === 'O' ? rawGender : 'M') as 'M' | 'F' | 'O';

      return {
        customerCode: customerCode.trim().toUpperCase(),
        fullName: out.fullName || '',
        dob: out.dob || null,
        age: Number(out.age || 30),
        gender,
        occupation: out.occupation || null,
        annualIncome: Number(out.annIncome || 0),
        idType: out.idType || 'NATIONAL_ID',
        idNo: out.idNo || null,
        mobile: out.mobile || null,
        email: out.email || null,
        address: out.address || null,
        kycStatus: out.kycStatus || 'PENDING'
      };
    } finally {
      await releaseConnection(connection);
    }
  }

  /**
   * Deletes a customer from MTBL_CUSTOMER
   */
  async delete(customerId: string): Promise<boolean> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const sql = `DELETE FROM MTBL_CUSTOMER WHERE CUST_CODE = :customerId`;
      const result = await connection.execute(sql, { customerId }, { autoCommit: true });
      return (result.rowsAffected || 0) > 0;
    } finally {
      await releaseConnection(connection);
    }
  }
}

export const customerRepository = new CustomerRepository();

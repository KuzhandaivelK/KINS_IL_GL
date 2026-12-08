import { Request, Response } from 'express';
import { getCachedCurrencyCode } from '../config/currency';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import * as XLSX from 'xlsx';
import { portalPhase2Repository } from '../repositories/portalPhase2Repository';
import { portalRepository } from '../repositories/portalRepository';
import { proposalRepository } from '../repositories/proposalRepository';

const PORTAL_DOCS_DIR = path.resolve(process.cwd(), 'uploads', 'portal_docs');
if (!fs.existsSync(PORTAL_DOCS_DIR)) {
  fs.mkdirSync(PORTAL_DOCS_DIR, { recursive: true });
}

function normalizeDateCell(val: any): string {
  if (typeof val === 'number' && val > 15000 && val < 90000) {
    const d = new Date(Math.floor(val - 25569) * 86400 * 1000);
    if (!isNaN(d.getTime())) return d.toISOString().slice(0, 10);
  }
  const s = String(val || '').trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const parsed = new Date(s);
  if (s && !isNaN(parsed.getTime())) return parsed.toISOString().slice(0, 10);
  return '1990-01-01';
}

export const portalPhase2Controller = {
  // =========================================================================
  // 1. B2C PRODUCT COMPARISON (MULTI-PRODUCT PKG_TARIFF ENGINE)
  // =========================================================================

  async b2cCompareProducts(req: Request, res: Response) {
    try {
      const { prodCodes, age, term, gender, sumAssured, payFreq } = req.body;
      const codes: string[] = Array.isArray(prodCodes) ? prodCodes.slice(0, 4) : [];
      if (codes.length === 0) {
        return res.status(400).json({ success: false, message: 'Select at least one product to compare.' });
      }
      const catalog = await portalRepository.getPublicProductCatalogue();
      const comparisons = [];
      for (const code of codes) {
        const prod = catalog.find((p: any) => p.PROD_CODE === code);
        try {
          const calc = await proposalRepository.calculateTariff({
            prodCode: code,
            age: Number(age || 32),
            term: Number(term || 20),
            gender: (gender || 'M') as any,
            sumAssured: Number(sumAssured || 250000),
            payFreq: (payFreq || 'ANNUAL') as any
          });
          comparisons.push({
            prodCode: code,
            prodName: prod?.PROD_NAME || code,
            available: true,
            baseRate: calc.tariffRate,
            ratePer: calc.ratePer,
            basicPremium: calc.basicPremium,
            netAnnualPremium: calc.netAnnualPremium,
            installmentPremium: calc.installmentPremium,
            totalPayable: calc.totalPayable,
            modalFactor: calc.modalFactor
          });
        } catch (err: any) {
          comparisons.push({
            prodCode: code,
            prodName: prod?.PROD_NAME || code,
            available: false,
            error: err.message
          });
        }
      }
      return res.status(200).json({ success: true, data: comparisons });
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message || 'Product comparison failed' });
    }
  },

  // =========================================================================
  // 2. B2C PROPOSALS, POLICY SCHEDULE DETAIL & ONLINE CHECKOUT
  // =========================================================================

  async b2cGetProposals(req: Request, res: Response) {
    try {
      const pu = req.portalUser!;
      const list = await portalPhase2Repository.getB2CProposals(pu.custAuthId!, pu.email || '');
      return res.status(200).json({ success: true, count: list.length, data: list });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message || 'Failed to load proposals' });
    }
  },

  async b2cSubmitProposal(req: Request, res: Response) {
    try {
      const pu = req.portalUser!;
      const profile = await portalRepository.getB2CProfileById(pu.custAuthId!);
      const body = req.body;

      const dob = body.dob || profile?.DOB || '1992-01-01';
      const age = Number(body.age || Math.max(18, new Date().getFullYear() - new Date(dob).getFullYear()));

      const formData = {
        info: {
          PROP_PROD_CODE: String(body.prodCode || ''),
          PROP_PLAN_TYPE: String(body.planType || 'TERM'),
          PROP_TERM: Number(body.term || 20),
          PROP_PREM_PAY_TERM: Number(body.premPayTerm || body.term || 20),
          PROP_SUM_ASSURED: Number(body.sumAssured || 250000),
          PROP_PAY_FREQ: String(body.payFreq || 'ANNUAL'),
          PROP_MOP: String(body.mop || 'Y')
        },
        assured: {
          PAS_NAME: String(body.fullName || profile?.FULL_NAME || pu.userName),
          PAS_DOB: dob,
          PAS_AGE: age,
          PAS_GENDER: (body.gender || profile?.GENDER || 'M') as 'M' | 'F' | 'O',
          PAS_OCCUPATION: String(body.occupation || 'Salaried'),
          PAS_ANN_INCOME: Number(body.annualIncome || 60000),
          PAS_ID_TYPE: 'NATIONAL_ID',
          PAS_ID_NO: body.nationalId || profile?.NATIONAL_ID || null,
          PAS_MOBILE: body.mobile || profile?.MOBILE || null,
          PAS_EMAIL: pu.email || profile?.EMAIL || null,
          PAS_ADDRESS: body.address || profile?.ADDRESS || null,
          PAS_SMOKER_YN: (body.smokerYn === 'Y' ? 'Y' : 'N') as 'Y' | 'N',
          PAS_HIV_YN: (body.hivYn === 'Y' ? 'Y' : 'N') as 'Y' | 'N',
          PAS_HEIGHT_CM: Number(body.heightCm || 172),
          PAS_WEIGHT_KG: Number(body.weightKg || 72),
          PAS_MEDICAL_HISTORY: String(body.medicalHistory || 'Declared healthy via B2C Online Medical Questionnaire')
        },
        riders: [],
        discLoads: [],
        beneficiaries: body.nomineeName
          ? [
              {
                PBEN_NAME: String(body.nomineeName),
                PBEN_RELATION: String(body.nomineeRelation || 'SPOUSE'),
                PBEN_SHARE_PCT: 100,
                PBEN_CONTACT: body.nomineeContact || null
              }
            ]
          : [],
        exclusions: []
      };

      const created = await portalPhase2Repository.createPortalProposal(
        'B2C',
        { custAuthId: pu.custAuthId, userId: pu.email || pu.userId },
        formData
      );
      return res.status(201).json({
        success: true,
        message: `Online Proposal ${created.info.PROP_NO} submitted! You can now pay the First Premium via Online Checkout.`,
        data: created
      });
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message || 'Online proposal submission failed' });
    }
  },

  async b2cGetPolicyDetail(req: Request, res: Response) {
    try {
      const pu = req.portalUser!;
      const detail = await portalPhase2Repository.getB2CPolicyDetail(pu.custAuthId!, pu.email || '', req.params.polNo);
      return res.status(200).json({ success: true, data: detail });
    } catch (err: any) {
      return res.status(403).json({ success: false, message: err.message || 'Access denied or policy not found' });
    }
  },

  async b2cPaymentCheckout(req: Request, res: Response) {
    try {
      const pu = req.portalUser!;
      const { purpose, propNo, polNo, paymentMethod, cardLast4 } = req.body;
      const result = await portalPhase2Repository.processOnlinePaymentCheckout({
        portalType: 'B2C',
        custAuthId: pu.custAuthId,
        purpose: purpose === 'FPR' ? 'FPR' : 'RPR',
        propNo,
        polNo,
        paymentMethod: paymentMethod || 'CARD',
        cardLast4,
        userId: pu.email || pu.userId
      });
      return res.status(201).json({
        success: true,
        message: `Payment authorized (${result.gatewayRef})! Receipt ${result.receiptNo} & GL Voucher ${result.voucherNo} generated.`,
        data: result
      });
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message || 'Online payment failed' });
    }
  },

  async b2cGetPayments(req: Request, res: Response) {
    try {
      const list = await portalPhase2Repository.getPortalPayments({ custAuthId: req.portalUser!.custAuthId });
      return res.status(200).json({ success: true, count: list.length, data: list });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message || 'Failed to load payment transactions' });
    }
  },

  // =========================================================================
  // 3. B2C ULIP FUND VALUE & SWITCHING
  // =========================================================================

  async b2cGetUlipFunds(req: Request, res: Response) {
    try {
      const pu = req.portalUser!;
      const data = await portalPhase2Repository.getUlipFundsAndHoldings(pu.custAuthId!, pu.email || '');
      return res.status(200).json({ success: true, data });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message || 'Failed to load ULIP fund data' });
    }
  },

  async b2cSwitchUlipFund(req: Request, res: Response) {
    try {
      const pu = req.portalUser!;
      const { polNo, fromFundCode, toFundCode, switchPct } = req.body;
      const result = await portalPhase2Repository.executeUlipFundSwitch({
        custAuthId: pu.custAuthId!,
        email: pu.email || pu.userId,
        polNo: String(polNo || ''),
        fromFundCode: String(fromFundCode || ''),
        toFundCode: String(toFundCode || ''),
        switchPct: Number(switchPct || 0)
      });
      return res.status(201).json({
        success: true,
        message: `ULIP Fund Switch ${result.switchNo} executed! Switched ${getCachedCurrencyCode()} ${result.switchAmount.toLocaleString()} (${result.unitsSold} units of ${result.fromFundCode} → ${result.unitsBought} units of ${result.toFundCode}).`,
        data: result
      });
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message || 'Fund switch failed' });
    }
  },

  // =========================================================================
  // 4. B2C & B2B CLAIMS INTIMATION & DOCUMENT MANAGEMENT
  // =========================================================================

  async intimateClaim(req: Request, res: Response) {
    try {
      const pu = req.portalUser!;
      const created = await portalPhase2Repository.intimatePortalClaim(
        pu.portalType === 'B2B' ? 'B2B' : 'B2C',
        { custAuthId: pu.custAuthId, orgId: pu.orgId, email: pu.email, userId: pu.userId },
        req.body
      );
      return res.status(201).json({
        success: true,
        message: `Claim ${created.master.CLAIM_NO} intimated successfully and routed to Claims Adjudication.`,
        data: created
      });
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message || 'Claim intimation failed' });
    }
  },

  async uploadPortalDocument(req: Request, res: Response) {
    try {
      const pu = req.portalUser!;
      const file = (req as any).file as Express.Multer.File | undefined;
      if (!file || !file.buffer) {
        return res.status(400).json({ success: false, message: 'Please attach a document file.' });
      }
      const ext = path.extname(file.originalname || '') || '.bin';
      const storedName = `${pu.portalType}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}${ext}`;
      fs.writeFileSync(path.join(PORTAL_DOCS_DIR, storedName), file.buffer);

      const saved = await portalPhase2Repository.savePortalDocument({
        portalType: pu.portalType,
        custAuthId: pu.custAuthId,
        orgId: pu.orgId,
        refType: String(req.body.refType || 'KYC'),
        refNo: req.body.refNo ? String(req.body.refNo) : undefined,
        docType: String(req.body.docType || 'ID_PROOF'),
        fileName: file.originalname,
        storedName,
        mimeType: file.mimetype,
        fileSize: file.size,
        remarks: req.body.remarks ? String(req.body.remarks) : undefined,
        createdBy: pu.email || pu.userId
      });
      return res.status(201).json({
        success: true,
        message: `Document ${saved.DOC_NO} (${saved.FILE_NAME}) uploaded securely.`,
        data: saved
      });
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message || 'Document upload failed' });
    }
  },

  async getPortalDocuments(req: Request, res: Response) {
    try {
      const pu = req.portalUser!;
      const docs = await portalPhase2Repository.getPortalDocuments(
        pu.portalType === 'B2B' ? { orgId: pu.orgId } : { custAuthId: pu.custAuthId }
      );
      return res.status(200).json({ success: true, count: docs.length, data: docs });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message || 'Failed to list documents' });
    }
  },

  async downloadPortalDocument(req: Request, res: Response) {
    try {
      const pu = req.portalUser!;
      const docId = Number(req.params.docId);
      const doc = await portalPhase2Repository.getPortalDocumentById(docId);
      if (!doc) return res.status(404).json({ success: false, message: 'Document not found.' });

      if (pu.portalType === 'B2C' && Number(doc.CUST_AUTH_ID) !== Number(pu.custAuthId)) {
        return res.status(403).json({ success: false, message: 'Access denied to this document.' });
      }
      if (pu.portalType === 'B2B' && Number(doc.ORG_ID) !== Number(pu.orgId)) {
        return res.status(403).json({ success: false, message: 'Access denied to this document.' });
      }

      const filePath = path.join(PORTAL_DOCS_DIR, doc.STORED_NAME);
      if (!fs.existsSync(filePath)) {
        return res.status(404).json({ success: false, message: 'Stored file not found on disk.' });
      }
      res.setHeader('Content-Type', doc.MIME_TYPE || 'application/octet-stream');
      res.setHeader('Content-Disposition', `attachment; filename="${doc.FILE_NAME}"`);
      return res.sendFile(filePath);
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message || 'Download failed' });
    }
  },

  // =========================================================================
  // 5. B2B PRODUCTS, PARTNER QUOTES/PROPOSALS, BULK GROUP UPLOAD & REPORTS
  // =========================================================================

  async b2bGetProducts(req: Request, res: Response) {
    try {
      const list = await portalPhase2Repository.getB2BAuthorizedProducts(req.portalUser!.orgId!);
      return res.status(200).json({ success: true, count: list.length, data: list });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message || 'Failed to load partner products' });
    }
  },

  async b2bCalculatePremium(req: Request, res: Response) {
    try {
      const { prodCode, age, term, gender, sumAssured, payFreq } = req.body;
      const calc = await proposalRepository.calculateTariff({
        prodCode: String(prodCode || ''),
        age: Number(age || 35),
        term: Number(term || 20),
        gender: (gender || 'M') as any,
        sumAssured: Number(sumAssured || 500000),
        payFreq: (payFreq || 'ANNUAL') as any
      });
      return res.status(200).json({ success: true, data: calc });
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message || 'Quotation calculation failed' });
    }
  },

  async b2bSubmitProposal(req: Request, res: Response) {
    try {
      const pu = req.portalUser!;
      const body = req.body;
      const dob = body.dob || '1990-01-01';
      const age = Number(body.age || Math.max(18, new Date().getFullYear() - new Date(dob).getFullYear()));

      const formData = {
        info: {
          PROP_PROD_CODE: String(body.prodCode || ''),
          PROP_PLAN_TYPE: String(body.planType || 'TERM'),
          PROP_TERM: Number(body.term || 20),
          PROP_PREM_PAY_TERM: Number(body.premPayTerm || body.term || 20),
          PROP_SUM_ASSURED: Number(body.sumAssured || 500000),
          PROP_PAY_FREQ: String(body.payFreq || 'ANNUAL'),
          PROP_MOP: String(body.mop || 'Y')
        },
        assured: {
          PAS_NAME: String(body.fullName || ''),
          PAS_DOB: dob,
          PAS_AGE: age,
          PAS_GENDER: (body.gender || 'M') as 'M' | 'F' | 'O',
          PAS_OCCUPATION: String(body.occupation || 'Corporate Employee'),
          PAS_ANN_INCOME: Number(body.annualIncome || 80000),
          PAS_ID_TYPE: 'NATIONAL_ID',
          PAS_ID_NO: body.nationalId || null,
          PAS_MOBILE: body.mobile || null,
          PAS_EMAIL: body.email || null,
          PAS_ADDRESS: body.address || null,
          PAS_PAYROLL_CODE: body.payrollCode ? String(body.payrollCode).toUpperCase() : null,
          PAS_SMOKER_YN: (body.smokerYn === 'Y' ? 'Y' : 'N') as 'Y' | 'N',
          PAS_HIV_YN: 'N' as const,
          PAS_HEIGHT_CM: Number(body.heightCm || 175),
          PAS_WEIGHT_KG: Number(body.weightKg || 74),
          PAS_MEDICAL_HISTORY: String(body.medicalHistory || `Submitted by Partner ${pu.orgCode}`)
        },
        riders: [],
        discLoads: [],
        beneficiaries: body.nomineeName
          ? [{ PBEN_NAME: String(body.nomineeName), PBEN_RELATION: String(body.nomineeRelation || 'SPOUSE'), PBEN_SHARE_PCT: 100 }]
          : [],
        exclusions: []
      };

      const created = await portalPhase2Repository.createPortalProposal(
        'B2B',
        { orgId: pu.orgId, userId: pu.userId },
        formData
      );
      return res.status(201).json({
        success: true,
        message: `Partner Proposal ${created.info.PROP_NO} submitted for ${formData.assured.PAS_NAME}.`,
        data: created
      });
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message || 'Partner proposal submission failed' });
    }
  },

  async b2bGetGroupQuotes(req: Request, res: Response) {
    try {
      const list = await portalPhase2Repository.getB2BGroupQuotes(req.portalUser!.orgId!);
      return res.status(200).json({ success: true, count: list.length, data: list });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message || 'Failed to load group quotes' });
    }
  },

  async b2bDownloadGroupTemplate(_req: Request, res: Response) {
    const sampleRows = [
      { EMP_ID: 'EMP-1001', FULL_NAME: 'Khalid Al-Rashdi', DOB: '1988-04-12', GENDER: 'M', CATEGORY: 'EXECUTIVE', ANNUAL_SALARY: 60000, SUM_ASSURED: 180000 },
      { EMP_ID: 'EMP-1002', FULL_NAME: 'Nadia Al-Hinai', DOB: '1993-09-22', GENDER: 'F', CATEGORY: 'STAFF', ANNUAL_SALARY: 36000, SUM_ASSURED: 108000 },
      { EMP_ID: 'EMP-1003', FULL_NAME: 'Omar Al-Busaidi', DOB: '1981-01-19', GENDER: 'M', CATEGORY: 'DIRECTOR', ANNUAL_SALARY: 120000, SUM_ASSURED: 360000 }
    ];
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(sampleRows);
    XLSX.utils.book_append_sheet(wb, ws, 'Employee_Census');
    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="KINSURE_Group_Employee_Census_Template.xlsx"');
    return res.status(200).send(buf);
  },

  async b2bUploadGroupCensusQuote(req: Request, res: Response) {
    try {
      const pu = req.portalUser!;
      const file = (req as any).file as Express.Multer.File | undefined;
      if (!file || !file.buffer) {
        return res.status(400).json({ success: false, message: 'Please upload an Excel (.xlsx) or CSV employee census file.' });
      }

      const wb = XLSX.read(file.buffer, { type: 'buffer' });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const rawRows = XLSX.utils.sheet_to_json<Record<string, any>>(ws, { defval: '' });
      if (!rawRows || rawRows.length === 0) {
        return res.status(400).json({ success: false, message: 'Uploaded census file has no employee rows.' });
      }

      const fcl = Number(req.body.freeCoverLimit || 250000);
      const salaryMultiple = Number(req.body.salaryMultiple || 3);
      const prodCode = String(req.body.prodCode || 'GL_TERM_01');
      const corpName = String(req.body.corpName || pu.orgName || 'Corporate Client');

      const members = rawRows.map((r, idx) => {
        const empId = String(r.EMP_ID || r.empId || `EMP-${1001 + idx}`).trim();
        const memberName = String(r.FULL_NAME || r.MEMBER_NAME || r.NAME || `Employee ${idx + 1}`).trim();
        const dob = normalizeDateCell(r.DOB || r.DATE_OF_BIRTH);
        const gender = String(r.GENDER || 'M').trim().toUpperCase().startsWith('F') ? 'F' : 'M';
        const annualSalary = Number(r.ANNUAL_SALARY || r.SALARY || 40000);
        const sumAssured = Number(r.SUM_ASSURED || annualSalary * salaryMultiple);
        const eoiFlag = sumAssured > fcl ? 'Y' : 'N';
        return {
          empId,
          memberName,
          dob,
          gender: gender as 'M' | 'F',
          category: String(r.CATEGORY || 'STAFF'),
          annualSalary,
          monthlySalary: Math.round((annualSalary / 12) * 100) / 100,
          sumAssured,
          eoiFlag: eoiFlag as 'Y' | 'N',
          eoiRemarks: eoiFlag === 'Y' ? `Sum Assured (${getCachedCurrencyCode()} ${sumAssured.toLocaleString()}) exceeds Free Cover Limit (${getCachedCurrencyCode()} ${fcl.toLocaleString()})` : undefined
        };
      });

      const created = await portalPhase2Repository.createB2BGroupQuote(pu.orgId!, pu.userId, {
        corpName,
        corpContactPerson: pu.userName,
        corpEmail: pu.email || 'partner@kinsure.com',
        prodCode,
        benefitStructure: 'MULTIPLE_OF_SALARY',
        salaryMultiple,
        freeCoverLimit: fcl,
        baseRatePerMille: Number(req.body.baseRatePerMille || 2.4),
        payFreq: 'ANNUAL',
        mop: 'Y',
        remarks: `Bulk Employee Census uploaded via B2B Portal (${file.originalname})`,
        members
      });

      const eoiCount = members.filter(m => m.eoiFlag === 'Y').length;
      return res.status(201).json({
        success: true,
        message: `Group Life Quote ${created.header.GL_QUOTE_NO} created with ${members.length} employee(s) (${eoiCount} flagged for EOI above FCL ${getCachedCurrencyCode()} ${fcl.toLocaleString()}).`,
        data: { quote: created, memberCount: members.length, eoiCount }
      });
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message || 'Bulk employee census upload failed' });
    }
  },

  async b2bExportReport(req: Request, res: Response) {
    try {
      const pu = req.portalUser!;
      const type = String(req.query.type || 'business').toLowerCase();
      const format = String(req.query.format || 'xlsx').toLowerCase() === 'csv' ? 'csv' : 'xlsx';
      const dash = await portalRepository.getB2BDashboard(pu.orgId!);

      const rows =
        type === 'commissions'
          ? (dash.commissions || []).map((c: any) => ({
              ORG_CODE: dash.organization.ORG_CODE,
              COMM_NO: c.COMM_NO,
              POL_NO: c.POL_NO,
              PREM_TYPE: c.PREM_TYPE,
              CALC_DATE: c.CALC_DATE,
              POLICY_PREMIUM: Number(c.PREMIUM_AMOUNT || 0),
              COMMISSION_AMOUNT: Number(c.TOTAL_COMM_AMOUNT || 0),
              STATUS: c.STATUS
            }))
          : (dash.policies || []).map((p: any) => ({
              ORG_CODE: dash.organization.ORG_CODE,
              POL_NO: p.POL_NO,
              PROP_NO: p.PROP_NO,
              INSURED_NAME: p.PAS_NAME,
              PRODUCT: p.PROD_NAME,
              SUM_ASSURED: Number(p.SUM_ASSURED || 0),
              INSTALLMENT_PREM: Number(p.INSTALLMENT_PREM || 0),
              TOTAL_PREM_PAID: Number(p.TOTAL_PREM_PAID || 0),
              INCEPTION_DATE: p.INCEPTION_DATE,
              NEXT_DUE_DATE: p.NEXT_DUE_DATE,
              STATUS: p.POL_STATUS
            }));

      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.json_to_sheet(rows.length > 0 ? rows : [{ INFO: 'No records found for this organization' }]);
      XLSX.utils.book_append_sheet(wb, ws, type === 'commissions' ? 'Commission_Recon' : 'Business_Report');
      const fileName = `KINSURE_B2B_${type}_${dash.organization.ORG_CODE}.${format}`;

      if (format === 'csv') {
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
        return res.status(200).send(XLSX.utils.sheet_to_csv(ws));
      }

      const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
      return res.status(200).send(buf);
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message || 'Failed to export partner report' });
    }
  },

  // =========================================================================
  // 6. ADMIN GOVERNANCE — ORG PRODUCT ACCESS & PORTAL SERVICE REQUEST QUEUE
  // =========================================================================

  async adminGetOrgProducts(req: Request, res: Response) {
    try {
      const orgId = Number(req.params.orgId);
      const list = await portalPhase2Repository.getB2BAuthorizedProducts(orgId);
      return res.status(200).json({ success: true, data: list });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message || 'Failed to load org products' });
    }
  },

  async adminSaveOrgProducts(req: Request, res: Response) {
    try {
      const orgId = Number(req.params.orgId);
      const adminUser = (req as any).user?.userId || (req as any).user?.username || 'ADMIN';
      const updated = await portalPhase2Repository.saveOrgProductAccess(orgId, req.body.products || [], adminUser);
      return res.status(200).json({
        success: true,
        message: 'Organization product access permissions saved.',
        data: updated
      });
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message || 'Failed to save product access' });
    }
  },

  async adminGetServiceRequests(req: Request, res: Response) {
    try {
      const status = req.query.status ? String(req.query.status) : undefined;
      const list = await portalPhase2Repository.adminGetServiceRequests(status);
      return res.status(200).json({ success: true, count: list.length, data: list });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message || 'Failed to load service requests' });
    }
  },

  async adminDecideServiceRequest(req: Request, res: Response) {
    try {
      const { srNo } = req.params;
      const { decision, remarks } = req.body;
      const adminUser = (req as any).user?.userId || (req as any).user?.username || 'ADMIN';
      const result = await portalPhase2Repository.adminDecideServiceRequest(
        srNo,
        String(decision || 'APPROVED').toUpperCase() as any,
        remarks,
        adminUser
      );
      return res.status(200).json({
        success: true,
        message: `Service Request ${srNo} updated to ${result.status}.`,
        data: result
      });
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message || 'Failed to decide service request' });
    }
  }
};

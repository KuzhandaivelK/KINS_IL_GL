import { Request, Response } from 'express';
import * as XLSX from 'xlsx';
import { policyServicingRepository } from '../repositories/policyServicingRepository';
import { getCachedCurrencyCode } from '../config/currency';
import { PayMode, PayrollBulkRowInput } from '../types/policyServicing';

function normalizeExcelDate(val: any): string | undefined {
  if (val === undefined || val === null || val === '') return undefined;
  if (typeof val === 'number' && val > 20000 && val < 90000) {
    // Excel serial date
    const utcDays = Math.floor(val - 25569);
    const d = new Date(utcDays * 86400 * 1000);
    if (!isNaN(d.getTime())) return d.toISOString().slice(0, 10);
  }
  const s = String(val).trim();
  if (!s) return undefined;
  // YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  // DD/MM/YYYY or DD-MM-YYYY
  const dmy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }
  const parsed = new Date(s);
  if (!isNaN(parsed.getTime())) return parsed.toISOString().slice(0, 10);
  return s;
}

function pickCell(row: Record<string, any>, aliases: string[]): any {
  const keys = Object.keys(row);
  for (const alias of aliases) {
    const normAlias = alias.toLowerCase().replace(/[^a-z0-9]/g, '');
    const found = keys.find(k => k.toLowerCase().replace(/[^a-z0-9]/g, '') === normAlias);
    if (found !== undefined && row[found] !== undefined && row[found] !== null && String(row[found]).trim() !== '') {
      return row[found];
    }
  }
  return undefined;
}

export const policyServicingController = {
  // 1. Premium Collections
  async recordFirstPremium(req: Request, res: Response) {
    try {
      const user = (req as any).user?.username || 'ADMIN';
      const result = await policyServicingRepository.recordFirstPremium(req.body, user);
      return res.status(201).json({
        success: true,
        message: `First Premium Receipt ${result.receipt.RECEIPT_NO} recorded successfully. Proposal is now unlocked for Policy Conversion!`,
        data: result
      });
    } catch (err: any) {
      console.error('Record FPR error:', err);
      return res.status(500).json({
        success: false,
        message: err.message || 'Failed to record First Premium Receipt'
      });
    }
  },

  async recordRenewalPremium(req: Request, res: Response) {
    try {
      const user = (req as any).user?.username || 'ADMIN';
      const result = await policyServicingRepository.recordRenewalPremium(req.body, user);
      const commNote = result.autoCommission?.commission
        ? ` Auto-Commission ${result.autoCommission.commission.COMM_NO} (${getCachedCurrencyCode()} ${Number(result.autoCommission.commission.TOTAL_COMM_AMOUNT).toFixed(2)}) posted to GL (${result.autoCommission.commission.GL_VOUCHER_NO}).`
        : '';
      return res.status(201).json({
        success: true,
        message: `Renewal Premium Receipt ${result.receipt.RECEIPT_NO} recorded successfully. Policy due date advanced.${commNote}`,
        data: result
      });
    } catch (err: any) {
      console.error('Record RPR error:', err);
      const msg = err?.message || 'Failed to record Renewal Premium Receipt';
      const isBusinessErr = /already been collected|next scheduled due date|not found/i.test(msg);
      return res.status(isBusinessErr ? 400 : 500).json({
        success: false,
        message: msg
      });
    }
  },

  async getPolicyPremiumSchedule(req: Request, res: Response) {
    try {
      const { polNo } = req.params;
      const data = await policyServicingRepository.getPolicyPremiumSchedule(polNo);
      return res.status(200).json({
        success: true,
        data
      });
    } catch (err: any) {
      console.error('Get premium schedule error:', err);
      return res.status(err?.message?.includes('not found') ? 404 : 500).json({
        success: false,
        message: err.message || 'Failed to fetch policy premium schedule'
      });
    }
  },

  async getReceipts(req: Request, res: Response) {
    try {
      const { search, polNo, propNo } = req.query;
      const receipts = await policyServicingRepository.getAllReceipts(
        search ? String(search) : undefined,
        polNo ? String(polNo) : undefined,
        propNo ? String(propNo) : undefined
      );
      return res.status(200).json({
        success: true,
        count: receipts.length,
        data: receipts
      });
    } catch (err: any) {
      console.error('Get receipts error:', err);
      return res.status(500).json({
        success: false,
        message: err.message || 'Failed to fetch receipts'
      });
    }
  },

  async getReceiptByNo(req: Request, res: Response) {
    try {
      const { receiptNo } = req.params;
      const receipt = await policyServicingRepository.getReceiptByNo(receiptNo);
      if (!receipt) {
        return res.status(404).json({
          success: false,
          message: `Receipt ${receiptNo} not found`
        });
      }
      return res.status(200).json({
        success: true,
        data: receipt
      });
    } catch (err: any) {
      console.error('Get receipt by no error:', err);
      return res.status(500).json({
        success: false,
        message: err.message || 'Failed to fetch receipt'
      });
    }
  },

  async reverseReceipt(req: Request, res: Response) {
    try {
      const { receiptNo } = req.params;
      const { reason } = req.body || {};
      const user = (req as any).user?.username || 'ADMIN';

      if (!reason || !String(reason).trim()) {
        return res.status(400).json({
          success: false,
          message: 'Reversal reason is required'
        });
      }

      const result = await policyServicingRepository.reverseReceipt(receiptNo, String(reason), user);
      return res.status(200).json({
        success: true,
        message: `Receipt ${receiptNo} reversed successfully. Contra GL Voucher ${result.reversalVoucherNo} posted.`,
        data: result
      });
    } catch (err: any) {
      console.error('Reverse receipt error:', err);
      return res.status(400).json({
        success: false,
        message: err.message || 'Failed to reverse receipt'
      });
    }
  },

  // 2. Auto-Lapse & Reinstatement
  async runAutoLapseScan(req: Request, res: Response) {
    try {
      const user = (req as any).user?.username || 'SYSTEM';
      const result = await policyServicingRepository.runAutoLapseScan(user);
      return res.status(200).json({
        success: true,
        message: `Auto-Lapse scan completed. ${result.lapsedCount} overdue policies updated to LAPSED.`,
        data: result
      });
    } catch (err: any) {
      console.error('Run auto lapse scan error:', err);
      return res.status(500).json({
        success: false,
        message: err.message || 'Failed to execute auto-lapse scan'
      });
    }
  },

  async calculateReinstatement(req: Request, res: Response) {
    try {
      const { polNo } = req.params;
      const result = await policyServicingRepository.calculateReinstatement(polNo);
      return res.status(200).json({
        success: true,
        data: result
      });
    } catch (err: any) {
      console.error('Calculate reinstatement error:', err);
      return res.status(500).json({
        success: false,
        message: err.message || 'Failed to calculate reinstatement'
      });
    }
  },

  async reinstatePolicy(req: Request, res: Response) {
    try {
      const { polNo } = req.params;
      const { payMode, transactionRef } = req.body;
      const user = (req as any).user?.username || 'ADMIN';
      const result = await policyServicingRepository.reinstatePolicy(polNo, payMode, transactionRef, user);
      return res.status(200).json({
        success: true,
        message: `Policy ${polNo} successfully reinstated to IN_FORCE. Receipt: ${result.receipt.RECEIPT_NO}`,
        data: result
      });
    } catch (err: any) {
      console.error('Reinstate policy error:', err);
      return res.status(500).json({
        success: false,
        message: err.message || 'Failed to reinstate policy'
      });
    }
  },

  // 3. Surrenders
  async checkSurrenderEligibility(req: Request, res: Response) {
    try {
      const { polNo } = req.params;
      const overrideMinYears = String(req.query.overrideMinYears || '').toLowerCase() === 'true';
      const result = await policyServicingRepository.checkSurrenderEligibility(polNo, overrideMinYears);
      return res.status(200).json({
        success: true,
        data: result
      });
    } catch (err: any) {
      console.error('Check surrender eligibility error:', err);
      return res.status(500).json({
        success: false,
        message: err.message || 'Failed to calculate surrender valuation'
      });
    }
  },

  async createSurrenderRequest(req: Request, res: Response) {
    try {
      const { polNo, overrideMinYears } = req.body;
      const user = (req as any).user?.username || 'ADMIN';
      const record = await policyServicingRepository.createSurrenderRequest(polNo, user, Boolean(overrideMinYears));
      return res.status(201).json({
        success: true,
        message: `Surrender Request ${record.SURRENDER_NO} generated successfully`,
        data: record
      });
    } catch (err: any) {
      console.error('Create surrender request error:', err);
      return res.status(500).json({
        success: false,
        message: err.message || 'Failed to create surrender request'
      });
    }
  },

  async approveSurrender(req: Request, res: Response) {
    try {
      const { surrenderNo } = req.params;
      const { remarks } = req.body;
      const user = (req as any).user?.username || 'POLICY_ADMIN';
      const result = await policyServicingRepository.approveSurrender(surrenderNo, remarks, user);
      return res.status(200).json({
        success: true,
        message: `Surrender ${surrenderNo} approved and settled. Accounting entries generated.`,
        data: result
      });
    } catch (err: any) {
      console.error('Approve surrender error:', err);
      return res.status(500).json({
        success: false,
        message: err.message || 'Failed to approve surrender'
      });
    }
  },

  async getSurrenders(req: Request, res: Response) {
    try {
      const { status, search } = req.query;
      const surrenders = await policyServicingRepository.getAllSurrenders(
        status ? String(status) : undefined,
        search ? String(search) : undefined
      );
      return res.status(200).json({
        success: true,
        count: surrenders.length,
        data: surrenders
      });
    } catch (err: any) {
      console.error('Get surrenders error:', err);
      return res.status(500).json({
        success: false,
        message: err.message || 'Failed to fetch surrenders'
      });
    }
  },

  // 4. Maturities
  async checkMaturityDue(req: Request, res: Response) {
    try {
      const list = await policyServicingRepository.checkMaturityDue();
      return res.status(200).json({
        success: true,
        count: list.length,
        data: list
      });
    } catch (err: any) {
      console.error('Check maturity due error:', err);
      return res.status(500).json({
        success: false,
        message: err.message || 'Failed to check maturity due'
      });
    }
  },

  async processMaturitySettlement(req: Request, res: Response) {
    try {
      const { polNo, remarks, maturityDate, vestedBonus, terminalBonus } = req.body;
      const user = (req as any).user?.username || 'POLICY_ADMIN';
      const result = await policyServicingRepository.processMaturitySettlement(polNo, remarks, user, {
        maturityDate,
        vestedBonus: vestedBonus !== undefined && vestedBonus !== '' ? Number(vestedBonus) : undefined,
        terminalBonus: terminalBonus !== undefined && terminalBonus !== '' ? Number(terminalBonus) : undefined
      });
      return res.status(200).json({
        success: true,
        message: `Maturity settlement ${result.maturity.MATURITY_NO} processed successfully. Policy status updated to MATURED.`,
        data: result
      });
    } catch (err: any) {
      console.error('Process maturity error:', err);
      return res.status(400).json({
        success: false,
        message: err.message || 'Failed to process maturity settlement'
      });
    }
  },

  async getMaturities(req: Request, res: Response) {
    try {
      const { status, search } = req.query;
      const list = await policyServicingRepository.getAllMaturities(
        status ? String(status) : undefined,
        search ? String(search) : undefined
      );
      return res.status(200).json({
        success: true,
        count: list.length,
        data: list
      });
    } catch (err: any) {
      console.error('Get maturities error:', err);
      return res.status(500).json({
        success: false,
        message: err.message || 'Failed to fetch maturities'
      });
    }
  },

  // 5. Policy Loans
  async checkLoanEligibility(req: Request, res: Response) {
    try {
      const { polNo } = req.params;
      const overrideMinYears = String(req.query.overrideMinYears || '').toLowerCase() === 'true';
      const result = await policyServicingRepository.checkLoanEligibility(polNo, overrideMinYears);
      return res.status(200).json({
        success: true,
        data: result
      });
    } catch (err: any) {
      console.error('Check loan eligibility error:', err);
      return res.status(500).json({
        success: false,
        message: err.message || 'Failed to check loan eligibility'
      });
    }
  },

  async disburseLoan(req: Request, res: Response) {
    try {
      const { polNo, loanAmount, remarks, overrideMinYears } = req.body;
      const user = (req as any).user?.username || 'POLICY_ADMIN';
      const result = await policyServicingRepository.disburseLoan(polNo, Number(loanAmount), remarks, user, Boolean(overrideMinYears));
      return res.status(201).json({
        success: true,
        message: `Policy Loan ${result.loan.LOAN_NO} disbursed successfully for ${getCachedCurrencyCode()} ${loanAmount}`,
        data: result
      });
    } catch (err: any) {
      console.error('Disburse loan error:', err);
      return res.status(500).json({
        success: false,
        message: err.message || 'Failed to disburse policy loan'
      });
    }
  },

  async repayLoan(req: Request, res: Response) {
    try {
      const { loanNo } = req.params;
      const { principalPaid, interestPaid, payMode, transactionRef } = req.body;
      const user = (req as any).user?.username || 'ADMIN';
      const result = await policyServicingRepository.repayLoan(
        loanNo,
        Number(principalPaid || 0),
        Number(interestPaid || 0),
        payMode,
        transactionRef,
        user
      );
      return res.status(200).json({
        success: true,
        message: `Loan Repayment ${result.repayment.REPAYMENT_NO} processed successfully`,
        data: result
      });
    } catch (err: any) {
      console.error('Repay loan error:', err);
      return res.status(500).json({
        success: false,
        message: err.message || 'Failed to process loan repayment'
      });
    }
  },

  async getLoans(req: Request, res: Response) {
    try {
      const { status, search } = req.query;
      const loans = await policyServicingRepository.getAllLoans(
        status ? String(status) : undefined,
        search ? String(search) : undefined
      );
      return res.status(200).json({
        success: true,
        count: loans.length,
        data: loans
      });
    } catch (err: any) {
      console.error('Get loans error:', err);
      return res.status(500).json({
        success: false,
        message: err.message || 'Failed to fetch loans'
      });
    }
  },

  // 6. Accounting Entries
  async getJournalEntries(req: Request, res: Response) {
    try {
      const { voucherNo, sourceRefNo, txnSource } = req.query;
      const entries = await policyServicingRepository.getJournalEntries(
        voucherNo ? String(voucherNo) : undefined,
        sourceRefNo ? String(sourceRefNo) : undefined,
        txnSource ? String(txnSource) : undefined
      );
      return res.status(200).json({
        success: true,
        count: entries.length,
        data: entries
      });
    } catch (err: any) {
      console.error('Get journal entries error:', err);
      return res.status(500).json({
        success: false,
        message: err.message || 'Failed to fetch journal entries'
      });
    }
  },

  // 7. Payroll Bulk Premium Collection (IL Module)
  async getPayrollCodes(_req: Request, res: Response) {
    try {
      const codes = await policyServicingRepository.getPayrollCodes();
      return res.status(200).json({
        success: true,
        count: codes.length,
        data: codes
      });
    } catch (err: any) {
      console.error('Get payroll codes error:', err);
      return res.status(500).json({
        success: false,
        message: err.message || 'Failed to fetch payroll codes'
      });
    }
  },

  async getPayrollDuePolicies(req: Request, res: Response) {
    try {
      const { payrollCode, asOfDate } = req.query;
      const result = await policyServicingRepository.getPayrollDuePolicies(
        payrollCode ? String(payrollCode) : undefined,
        asOfDate ? String(asOfDate) : undefined
      );
      return res.status(200).json({
        success: true,
        data: result
      });
    } catch (err: any) {
      console.error('Get payroll due policies error:', err);
      return res.status(500).json({
        success: false,
        message: err.message || 'Failed to fetch payroll due policies'
      });
    }
  },

  async assignPayrollCode(req: Request, res: Response) {
    try {
      const user = (req as any).user?.username || (req as any).user?.userId || 'ADMIN';
      const { payrollCode, polNos } = req.body;
      const result = await policyServicingRepository.assignPayrollCodeToPolicies(
        String(payrollCode || ''),
        Array.isArray(polNos) ? polNos : [],
        user
      );
      return res.status(200).json({
        success: true,
        message: `Assigned Payroll Code '${result.payrollCode}' to ${result.updatedCount} policy record(s).`,
        data: result
      });
    } catch (err: any) {
      console.error('Assign payroll code error:', err);
      return res.status(400).json({
        success: false,
        message: err.message || 'Failed to assign payroll code'
      });
    }
  },

  async downloadPayrollTemplate(req: Request, res: Response) {
    try {
      const payrollCode = req.query.payrollCode ? String(req.query.payrollCode).trim().toUpperCase() : 'ALL';
      const format = String(req.query.format || 'xlsx').toLowerCase() === 'csv' ? 'csv' : 'xlsx';
      const asOfDate = req.query.asOfDate ? String(req.query.asOfDate) : undefined;
      const todayStr = new Date().toISOString().slice(0, 10);

      const dueData = await policyServicingRepository.getPayrollDuePolicies(payrollCode, asOfDate);
      const exportRows = dueData.rows
        .filter(r => !r.ALREADY_PAID_FOR_DUE)
        .map((r, idx) => ({
          ROW_NO: idx + 1,
          PAYROLL_CODE: r.PAYROLL_CODE,
          POL_NO: r.POL_NO,
          EMPLOYEE_NAME: r.INSURED_NAME,
          ID_NO: r.ID_NO || '',
          PRODUCT: r.PROD_NAME,
          PAY_FREQ: r.PAY_FREQ,
          DUE_DATE: r.NEXT_DUE_DATE,
          EXPECTED_PREMIUM: Number(r.INSTALLMENT_PREM || 0),
          PAID_AMOUNT: Number(r.INSTALLMENT_PREM || 0),
          PAID_DATE: todayStr,
          PAY_MODE: 'PAYROLL',
          REFERENCE_NO: `${r.PAYROLL_CODE}-${todayStr.replace(/-/g, '')}`,
          REMARKS: `Payroll deduction for ${r.PAYROLL_CODE}`
        }));

      // If no due rows, provide a blank template row with headers so employer/user can still fill it
      const rowsForSheet =
        exportRows.length > 0
          ? exportRows
          : [
              {
                ROW_NO: 1,
                PAYROLL_CODE: payrollCode === 'ALL' ? 'PAY-CORP-001' : payrollCode,
                POL_NO: 'POL-YYYYMMDD-0001',
                EMPLOYEE_NAME: 'Sample Employee Name',
                ID_NO: '',
                PRODUCT: 'Individual Life',
                PAY_FREQ: 'MONTHLY',
                DUE_DATE: todayStr,
                EXPECTED_PREMIUM: 0,
                PAID_AMOUNT: 0,
                PAID_DATE: todayStr,
                PAY_MODE: 'PAYROLL',
                REFERENCE_NO: `REF-${todayStr.replace(/-/g, '')}`,
                REMARKS: 'Replace sample row with employee policies'
              }
            ];

      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.json_to_sheet(rowsForSheet);
      ws['!cols'] = [
        { wch: 8 },
        { wch: 16 },
        { wch: 20 },
        { wch: 24 },
        { wch: 16 },
        { wch: 24 },
        { wch: 12 },
        { wch: 13 },
        { wch: 16 },
        { wch: 14 },
        { wch: 13 },
        { wch: 14 },
        { wch: 22 },
        { wch: 30 }
      ];
      XLSX.utils.book_append_sheet(wb, ws, 'Payroll_Deductions');

      const safeCode = payrollCode.replace(/[^A-Z0-9_-]/g, '_');
      const fileName = `IL_Payroll_Billing_${safeCode}_${todayStr}.${format}`;

      if (format === 'csv') {
        const csvText = XLSX.utils.sheet_to_csv(ws);
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
        return res.status(200).send(csvText);
      }

      const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
      return res.status(200).send(buf);
    } catch (err: any) {
      console.error('Download payroll template error:', err);
      return res.status(500).json({
        success: false,
        message: err.message || 'Failed to generate payroll billing template'
      });
    }
  },

  async uploadAndParsePayrollFile(req: Request, res: Response) {
    try {
      const file = (req as any).file as Express.Multer.File | undefined;
      if (!file || !file.buffer) {
        return res.status(400).json({
          success: false,
          message: 'Please attach an Excel (.xlsx / .xls) or CSV (.csv) payroll deduction file.'
        });
      }

      const expectedPayrollCode = req.body?.payrollCode ? String(req.body.payrollCode).trim().toUpperCase() : undefined;
      const defaultPaidDate = req.body?.paidDate ? String(req.body.paidDate).slice(0, 10) : new Date().toISOString().slice(0, 10);
      const defaultPayMode = (req.body?.payMode ? String(req.body.payMode).toUpperCase() : 'PAYROLL') as PayMode;

      const wb = XLSX.read(file.buffer, { type: 'buffer', cellDates: false });
      const firstSheetName = wb.SheetNames[0];
      if (!firstSheetName) {
        return res.status(400).json({ success: false, message: 'Uploaded workbook contains no worksheets.' });
      }
      const ws = wb.Sheets[firstSheetName];
      const rawRows = XLSX.utils.sheet_to_json<Record<string, any>>(ws, { defval: '' });

      if (!rawRows || rawRows.length === 0) {
        return res.status(400).json({ success: false, message: 'Uploaded file contains no data rows.' });
      }

      const mappedRows: PayrollBulkRowInput[] = rawRows
        .map((r, idx) => {
          const polNo = String(pickCell(r, ['POL_NO', 'POLICY_NO', 'POLICY NUMBER', 'POLNO', 'POLICY']) || '').trim();
          const payrollCodeVal = pickCell(r, ['PAYROLL_CODE', 'PAYROLL CODE', 'PAYROLL', 'EMPLOYER_CODE']);
          const insuredName = pickCell(r, ['EMPLOYEE_NAME', 'INSURED_NAME', 'PAS_NAME', 'NAME', 'LIFE_ASSURED']);
          const dueDate = normalizeExcelDate(pickCell(r, ['DUE_DATE', 'SCHEDULED_DATE', 'NEXT_DUE_DATE', 'DUE DATE']));
          const paidDate = normalizeExcelDate(pickCell(r, ['PAID_DATE', 'PAYMENT_DATE', 'COLLECTION_DATE', 'PAID DATE'])) || defaultPaidDate;
          const rawAmt = pickCell(r, ['PAID_AMOUNT', 'AMOUNT', 'PREMIUM_AMOUNT', 'INSTALLMENT_PREM', 'EXPECTED_PREMIUM', 'DEDUCTION_AMOUNT']);
          const parsedAmt = rawAmt !== undefined && rawAmt !== '' ? Number(String(rawAmt).replace(/,/g, '')) : undefined;
          const payModeVal = pickCell(r, ['PAY_MODE', 'PAYMENT_MODE', 'MODE']);
          const txnRef = pickCell(r, ['REFERENCE_NO', 'TRANSACTION_REF', 'PAYMENT_REF', 'REF_NO', 'REFERENCE']);
          const remarks = pickCell(r, ['REMARKS', 'NOTES', 'NARRATION']);

          return {
            rowNo: idx + 1,
            payrollCode: payrollCodeVal ? String(payrollCodeVal).trim().toUpperCase() : expectedPayrollCode,
            polNo,
            insuredName: insuredName ? String(insuredName).trim() : undefined,
            dueDate,
            paidDate,
            paidAmount: parsedAmt !== undefined && !isNaN(parsedAmt) ? parsedAmt : undefined,
            payMode: (payModeVal ? String(payModeVal).trim().toUpperCase() : defaultPayMode) as PayMode,
            transactionRef: txnRef ? String(txnRef).trim() : undefined,
            remarks: remarks ? String(remarks).trim() : undefined
          };
        })
        .filter(r => r.polNo || r.insuredName || r.paidAmount);

      const validation = await policyServicingRepository.validateBulkPayrollRows(expectedPayrollCode, mappedRows);

      return res.status(200).json({
        success: true,
        fileName: file.originalname,
        data: validation
      });
    } catch (err: any) {
      console.error('Upload & parse payroll file error:', err);
      return res.status(400).json({
        success: false,
        message: err.message || 'Failed to parse uploaded payroll file'
      });
    }
  },

  async validateBulkPayroll(req: Request, res: Response) {
    try {
      const { payrollCode, rows } = req.body;
      const validation = await policyServicingRepository.validateBulkPayrollRows(
        payrollCode ? String(payrollCode) : undefined,
        Array.isArray(rows) ? rows : []
      );
      return res.status(200).json({
        success: true,
        data: validation
      });
    } catch (err: any) {
      console.error('Validate bulk payroll error:', err);
      return res.status(400).json({
        success: false,
        message: err.message || 'Failed to validate payroll rows'
      });
    }
  },

  async collectBulkPayroll(req: Request, res: Response) {
    try {
      const user = (req as any).user?.username || (req as any).user?.userId || 'ADMIN';
      const result = await policyServicingRepository.processBulkPayrollCollection(req.body, user);
      return res.status(201).json({
        success: true,
        message: `Payroll Bulk Batch ${result.batch.BATCH_NO} processed: ${result.batch.SUCCESS_ROWS} collected, ${result.batch.FAILED_ROWS} failed (Total Collected: ${getCachedCurrencyCode()} ${Number(result.batch.TOTAL_COLLECTED_AMOUNT || 0).toLocaleString()}).`,
        data: result
      });
    } catch (err: any) {
      console.error('Collect bulk payroll error:', err);
      return res.status(400).json({
        success: false,
        message: err.message || 'Failed to process bulk payroll collection'
      });
    }
  },

  async getPayrollBatches(req: Request, res: Response) {
    try {
      const payrollCode = req.query.payrollCode ? String(req.query.payrollCode) : undefined;
      const batches = await policyServicingRepository.getPayrollBatches(payrollCode);
      return res.status(200).json({
        success: true,
        count: batches.length,
        data: batches
      });
    } catch (err: any) {
      console.error('Get payroll batches error:', err);
      return res.status(500).json({
        success: false,
        message: err.message || 'Failed to fetch payroll batches'
      });
    }
  },

  async getPayrollBatchDetail(req: Request, res: Response) {
    try {
      const { batchNo } = req.params;
      const detail = await policyServicingRepository.getPayrollBatchDetail(batchNo);
      if (!detail) {
        return res.status(404).json({ success: false, message: `Payroll batch '${batchNo}' not found.` });
      }
      return res.status(200).json({
        success: true,
        data: detail
      });
    } catch (err: any) {
      console.error('Get payroll batch detail error:', err);
      return res.status(500).json({
        success: false,
        message: err.message || 'Failed to fetch payroll batch detail'
      });
    }
  },

  async downloadPayrollBatchReport(req: Request, res: Response) {
    try {
      const { batchNo } = req.params;
      const format = String(req.query.format || 'xlsx').toLowerCase() === 'csv' ? 'csv' : 'xlsx';
      const detail = await policyServicingRepository.getPayrollBatchDetail(batchNo);
      if (!detail) {
        return res.status(404).json({ success: false, message: `Payroll batch '${batchNo}' not found.` });
      }

      const rows = detail.items.map(item => ({
        BATCH_NO: detail.batch.BATCH_NO,
        ROW_NO: item.ROW_NO,
        PAYROLL_CODE: item.PAYROLL_CODE || detail.batch.PAYROLL_CODE,
        POL_NO: item.POL_NO,
        EMPLOYEE_NAME: item.INSURED_NAME || '',
        DUE_DATE: item.DUE_DATE || '',
        PAID_DATE: item.PAID_DATE || '',
        EXPECTED_AMOUNT: Number(item.EXPECTED_AMOUNT || 0),
        COLLECTED_AMOUNT: Number(item.PAID_AMOUNT || 0),
        RECEIPT_NO: item.RECEIPT_NO || '',
        GL_VOUCHER_NO: item.GL_VOUCHER_NO || '',
        COMMISSION_NO: item.COMM_NO || '',
        STATUS: item.STATUS,
        ERROR_MESSAGE: item.ERROR_MESSAGE || ''
      }));

      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.json_to_sheet(rows);
      ws['!cols'] = [
        { wch: 18 }, { wch: 8 }, { wch: 16 }, { wch: 20 }, { wch: 24 },
        { wch: 13 }, { wch: 13 }, { wch: 15 }, { wch: 16 }, { wch: 18 },
        { wch: 18 }, { wch: 18 }, { wch: 12 }, { wch: 36 }
      ];
      XLSX.utils.book_append_sheet(wb, ws, 'Batch_Reconciliation');

      const fileName = `Payroll_Batch_Result_${detail.batch.BATCH_NO}.${format}`;
      if (format === 'csv') {
        const csvText = XLSX.utils.sheet_to_csv(ws);
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
        return res.status(200).send(csvText);
      }

      const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
      return res.status(200).send(buf);
    } catch (err: any) {
      console.error('Download payroll batch report error:', err);
      return res.status(500).json({
        success: false,
        message: err.message || 'Failed to download batch reconciliation report'
      });
    }
  },

  // 8. Manual Lapse, Manual Maturity Preview & Paid-Up Conversion
  async previewManualLapse(req: Request, res: Response) {
    try {
      const { polNo } = req.params;
      const result = await policyServicingRepository.previewManualLapse(polNo);
      return res.status(200).json({ success: true, data: result });
    } catch (err: any) {
      console.error('Preview manual lapse error:', err);
      return res.status(400).json({
        success: false,
        message: err.message || 'Failed to preview manual lapse'
      });
    }
  },

  async processManualLapse(req: Request, res: Response) {
    try {
      const { polNo, effectiveDate, reason, remarks } = req.body;
      const user = (req as any).user?.username || (req as any).user?.userId || 'POLICY_ADMIN';
      const record = await policyServicingRepository.processManualLapse(
        { polNo, effectiveDate, reason, remarks },
        user
      );
      return res.status(201).json({
        success: true,
        message: `Manual Lapse ${record.LAPSE_NO} processed successfully. Policy ${polNo} status updated to LAPSED.`,
        data: record
      });
    } catch (err: any) {
      console.error('Process manual lapse error:', err);
      return res.status(400).json({
        success: false,
        message: err.message || 'Failed to process manual lapse'
      });
    }
  },

  async getLapses(req: Request, res: Response) {
    try {
      const { search } = req.query;
      const list = await policyServicingRepository.getAllLapses(search ? String(search) : undefined);
      return res.status(200).json({ success: true, count: list.length, data: list });
    } catch (err: any) {
      console.error('Get lapses error:', err);
      return res.status(500).json({
        success: false,
        message: err.message || 'Failed to fetch lapse register'
      });
    }
  },

  async previewManualMaturity(req: Request, res: Response) {
    try {
      const { polNo } = req.params;
      const result = await policyServicingRepository.previewManualMaturity(polNo);
      return res.status(200).json({ success: true, data: result });
    } catch (err: any) {
      console.error('Preview manual maturity error:', err);
      return res.status(400).json({
        success: false,
        message: err.message || 'Failed to preview maturity valuation'
      });
    }
  },

  async calculatePaidUp(req: Request, res: Response) {
    try {
      const { polNo } = req.params;
      const overrideMinYears = String(req.query.overrideMinYears || '').toLowerCase() === 'true';
      const result = await policyServicingRepository.calculatePaidUp(polNo, overrideMinYears);
      return res.status(200).json({ success: true, data: result });
    } catch (err: any) {
      console.error('Calculate paid-up error:', err);
      return res.status(400).json({
        success: false,
        message: err.message || 'Failed to calculate Paid-Up valuation'
      });
    }
  },

  async processPaidUpConversion(req: Request, res: Response) {
    try {
      const { polNo, effectiveDate, reason, remarks, overrideMinYears } = req.body;
      const user = (req as any).user?.username || (req as any).user?.userId || 'POLICY_ADMIN';
      const result = await policyServicingRepository.processPaidUpConversion(
        { polNo, effectiveDate, reason, remarks, overrideMinYears: Boolean(overrideMinYears) },
        user
      );
      return res.status(201).json({
        success: true,
        message: `Paid-Up Conversion ${result.paidUp.PAIDUP_NO} completed. Policy ${polNo} converted to PAID_UP (GL Voucher: ${result.voucherNo}).`,
        data: result
      });
    } catch (err: any) {
      console.error('Process paid-up error:', err);
      return res.status(400).json({
        success: false,
        message: err.message || 'Failed to process Paid-Up conversion'
      });
    }
  },

  async getPaidUps(req: Request, res: Response) {
    try {
      const { search } = req.query;
      const list = await policyServicingRepository.getAllPaidUps(search ? String(search) : undefined);
      return res.status(200).json({ success: true, count: list.length, data: list });
    } catch (err: any) {
      console.error('Get paid-ups error:', err);
      return res.status(500).json({
        success: false,
        message: err.message || 'Failed to fetch Paid-Up register'
      });
    }
  }
};

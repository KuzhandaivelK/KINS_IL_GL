import oracledb from 'oracledb';
import PDFDocument from 'pdfkit';
import { getConnection, releaseConnection } from '../config/database';
import { getSystemCurrency } from '../config/currency';
import { bonusRepository } from '../repositories/bonusRepository';

export interface BenefitIllustrationInput {
  prospectName?: string;
  prodCode: string;
  age: number;
  gender?: string;
  term: number;
  sumAssured: number;
  annualPremium?: number;
  surrenderFactor?: number;
}

export interface BenefitIllustrationRow {
  policyYear: number;
  attainedAge: number;
  yearlyPremium: number;
  cumulativePaidPremium: number;
  reversionaryBonusPct: number;
  yearlyReversionaryBonus: number;
  accumulatedReversionaryBonus: number;
  terminalBonusPct: number;
  terminalBonus: number;
  deathBenefit: number;
  surrenderValue: number;
  maturityValue: number;
}

export interface EndowmentBenefitIllustration {
  prospectName: string;
  prodCode: string;
  prodName: string;
  prodType: string;
  entryAge: number;
  gender: string;
  policyTerm: number;
  sumAssured: number;
  annualPremium: number;
  surrenderFactor: number;
  surrenderMinYears: number;
  generatedAt: string;
  summary: {
    yearlyPremium: number;
    totalPaidPremium: number;
    peakDeathBenefit: number;
    finalSurrenderValue: number;
    maturityValue: number;
  };
  rows: BenefitIllustrationRow[];
}

function fmtMoney(n: number): string {
  return Number(n || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

/**
 * Dedicated procedure caller: builds year-by-year Endowment Policy Benefit Illustration
 * via PKG_BENEFIT_ILLUSTRATION.SP_BUILD_ENDOWMENT_BI.
 */
export async function buildEndowmentBenefitIllustration(
  input: BenefitIllustrationInput
): Promise<EndowmentBenefitIllustration> {
  let connection: oracledb.Connection | null = null;
  try {
    connection = await getConnection();
    const surrenderFactor = Number(input.surrenderFactor ?? 0.65);

    const res = await connection.execute<{
      outProdName: string;
      outProdType: string;
      outSurrYears: number;
      outAnnualPrem: number;
      outTotalPrem: number;
      outMaturityVal: number;
      cursor: oracledb.ResultSet<any>;
    }>(
      `BEGIN
         PKG_BENEFIT_ILLUSTRATION.SP_BUILD_ENDOWMENT_BI(
           P_PROD_CODE        => :prodCode,
           P_AGE              => :age,
           P_GENDER           => :gender,
           P_TERM             => :term,
           P_SUM_ASSURED      => :sumAssured,
           P_ANNUAL_PREMIUM   => :annualPrem,
           P_SURRENDER_FACTOR => :surrFactor,
           P_OUT_PROD_NAME    => :outProdName,
           P_OUT_PROD_TYPE    => :outProdType,
           P_OUT_SURR_YEARS   => :outSurrYears,
           P_OUT_ANNUAL_PREM  => :outAnnualPrem,
           P_OUT_TOTAL_PREM   => :outTotalPrem,
           P_OUT_MATURITY_VAL => :outMaturityVal,
           P_CURSOR           => :cursor
         );
       END;`,
      {
        prodCode: String(input.prodCode || '').trim().toUpperCase(),
        age: Number(input.age || 30),
        gender: String(input.gender || 'M').trim().toUpperCase(),
        term: Number(input.term || 10),
        sumAssured: Number(input.sumAssured || 0),
        annualPrem: input.annualPremium && Number(input.annualPremium) > 0 ? Number(input.annualPremium) : null,
        surrFactor: surrenderFactor,
        outProdName: { dir: oracledb.BIND_OUT, type: oracledb.STRING, maxSize: 200 },
        outProdType: { dir: oracledb.BIND_OUT, type: oracledb.STRING, maxSize: 30 },
        outSurrYears: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        outAnnualPrem: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        outTotalPrem: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        outMaturityVal: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        cursor: { dir: oracledb.BIND_OUT, type: oracledb.CURSOR }
      },
      { outFormat: oracledb.OUT_FORMAT_OBJECT }
    );

    const rs = res.outBinds!.cursor;
    const rawRows: any[] = [];
    try {
      let chunk: any[];
      while ((chunk = await rs.getRows(100)) && chunk.length > 0) {
        rawRows.push(...chunk);
      }
    } finally {
      await rs.close();
    }

    // Incorporate Product-wise & Year-wise Reversionary + Terminal Bonus from MTBL_BONUS_RATE
    const bonusProj = await bonusRepository.simulateEndowmentBonus(
      String(input.prodCode || '').trim().toUpperCase(),
      Number(input.sumAssured || 0),
      Number(input.term || rawRows.length || 10),
      connection
    );
    const bonusByYear = new Map(bonusProj.rows.map((b) => [b.policyYear, b]));

    const rows: BenefitIllustrationRow[] = rawRows.map((r) => {
      const yr = Number(r.POLICY_YEAR);
      const b = bonusByYear.get(yr);
      const accRev = b ? b.accumulatedReversionaryBonus : 0;
      const termBonus = b ? b.terminalBonus : 0;
      const baseDeath = Number(r.DEATH_BENEFIT || input.sumAssured || 0);
      const baseMat = Number(r.MATURITY_VALUE || 0);
      return {
        policyYear: yr,
        attainedAge: Number(r.ATTAINED_AGE),
        yearlyPremium: Number(r.YEARLY_PREMIUM || 0),
        cumulativePaidPremium: Number(r.CUMULATIVE_PAID_PREMIUM || 0),
        reversionaryBonusPct: b ? b.reversionaryPct : 0,
        yearlyReversionaryBonus: b ? b.yearlyReversionaryBonus : 0,
        accumulatedReversionaryBonus: accRev,
        terminalBonusPct: b ? b.terminalPct : 0,
        terminalBonus: termBonus,
        deathBenefit: Math.round((baseDeath + accRev) * 100) / 100,
        surrenderValue: Number(r.SURRENDER_VALUE || 0),
        maturityValue: baseMat > 0 ? Math.round((baseMat + accRev + termBonus) * 100) / 100 : 0
      };
    });

    const lastRow = rows[rows.length - 1];
    const peakDeathBenefit = rows.reduce((m, r) => Math.max(m, r.deathBenefit), 0);
    const finalMaturityValue = lastRow ? lastRow.maturityValue : Number(res.outBinds?.outMaturityVal || input.sumAssured || 0);

    return {
      prospectName: (input.prospectName || 'Valued Prospect').trim(),
      prodCode: String(input.prodCode || '').trim().toUpperCase(),
      prodName: res.outBinds?.outProdName || input.prodCode,
      prodType: res.outBinds?.outProdType || 'E',
      entryAge: Number(input.age || 30),
      gender: String(input.gender || 'M').toUpperCase(),
      policyTerm: Number(input.term || rows.length),
      sumAssured: Number(input.sumAssured || 0),
      annualPremium: Number(res.outBinds?.outAnnualPrem || 0),
      surrenderFactor,
      surrenderMinYears: Number(res.outBinds?.outSurrYears || 2),
      generatedAt: new Date().toISOString().slice(0, 10),
      summary: {
        yearlyPremium: Number(res.outBinds?.outAnnualPrem || 0),
        totalPaidPremium: Number(res.outBinds?.outTotalPrem || 0),
        peakDeathBenefit,
        finalSurrenderValue: lastRow ? lastRow.surrenderValue : 0,
        maturityValue: finalMaturityValue
      },
      rows
    };
  } catch (err: any) {
    const msg = String(err?.message || 'Failed to build Endowment Benefit Illustration');
    const m = msg.match(/ORA-207\d\d:\s*([^\n]+)/);
    throw new Error(m ? m[1].trim() : msg);
  } finally {
    if (connection) await releaseConnection(connection);
  }
}

/**
 * Generates a formatted, multi-page A4 PDF Buffer for the Endowment Benefit Illustration.
 */
export async function generateEndowmentIllustrationPdf(
  bi: EndowmentBenefitIllustration
): Promise<Buffer> {
  const sysCurr = await getSystemCurrency();
  const curr = sysCurr.code;
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 36, bufferPages: true });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const pageWidth = doc.page.width - 72; // 595.28 - 72 = 523.28
    const leftX = 36;

    // 1. Header Banner
    doc.rect(leftX, 32, pageWidth, 62).fill('#0f172a');
    doc.fillColor('#38bdf8').font('Helvetica-Bold').fontSize(9).text('KINSURE LIFE PLATFORM', leftX + 16, 44);
    doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(15).text('ENDOWMENT POLICY BENEFIT ILLUSTRATION', leftX + 16, 58);
    doc
      .fillColor('#cbd5e1')
      .font('Helvetica')
      .fontSize(8.5)
      .text(`Generated: ${bi.generatedAt}`, leftX + pageWidth - 130, 46, { width: 116, align: 'right' });
    doc
      .fillColor('#94a3b8')
      .fontSize(8)
      .text(`Plan: ${bi.prodCode}`, leftX + pageWidth - 130, 60, { width: 116, align: 'right' });

    // 2. Policy & Prospect Details Box
    let y = 106;
    doc.rect(leftX, y, pageWidth, 74).fillAndStroke('#f8fafc', '#cbd5e1');
    const colW = pageWidth / 3;
    const fields = [
      { label: 'Prospect / Life Assured', val: bi.prospectName },
      { label: 'Endowment Plan', val: `${bi.prodCode} — ${bi.prodName}` },
      { label: 'Entry Age / Gender', val: `${bi.entryAge} Years / ${bi.gender === 'F' ? 'Female' : bi.gender === 'M' ? 'Male' : 'Other'}` },
      { label: 'Policy Term', val: `${bi.policyTerm} Years` },
      { label: 'Sum Assured', val: `${curr} ${fmtMoney(bi.sumAssured)}` },
      { label: 'Surrender Basis', val: `Paid Premium x ${bi.surrenderFactor} (${Math.round(bi.surrenderFactor * 100)}%)` }
    ];
    fields.forEach((f, idx) => {
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      const fx = leftX + 12 + col * colW;
      const fy = y + 10 + row * 32;
      doc.fillColor('#64748b').font('Helvetica-Bold').fontSize(7.5).text(f.label.toUpperCase(), fx, fy, { width: colW - 18, lineBreak: false });
      doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(8.8).text(f.val, fx, fy + 11, { width: colW - 18, height: 14, ellipsis: true, lineBreak: false });
    });

    // 3. Year-by-Year Tabular Projection
    y += 90;
    doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(10).text('Year-by-Year Benefit Illustration Schedule', leftX, y);
    y += 16;

    const cols = [
      { key: 'policyYear', label: 'Yr', width: 24, align: 'center' as const },
      { key: 'attainedAge', label: 'Age', width: 26, align: 'center' as const },
      { key: 'yearlyPremium', label: 'Yrly Prem', width: 62, align: 'right' as const },
      { key: 'cumulativePaidPremium', label: 'Cum. Paid', width: 66, align: 'right' as const },
      { key: 'accumulatedReversionaryBonus', label: 'Rev. Bonus', width: 68, align: 'right' as const },
      { key: 'terminalBonus', label: 'Term. Bonus', width: 66, align: 'right' as const },
      { key: 'deathBenefit', label: 'Death Benefit', width: 70, align: 'right' as const },
      { key: 'surrenderValue', label: 'Surr. (x0.65)', width: 69, align: 'right' as const },
      { key: 'maturityValue', label: 'Maturity Val', width: 72, align: 'right' as const }
    ];

    const drawTableHeader = (startY: number): number => {
      doc.rect(leftX, startY, pageWidth, 22).fill('#1e3a8a');
      let cx = leftX;
      cols.forEach((c) => {
        doc
          .fillColor('#ffffff')
          .font('Helvetica-Bold')
          .fontSize(7.8)
          .text(c.label, cx + 4, startY + 7, { width: c.width - 8, align: c.align });
        cx += c.width;
      });
      return startY + 22;
    };

    y = drawTableHeader(y);
    const rowH = 18;
    const pageBottom = doc.page.height - 64;

    bi.rows.forEach((r, idx) => {
      if (y + rowH > pageBottom) {
        doc.addPage();
        y = drawTableHeader(36);
      }
      const isMaturity = r.policyYear === bi.policyTerm;
      const bg = isMaturity ? '#ecfdf5' : idx % 2 === 0 ? '#ffffff' : '#f8fafc';
      doc.rect(leftX, y, pageWidth, rowH).fillAndStroke(bg, '#e2e8f0');

      let cx = leftX;
      const vals = [
        String(r.policyYear),
        String(r.attainedAge),
        fmtMoney(r.yearlyPremium),
        fmtMoney(r.cumulativePaidPremium),
        fmtMoney(r.accumulatedReversionaryBonus),
        r.terminalBonus > 0 ? fmtMoney(r.terminalBonus) : '-',
        fmtMoney(r.deathBenefit),
        fmtMoney(r.surrenderValue),
        r.maturityValue > 0 ? fmtMoney(r.maturityValue) : '-'
      ];
      cols.forEach((c, ci) => {
        doc
          .fillColor(isMaturity && ci === 8 ? '#047857' : '#1e293b')
          .font(isMaturity ? 'Helvetica-Bold' : 'Helvetica')
          .fontSize(7.2)
          .text(vals[ci], cx + 2, y + 5, { width: c.width - 4, align: c.align });
        cx += c.width;
      });
      y += rowH;
    });

    y += 12;

    // 4. Actuarial Notes & Disclaimer
    if (y + 42 > doc.page.height - 36) {
      doc.addPage();
      y = 36;
    }
    doc
      .fillColor('#475569')
      .font('Helvetica')
      .fontSize(7.5)
      .text(
        `Notes: 1) Surrender Value is illustrated at ${Math.round(bi.surrenderFactor * 100)}% of Cumulative Paid Premiums (Paid Premium x ${bi.surrenderFactor}). ` +
          `2) Death Benefit is payable upon death of the Life Assured during the policy term, subject to policy terms & conditions. ` +
          `3) Maturity Value equals the Guaranteed Sum Assured payable upon survival to the end of the ${bi.policyTerm}-year policy term. ` +
          `4) This benefit illustration is indicative for Quick Quote review and does not constitute a binding insurance contract.`,
        leftX,
        y,
        { width: pageWidth, lineGap: 2.5 }
      );

    // Page Numbers (disable bottom margin temporarily so footer never creates a blank overflow page)
    const range = doc.bufferedPageRange();
    for (let i = 0; i < range.count; i++) {
      doc.switchToPage(i);
      const savedBottom = doc.page.margins.bottom;
      doc.page.margins.bottom = 0;
      doc
        .fillColor('#94a3b8')
        .font('Helvetica')
        .fontSize(7.5)
        .text(
          `KINSURE LIFE PLATFORM — Endowment Benefit Illustration  |  Page ${i + 1} of ${range.count}`,
          leftX,
          doc.page.height - 26,
          { width: pageWidth, align: 'center', lineBreak: false }
        );
      doc.page.margins.bottom = savedBottom;
    }

    doc.end();
  });
}

// ============================================================================
// VARIABLE UNIVERSAL LIFE (VUL) BENEFIT ILLUSTRATION (Escalation + Fund-Linked)
// ============================================================================

export interface VulFundAllocationInput {
  fundCode: string;
  fundName?: string;
  riskProfile?: string;
  navPrice?: number;
  allocPct: number;
  year1AllocatedAmt?: number;
  year1EstUnits?: number;
}

export interface VulBenefitIllustrationInput {
  prospectName?: string;
  prodCode: string;
  age: number;
  gender?: string;
  term: number;
  sumAssured: number;
  initialPremium?: number;
  escalationRate?: number;
  escalationType?: 'COMPOUND' | 'SIMPLE' | string;
  escalationMaxYears?: number;
  deathBenefitOption?: 'OPTION_A' | 'OPTION_B' | string;
  lowRate?: number;
  highRate?: number;
  withdrawalStartYear?: number;
  withdrawalAnnualAmount?: number;
  redirectionNote?: string;
  fundAllocations?: VulFundAllocationInput[];
}

export interface VulBenefitIllustrationRow {
  policyYear: number;
  attainedAge: number;
  yearlyPremium: number;
  cumulativePremium: number;
  allocChargePct: number;
  allocChargeAmt: number;
  netInvestedPrem: number;
  adminFee: number;
  mortalityChargeLow: number;
  mortalityChargeHigh: number;
  fmcLow: number;
  fmcHigh: number;
  plannedWithdrawalLow: number;
  plannedWithdrawalHigh: number;
  surrenderChargePct: number;
  redemptionChargeLow: number;
  redemptionChargeHigh: number;
  fundValueLow: number;
  surrenderValueLow: number;
  deathBenefitLow: number;
  fundValueHigh: number;
  surrenderValueHigh: number;
  deathBenefitHigh: number;
  maturityValueLow: number;
  maturityValueHigh: number;
}

export interface VulBenefitIllustration {
  prospectName: string;
  prodCode: string;
  prodName: string;
  entryAge: number;
  gender: string;
  policyTerm: number;
  sumAssured: number;
  initialAnnualPremium: number;
  escalationRate: number;
  escalationType: string;
  deathBenefitOption: string;
  lowReturnRate: number;
  highReturnRate: number;
  withdrawalStartYear: number;
  withdrawalAnnualAmount: number;
  totalProjectedWithdrawn: number;
  redirectionNote?: string;
  totalProjectedPremium: number;
  maturityValueLow: number;
  maturityValueHigh: number;
  generatedAt: string;
  fundAllocations: VulFundAllocationInput[];
  rows: VulBenefitIllustrationRow[];
}

/**
 * Builds year-by-year Variable Universal Life (VUL) Benefit Illustration
 * with Escalation Premium Logic & Dual-Rate Fund Projections via PKG_VUL_ILLUSTRATION.SP_BUILD_VUL_BI
 */
export async function buildVulBenefitIllustration(
  input: VulBenefitIllustrationInput
): Promise<VulBenefitIllustration> {
  let connection: oracledb.Connection | null = null;
  try {
    connection = await getConnection();
    const prodCode = String(input.prodCode || '').trim().toUpperCase();

    const res = await connection.execute<{
      outProdName: string;
      outInitPrem: number;
      outEscRate: number;
      outEscType: string;
      outDeathOpt: string;
      outLowRate: number;
      outHighRate: number;
      outTotalPrem: number;
      outTotalWithdrawn: number;
      outMatLow: number;
      outMatHigh: number;
      cursor: oracledb.ResultSet<any>;
    }>(
      `BEGIN
         PKG_VUL_ILLUSTRATION.SP_BUILD_VUL_BI(
           P_PROD_CODE           => :prodCode,
           P_AGE                 => :age,
           P_GENDER              => :gender,
           P_TERM                => :term,
           P_SUM_ASSURED         => :sumAssured,
           P_INITIAL_PREMIUM     => :initPrem,
           P_ESCALATION_RATE     => :escRate,
           P_ESCALATION_TYPE     => :escType,
           P_ESCALATION_MAX_YRS  => :escMaxYrs,
           P_DEATH_BENEFIT_OPT   => :deathOpt,
           P_LOW_RATE            => :lowRate,
           P_HIGH_RATE           => :highRate,
           P_WITHDRAWAL_START_YR => :wdStartYr,
           P_WITHDRAWAL_ANNUAL   => :wdAnnual,
           P_OUT_PROD_NAME       => :outProdName,
           P_OUT_INITIAL_PREM    => :outInitPrem,
           P_OUT_ESCALATION_RATE => :outEscRate,
           P_OUT_ESCALATION_TYPE => :outEscType,
           P_OUT_DEATH_OPT       => :outDeathOpt,
           P_OUT_LOW_RATE        => :outLowRate,
           P_OUT_HIGH_RATE       => :outHighRate,
           P_OUT_TOTAL_PREM      => :outTotalPrem,
           P_OUT_TOTAL_WITHDRAWN => :outTotalWithdrawn,
           P_OUT_MATURITY_LOW    => :outMatLow,
           P_OUT_MATURITY_HIGH   => :outMatHigh,
           P_CURSOR              => :cursor
         );
       END;`,
      {
        prodCode,
        age: Number(input.age || 30),
        gender: String(input.gender || 'M').trim().toUpperCase(),
        term: Number(input.term || 15),
        sumAssured: Number(input.sumAssured || 0),
        initPrem: input.initialPremium && Number(input.initialPremium) > 0 ? Number(input.initialPremium) : null,
        escRate: input.escalationRate !== undefined && input.escalationRate !== null ? Number(input.escalationRate) : null,
        escType: input.escalationType ? String(input.escalationType).toUpperCase() : null,
        escMaxYrs: input.escalationMaxYears && Number(input.escalationMaxYears) > 0 ? Number(input.escalationMaxYears) : null,
        deathOpt: input.deathBenefitOption ? String(input.deathBenefitOption).toUpperCase() : null,
        lowRate: input.lowRate !== undefined && input.lowRate !== null ? Number(input.lowRate) : null,
        highRate: input.highRate !== undefined && input.highRate !== null ? Number(input.highRate) : null,
        wdStartYr: input.withdrawalStartYear && Number(input.withdrawalStartYear) > 0 ? Number(input.withdrawalStartYear) : null,
        wdAnnual: input.withdrawalAnnualAmount && Number(input.withdrawalAnnualAmount) > 0 ? Number(input.withdrawalAnnualAmount) : 0,
        outProdName: { dir: oracledb.BIND_OUT, type: oracledb.STRING, maxSize: 200 },
        outInitPrem: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        outEscRate: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        outEscType: { dir: oracledb.BIND_OUT, type: oracledb.STRING, maxSize: 20 },
        outDeathOpt: { dir: oracledb.BIND_OUT, type: oracledb.STRING, maxSize: 20 },
        outLowRate: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        outHighRate: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        outTotalPrem: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        outTotalWithdrawn: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        outMatLow: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        outMatHigh: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        cursor: { dir: oracledb.BIND_OUT, type: oracledb.CURSOR }
      },
      { outFormat: oracledb.OUT_FORMAT_OBJECT }
    );

    const rs = res.outBinds!.cursor;
    const rawRows: any[] = [];
    try {
      let chunk: any[];
      while ((chunk = await rs.getRows(100)) && chunk.length > 0) {
        rawRows.push(...chunk);
      }
    } finally {
      await rs.close();
    }

    // Load linked product fund allocations + current NAV & compute Year-1 allocated amount & estimated units
    let fundAllocations: VulFundAllocationInput[] = input.fundAllocations || [];
    const yr1NetInv = rawRows.length > 0 ? Number(rawRows[0].NET_INVESTED_PREM || 0) : 0;

    const allFundsRes = await connection.execute<any>(
      `SELECT FUND_CODE, FUND_NAME, RISK_PROFILE, NAV_PRICE FROM T_ULIP_FUND_MASTER WHERE IS_ACTIVE = 'Y'`,
      {},
      { outFormat: oracledb.OUT_FORMAT_OBJECT }
    );
    const fundMap = new Map<string, any>((allFundsRes.rows || []).map((f: any) => [String(f.FUND_CODE).toUpperCase(), f]));

    if (fundAllocations.length === 0) {
      const fRes = await connection.execute<any>(
        `SELECT f.FUND_CODE, f.DEFAULT_ALLOC_PCT, m.FUND_NAME, m.RISK_PROFILE, m.NAV_PRICE
           FROM MTBL_VUL_PROD_FUND f
           LEFT JOIN T_ULIP_FUND_MASTER m ON UPPER(m.FUND_CODE) = UPPER(f.FUND_CODE)
          WHERE UPPER(f.PROD_CODE) = UPPER(:prodCode) AND f.IS_ACTIVE = 'Y'
          ORDER BY f.DEFAULT_ALLOC_PCT DESC`,
        { prodCode },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      fundAllocations = (fRes.rows || []).map((r: any) => ({
        fundCode: r.FUND_CODE,
        fundName: r.FUND_NAME || r.FUND_CODE,
        riskProfile: r.RISK_PROFILE || 'MODERATE',
        navPrice: Number(r.NAV_PRICE || 10),
        allocPct: Number(r.DEFAULT_ALLOC_PCT || 0)
      }));
    }

    fundAllocations = fundAllocations.map((f) => {
      const m = fundMap.get(String(f.fundCode || '').toUpperCase());
      const nav = Number(f.navPrice || m?.NAV_PRICE || 10);
      const yr1Amt = Math.round(yr1NetInv * (Number(f.allocPct || 0) / 100) * 100) / 100;
      const yr1Units = nav > 0 ? Math.round((yr1Amt / nav) * 10000) / 10000 : 0;
      return {
        ...f,
        fundName: f.fundName || m?.FUND_NAME || f.fundCode,
        riskProfile: f.riskProfile || m?.RISK_PROFILE || 'MODERATE',
        navPrice: nav,
        year1AllocatedAmt: yr1Amt,
        year1EstUnits: yr1Units
      };
    });

    const rows: VulBenefitIllustrationRow[] = rawRows.map((r) => ({
      policyYear: Number(r.POLICY_YEAR),
      attainedAge: Number(r.ATTAINED_AGE),
      yearlyPremium: Number(r.YEARLY_PREMIUM || 0),
      cumulativePremium: Number(r.CUMULATIVE_PREMIUM || 0),
      allocChargePct: Number(r.ALLOC_CHARGE_PCT || 0),
      allocChargeAmt: Number(r.ALLOC_CHARGE_AMT || 0),
      netInvestedPrem: Number(r.NET_INVESTED_PREM || 0),
      adminFee: Number(r.ADMIN_FEE || 0),
      mortalityChargeLow: Number(r.MORTALITY_CHARGE_LOW || 0),
      mortalityChargeHigh: Number(r.MORTALITY_CHARGE_HIGH || 0),
      fmcLow: Number(r.FMC_LOW || 0),
      fmcHigh: Number(r.FMC_HIGH || 0),
      plannedWithdrawalLow: Number(r.PLANNED_WITHDRAWAL_LOW || 0),
      plannedWithdrawalHigh: Number(r.PLANNED_WITHDRAWAL_HIGH || 0),
      surrenderChargePct: Number(r.SURRENDER_CHARGE_PCT || 0),
      redemptionChargeLow: Number(r.REDEMPTION_CHARGE_LOW || 0),
      redemptionChargeHigh: Number(r.REDEMPTION_CHARGE_HIGH || 0),
      fundValueLow: Number(r.FUND_VALUE_LOW || 0),
      surrenderValueLow: Number(r.SURRENDER_VALUE_LOW || 0),
      deathBenefitLow: Number(r.DEATH_BENEFIT_LOW || 0),
      fundValueHigh: Number(r.FUND_VALUE_HIGH || 0),
      surrenderValueHigh: Number(r.SURRENDER_VALUE_HIGH || 0),
      deathBenefitHigh: Number(r.DEATH_BENEFIT_HIGH || 0),
      maturityValueLow: Number(r.MATURITY_VALUE_LOW || 0),
      maturityValueHigh: Number(r.MATURITY_VALUE_HIGH || 0)
    }));

    return {
      prospectName: String(input.prospectName || 'Valued Prospect').trim(),
      prodCode,
      prodName: res.outBinds!.outProdName || prodCode,
      entryAge: Number(input.age || 30),
      gender: String(input.gender || 'M').toUpperCase(),
      policyTerm: Number(input.term || rows.length || 15),
      sumAssured: Number(input.sumAssured || 0),
      initialAnnualPremium: Number(res.outBinds!.outInitPrem || 0),
      escalationRate: Number(res.outBinds!.outEscRate || 0),
      escalationType: res.outBinds!.outEscType || 'COMPOUND',
      deathBenefitOption: res.outBinds!.outDeathOpt || 'OPTION_B',
      lowReturnRate: Number(res.outBinds!.outLowRate || 4),
      highReturnRate: Number(res.outBinds!.outHighRate || 8),
      withdrawalStartYear: Number(input.withdrawalStartYear || 6),
      withdrawalAnnualAmount: Number(input.withdrawalAnnualAmount || 0),
      totalProjectedWithdrawn: Number(res.outBinds!.outTotalWithdrawn || 0),
      redirectionNote: input.redirectionNote || undefined,
      totalProjectedPremium: Number(res.outBinds!.outTotalPrem || 0),
      maturityValueLow: Number(res.outBinds!.outMatLow || 0),
      maturityValueHigh: Number(res.outBinds!.outMatHigh || 0),
      generatedAt: new Date().toISOString().slice(0, 10),
      fundAllocations,
      rows
    };
  } finally {
    await releaseConnection(connection);
  }
}

/**
 * Generates a landscape PDF for the Variable Universal Life (VUL) Benefit Illustration
 */
export async function generateVulIllustrationPdf(bi: VulBenefitIllustration): Promise<Buffer> {
  const cur = await getSystemCurrency();
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 28, bufferPages: true });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const pageWidth = doc.page.width - 56;
    const leftX = 28;
    let y = 26;

    // 1. Header Banner
    doc.roundedRect(leftX, y, pageWidth, 56, 6).fill('#0f172a');
    doc
      .fillColor('#ffffff')
      .font('Helvetica-Bold')
      .fontSize(14)
      .text('KINSURE LIFE — VARIABLE UNIVERSAL LIFE (VUL) BENEFIT ILLUSTRATION', leftX + 14, y + 12, { width: pageWidth - 180 });
    doc
      .fillColor('#94a3b8')
      .font('Helvetica')
      .fontSize(8.5)
      .text(
        `Fund-Linked Escalation Premium Projection  |  ${bi.prodCode} - ${bi.prodName}  |  Currency: ${cur}`,
        leftX + 14,
        y + 33
      );
    doc
      .fillColor('#38bdf8')
      .font('Helvetica-Bold')
      .fontSize(8.5)
      .text(`Generated: ${bi.generatedAt}`, leftX + pageWidth - 140, y + 14, { width: 126, align: 'right' });

    y += 66;

    // 2. Policy & Escalation Parameters Bar
    doc.roundedRect(leftX, y, pageWidth, 42, 5).fill('#f8fafc').strokeColor('#cbd5e1').lineWidth(0.75).stroke();
    const metaItems = [
      `Prospect: ${bi.prospectName}`,
      `Age / Gender: ${bi.entryAge} yrs / ${bi.gender}`,
      `Term: ${bi.policyTerm} yrs`,
      `Sum Assured: ${cur} ${fmtMoney(bi.sumAssured)}`,
      `Yr-1 Premium: ${cur} ${fmtMoney(bi.initialAnnualPremium)}`,
      `Escalation: ${bi.escalationRate}% (${bi.escalationType})`,
      `Death Benefit: ${bi.deathBenefitOption === 'OPTION_B' ? 'Option B (SA + FV)' : 'Option A (Max SA, FV)'}`
    ];
    doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(8).text(metaItems.slice(0, 4).join('   |   '), leftX + 10, y + 9, { width: pageWidth - 20 });
    doc.fillColor('#334155').font('Helvetica').fontSize(8).text(metaItems.slice(4).join('   |   '), leftX + 10, y + 24, { width: pageWidth - 20 });

    y += 50;

    // 3. Fund Allocation & Units Strip
    if (bi.fundAllocations.length > 0) {
      const fundText = bi.fundAllocations
        .map((f) => `${f.fundCode}: ${f.allocPct}% (NAV ${f.navPrice ?? '-'}, Yr-1 Est. ${f.year1EstUnits ?? 0} units)`)
        .join('   •   ');
      doc.fillColor('#0f766e').font('Helvetica-Bold').fontSize(7.4).text(`Premium Fund Allocation & Yr-1 Units:  ${fundText}`, leftX + 2, y);
      y += 12;
    }
    if (bi.withdrawalAnnualAmount > 0 || bi.redirectionNote) {
      const extraNote = [
        bi.withdrawalAnnualAmount > 0
          ? `Planned Partial Withdrawal: ${cur} ${fmtMoney(bi.withdrawalAnnualAmount)}/yr from Policy Year ${bi.withdrawalStartYear}`
          : '',
        bi.redirectionNote ? `Premium Redirection Plan: ${bi.redirectionNote}` : ''
      ].filter(Boolean).join('   |   ');
      doc.fillColor('#9a3412').font('Helvetica-Bold').fontSize(7.4).text(extraNote, leftX + 2, y);
      y += 12;
    }

    // 4. Tabular Year-by-Year Schedule
    const cols: Array<{ label: string; width: number; align: 'left' | 'right' | 'center' }> = [
      { label: 'Yr', width: 22, align: 'center' },
      { label: 'Age', width: 24, align: 'center' },
      { label: `Escalated Prem\n(${cur})`, width: 68, align: 'right' },
      { label: `Net Invested\n(${cur})`, width: 66, align: 'right' },
      { label: `Charges\n(${cur})`, width: 60, align: 'right' },
      { label: `Withdrawal\n(${cur})`, width: 64, align: 'right' },
      { label: `Fund Val @${bi.lowReturnRate}%\n(${cur})`, width: 78, align: 'right' },
      { label: `Net Redeem @${bi.lowReturnRate}%\n(${cur})`, width: 78, align: 'right' },
      { label: `Death Ben @${bi.lowReturnRate}%\n(${cur})`, width: 78, align: 'right' },
      { label: `Fund Val @${bi.highReturnRate}%\n(${cur})`, width: 82, align: 'right' },
      { label: `Net Redeem @${bi.highReturnRate}%\n(${cur})`, width: 82, align: 'right' },
      { label: `Death Ben @${bi.highReturnRate}%\n(${cur})`, width: 84, align: 'right' }
    ];

    const drawHeader = (hy: number) => {
      doc.rect(leftX, hy, pageWidth, 24).fill('#1e293b');
      let cx = leftX;
      cols.forEach((c) => {
        doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(6.6).text(c.label, cx + 2, hy + 4, { width: c.width - 4, align: c.align });
        cx += c.width;
      });
      return hy + 24;
    };

    y = drawHeader(y);
    const rowH = 16;

    bi.rows.forEach((r, idx) => {
      if (y + rowH > doc.page.height - 46) {
        doc.addPage();
        y = drawHeader(28);
      }
      const isMat = r.policyYear === bi.policyTerm;
      const bg = isMat ? '#ecfdf5' : idx % 2 === 0 ? '#ffffff' : '#f8fafc';
      doc.rect(leftX, y, pageWidth, rowH).fill(bg).strokeColor('#e2e8f0').lineWidth(0.35).stroke();

      const totalCharges = r.allocChargeAmt + r.adminFee + r.mortalityChargeLow + r.fmcLow;
      const vals = [
        String(r.policyYear),
        String(r.attainedAge),
        fmtMoney(r.yearlyPremium),
        fmtMoney(r.netInvestedPrem),
        fmtMoney(totalCharges),
        r.plannedWithdrawalHigh > 0 ? fmtMoney(r.plannedWithdrawalHigh) : '-',
        fmtMoney(r.fundValueLow),
        fmtMoney(r.surrenderValueLow),
        fmtMoney(r.deathBenefitLow),
        fmtMoney(r.fundValueHigh),
        fmtMoney(r.surrenderValueHigh),
        fmtMoney(r.deathBenefitHigh)
      ];

      let cx = leftX;
      cols.forEach((c, ci) => {
        doc
          .fillColor(isMat && (ci === 6 || ci === 9) ? '#047857' : '#1e293b')
          .font(isMat ? 'Helvetica-Bold' : 'Helvetica')
          .fontSize(6.8)
          .text(vals[ci], cx + 2, y + 4.5, { width: c.width - 4, align: c.align });
        cx += c.width;
      });
      y += rowH;
    });

    y += 10;
    if (y + 34 > doc.page.height - 34) {
      doc.addPage();
      y = 28;
    }
    doc
      .fillColor('#475569')
      .font('Helvetica')
      .fontSize(7)
      .text(
        `Notes: 1) Escalation Premium increases annually at ${bi.escalationRate}% (${bi.escalationType}) from Year 1 initial premium. ` +
          `2) Projected investment returns of ${bi.lowReturnRate}% (Conservative) and ${bi.highReturnRate}% (Optimistic) are non-guaranteed and depend on underlying fund NAV performance. ` +
          `3) Total Charges include Allocation Charge, Policy Admin Fee, Mortality/COI Charge, and Fund Management Charge (FMC). Surrender Value reflects applicable year-wise surrender charges.`,
        leftX,
        y,
        { width: pageWidth, lineGap: 2 }
      );

    const range = doc.bufferedPageRange();
    for (let i = 0; i < range.count; i++) {
      doc.switchToPage(i);
      const savedBottom = doc.page.margins.bottom;
      doc.page.margins.bottom = 0;
      doc
        .fillColor('#94a3b8')
        .font('Helvetica')
        .fontSize(7)
        .text(
          `KINSURE LIFE PLATFORM — Variable Universal Life Benefit Illustration  |  Page ${i + 1} of ${range.count}`,
          leftX,
          doc.page.height - 20,
          { width: pageWidth, align: 'center', lineBreak: false }
        );
      doc.page.margins.bottom = savedBottom;
    }

    doc.end();
  });
}

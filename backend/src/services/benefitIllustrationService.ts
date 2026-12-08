import oracledb from 'oracledb';
import PDFDocument from 'pdfkit';
import { getConnection, releaseConnection } from '../config/database';
import { getSystemCurrency } from '../config/currency';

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

    const rows: BenefitIllustrationRow[] = rawRows.map((r) => ({
      policyYear: Number(r.POLICY_YEAR),
      attainedAge: Number(r.ATTAINED_AGE),
      yearlyPremium: Number(r.YEARLY_PREMIUM || 0),
      cumulativePaidPremium: Number(r.CUMULATIVE_PAID_PREMIUM || 0),
      deathBenefit: Number(r.DEATH_BENEFIT || 0),
      surrenderValue: Number(r.SURRENDER_VALUE || 0),
      maturityValue: Number(r.MATURITY_VALUE || 0)
    }));

    const lastRow = rows[rows.length - 1];
    const peakDeathBenefit = rows.reduce((m, r) => Math.max(m, r.deathBenefit), 0);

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
        maturityValue: Number(res.outBinds?.outMaturityVal || input.sumAssured || 0)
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

    // 3. KPI Summary Strip
    y += 86;
    const kpiW = (pageWidth - 18) / 4;
    const kpis = [
      { label: 'YEARLY PREMIUM', val: `${curr} ${fmtMoney(bi.summary.yearlyPremium)}`, bg: '#eff6ff', border: '#93c5fd', color: '#1d4ed8' },
      { label: 'TOTAL PAID PREMIUM', val: `${curr} ${fmtMoney(bi.summary.totalPaidPremium)}`, bg: '#f8fafc', border: '#cbd5e1', color: '#0f172a' },
      { label: 'DEATH BENEFIT', val: `${curr} ${fmtMoney(bi.summary.peakDeathBenefit)}`, bg: '#f5f3ff', border: '#c4b5fd', color: '#6d28d9' },
      { label: 'MATURITY VALUE', val: `${curr} ${fmtMoney(bi.summary.maturityValue)}`, bg: '#ecfdf5', border: '#6ee7b7', color: '#047857' }
    ];
    kpis.forEach((k, idx) => {
      const kx = leftX + idx * (kpiW + 6);
      doc.rect(kx, y, kpiW, 42).fillAndStroke(k.bg, k.border);
      doc.fillColor('#475569').font('Helvetica-Bold').fontSize(7).text(k.label, kx + 8, y + 8, { width: kpiW - 16 });
      doc.fillColor(k.color).font('Helvetica-Bold').fontSize(10.5).text(k.val, kx + 8, y + 21, { width: kpiW - 16 });
    });

    // 4. Year-by-Year Tabular Projection
    y += 56;
    doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(10).text('Year-by-Year Benefit Illustration Schedule', leftX, y);
    y += 16;

    const cols = [
      { key: 'policyYear', label: 'Year', width: 38, align: 'center' as const },
      { key: 'attainedAge', label: 'Age', width: 38, align: 'center' as const },
      { key: 'yearlyPremium', label: 'Yearly Premium', width: 84, align: 'right' as const },
      { key: 'cumulativePaidPremium', label: 'Cumulative Paid', width: 92, align: 'right' as const },
      { key: 'deathBenefit', label: 'Death Benefit', width: 90, align: 'right' as const },
      { key: 'surrenderValue', label: 'Surrender (x0.65)', width: 91, align: 'right' as const },
      { key: 'maturityValue', label: 'Maturity Value', width: 90, align: 'right' as const }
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
        fmtMoney(r.deathBenefit),
        fmtMoney(r.surrenderValue),
        r.maturityValue > 0 ? fmtMoney(r.maturityValue) : '-'
      ];
      cols.forEach((c, ci) => {
        doc
          .fillColor(isMaturity && ci === 6 ? '#047857' : '#1e293b')
          .font(isMaturity ? 'Helvetica-Bold' : 'Helvetica')
          .fontSize(8)
          .text(vals[ci], cx + 4, y + 5, { width: c.width - 8, align: c.align });
        cx += c.width;
      });
      y += rowH;
    });

    // Totals Footer Row
    if (y + 24 > pageBottom) {
      doc.addPage();
      y = drawTableHeader(36);
    }
    doc.rect(leftX, y, pageWidth, 22).fillAndStroke('#e0e7ff', '#818cf8');
    let cx = leftX;
    const totalVals = [
      'TOTAL',
      '-',
      fmtMoney(bi.summary.totalPaidPremium),
      fmtMoney(bi.summary.totalPaidPremium),
      fmtMoney(bi.summary.peakDeathBenefit),
      fmtMoney(bi.summary.finalSurrenderValue),
      fmtMoney(bi.summary.maturityValue)
    ];
    cols.forEach((c, ci) => {
      doc
        .fillColor('#1e1b4b')
        .font('Helvetica-Bold')
        .fontSize(8)
        .text(totalVals[ci], cx + 4, y + 7, { width: c.width - 8, align: c.align });
      cx += c.width;
    });
    y += 32;

    // 5. Actuarial Notes & Disclaimer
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

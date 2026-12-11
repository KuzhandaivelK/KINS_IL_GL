import Tesseract from 'tesseract.js';

export interface OcrExtractedCustomerFields {
  detectedDocType: string;
  kycIdType: string;
  kycIdNumber?: string;
  kycTaxId?: string;
  kycIdIssueDate?: string;
  kycIdExpiryDate?: string;
  customerName?: string;
  firstName?: string;
  middleName?: string;
  lastName?: string;
  dob?: string;
  gender?: 'M' | 'F' | 'O';
  fatherSpouseName?: string;
  nationality?: string;
  address?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  country?: string;
  phone?: string;
  email?: string;
}

export interface OcrScanResult {
  rawText: string;
  extractionMethod: 'PDF_TEXT' | 'PDF_OCR' | 'IMAGE_OCR';
  confidence: number;
  extracted: OcrExtractedCustomerFields;
  autoFilledFieldCount: number;
}

/**
 * Extracts text from either a PDF buffer (embedded text first, screenshot OCR fallback)
 * or an image buffer (PNG/JPG/WEBP/BMP/TIFF) via Tesseract OCR.
 */
export async function extractTextFromDocument(
  buffer: Buffer,
  mimeType: string,
  originalName: string
): Promise<{ rawText: string; method: 'PDF_TEXT' | 'PDF_OCR' | 'IMAGE_OCR'; confidence: number }> {
  const isPdf = mimeType === 'application/pdf' || originalName.toLowerCase().endsWith('.pdf');

  if (isPdf) {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { PDFParse } = require('pdf-parse');
    const parser = new PDFParse({ data: buffer });
    try {
      const textResult = await parser.getText();
      const text = String(textResult?.text || '').trim();
      if (text.length >= 25) {
        return { rawText: text, method: 'PDF_TEXT', confidence: 98 };
      }

      // Scanned/image-only PDF fallback: render page 1 screenshot and run Tesseract OCR
      const shot = await parser.getScreenshot({ first: 1, scale: 2 });
      const imgData = shot?.pages?.[0]?.data;
      if (imgData) {
        const imgBuf = Buffer.from(imgData);
        const ocr = await Tesseract.recognize(imgBuf, 'eng');
        return {
          rawText: String(ocr.data?.text || '').trim(),
          method: 'PDF_OCR',
          confidence: Math.round(Number(ocr.data?.confidence || 75))
        };
      }
      return { rawText: text, method: 'PDF_TEXT', confidence: text ? 70 : 0 };
    } finally {
      try {
        await parser.destroy();
      } catch {
        // ignore cleanup errors
      }
    }
  }

  // Image OCR via Tesseract
  const ocr = await Tesseract.recognize(buffer, 'eng');
  return {
    rawText: String(ocr.data?.text || '').trim(),
    method: 'IMAGE_OCR',
    confidence: Math.round(Number(ocr.data?.confidence || 75))
  };
}

function normalizeDateToIso(raw: string): string | undefined {
  const cleaned = raw.trim().replace(/\s+/g, '');
  // YYYY-MM-DD or YYYY/MM/DD
  let m = cleaned.match(/^(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})$/);
  if (m) {
    const [, y, mo, d] = m;
    if (+mo >= 1 && +mo <= 12 && +d >= 1 && +d <= 31) {
      return `${y}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}`;
    }
  }
  // DD/MM/YYYY or DD-MM-YYYY or DD.MM.YYYY
  m = cleaned.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/);
  if (m) {
    const [, d, mo, y] = m;
    if (+mo >= 1 && +mo <= 12 && +d >= 1 && +d <= 31) {
      return `${y}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}`;
    }
  }
  // DD Mon YYYY (e.g., 15 Aug 1988 or 15-AUG-1988)
  const months: Record<string, string> = {
    JAN: '01', FEB: '02', MAR: '03', APR: '04', MAY: '05', JUN: '06',
    JUL: '07', AUG: '08', SEP: '09', OCT: '10', NOV: '11', DEC: '12'
  };
  m = raw.trim().toUpperCase().match(/(\d{1,2})[\s\-\/]+([A-Z]{3})[A-Z]*[\s\-\/,]+(\d{4})/);
  if (m && months[m[2]]) {
    return `${m[3]}-${months[m[2]]}-${m[1].padStart(2, '0')}`;
  }
  return undefined;
}

function splitFullName(fullName: string): { firstName: string; middleName?: string; lastName?: string } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return { firstName: parts[0] };
  if (parts.length === 2) return { firstName: parts[0], lastName: parts[1] };
  return {
    firstName: parts[0],
    middleName: parts.slice(1, -1).join(' '),
    lastName: parts[parts.length - 1]
  };
}

function cleanLine(s: string): string {
  return s.replace(/[|_~`]+/g, ' ').replace(/\s+/g, ' ').trim();
}

const INDIAN_STATES = [
  'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Delhi',
  'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jharkhand', 'Karnataka', 'Kerala',
  'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland',
  'Odisha', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura',
  'Uttar Pradesh', 'Uttarakhand', 'West Bengal', 'Puducherry', 'Chandigarh', 'Jammu and Kashmir'
];

/**
 * Parses raw OCR / PDF text from Aadhaar, PAN, Passport, Emirates ID, National ID, or Driving License
 * into structured Customer + KYC fields.
 */
export function parseKycText(rawText: string): OcrExtractedCustomerFields {
  const text = rawText.replace(/\r/g, '\n');
  const lines = text.split('\n').map(cleanLine).filter(Boolean);
  const upper = text.toUpperCase();

  const out: OcrExtractedCustomerFields = {
    detectedDocType: 'National ID',
    kycIdType: 'NATIONAL_ID'
  };

  // 1. Detect Document Type & ID Number
  const aadhaarMatch = text.match(/\b(\d{4}[\s\-]?\d{4}[\s\-]?\d{4})\b/);
  const panMatch = upper.match(/\b([A-Z]{5}\d{4}[A-Z])\b/);
  const emiratesMatch = text.match(/\b(784[\-\s]?\d{4}[\-\s]?\d{7}[\-\s]?\d)\b/);
  const passportNoMatch =
    upper.match(/PASSPORT\s*(?:NO|NUMBER|#)?[\s:.\-]*([A-Z0-9]{7,9})/i) ||
    upper.match(/\b([A-Z]\d{7})\b/);

  if (
    upper.includes('AADHAAR') ||
    upper.includes('UIDAI') ||
    upper.includes('UNIQUE IDENTIFICATION') ||
    upper.includes('GOVERNMENT OF INDIA') && aadhaarMatch
  ) {
    out.detectedDocType = 'Aadhaar Card';
    out.kycIdType = 'AADHAAR';
    if (aadhaarMatch) {
      const digits = aadhaarMatch[1].replace(/\D/g, '');
      out.kycIdNumber = `${digits.slice(0, 4)} ${digits.slice(4, 8)} ${digits.slice(8, 12)}`;
    }
    out.nationality = 'Indian';
    out.country = 'India';
  } else if (upper.includes('INCOME TAX DEPARTMENT') || upper.includes('PERMANENT ACCOUNT NUMBER') || panMatch) {
    out.detectedDocType = 'PAN Card';
    out.kycIdType = 'PAN';
    if (panMatch) {
      out.kycIdNumber = panMatch[1];
      out.kycTaxId = panMatch[1];
    }
    out.nationality = 'Indian';
    out.country = 'India';
  } else if (emiratesMatch || upper.includes('EMIRATES ID') || upper.includes('FEDERAL AUTHORITY FOR IDENTITY')) {
    out.detectedDocType = 'Emirates ID';
    out.kycIdType = 'EMIRATES_ID';
    if (emiratesMatch) out.kycIdNumber = emiratesMatch[1].replace(/\s+/g, '-');
    out.country = 'United Arab Emirates';
  } else if (upper.includes('PASSPORT') || /^P<[A-Z]{3}/m.test(upper)) {
    out.detectedDocType = 'Passport';
    out.kycIdType = 'PASSPORT';
    if (passportNoMatch) out.kycIdNumber = passportNoMatch[1];
  } else if (upper.includes('DRIVING LICEN')) {
    out.detectedDocType = 'Driving License';
    out.kycIdType = 'DRIVING_LICENSE';
    const dlMatch = upper.match(/(?:DL|LICEN[CS]E)\s*(?:NO|NUMBER|#)?[\s:.\-]*([A-Z0-9\-\/]{6,20})/);
    if (dlMatch) out.kycIdNumber = dlMatch[1];
  } else {
    // Generic National ID / Civil ID
    out.detectedDocType = 'National ID';
    out.kycIdType = 'NATIONAL_ID';
    const idMatch =
      text.match(/(?:NATIONAL\s*ID|CIVIL\s*ID|ID\s*NUMBER|ID\s*NO|IDENTITY\s*NO|CARD\s*NO)[\s:.\-#]*([A-Z0-9\-]{5,25})/i) ||
      aadhaarMatch;
    if (idMatch) out.kycIdNumber = idMatch[1].trim();
  }

  // Also capture PAN as Tax ID if present alongside another doc
  if (panMatch && !out.kycTaxId) {
    out.kycTaxId = panMatch[1];
  }

  // 2. Email & Mobile Phone
  const emailMatch = text.match(/\b([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})\b/);
  if (emailMatch) out.email = emailMatch[1].toLowerCase();

  const phoneMatch =
    text.match(/(?:MOBILE|PHONE|MOB|TEL|CONTACT)[\s:.\-]*(\+?\d[\d\s\-]{8,14}\d)/i) ||
    text.match(/\b((?:\+91[\s\-]?)?[6-9]\d{9})\b/);
  if (phoneMatch) {
    const cleanedPhone = phoneMatch[1].replace(/[^\d+]/g, '');
    if (cleanedPhone.length >= 10 && cleanedPhone.length <= 15) {
      out.phone = cleanedPhone;
    }
  }

  // 3. Date of Birth, Issue Date, Expiry Date
  const dobLabelMatch = text.match(
    /(?:DOB|D\.O\.B|DATE\s*OF\s*BIRTH|BIRTH\s*DATE)[\s:.\-]*(\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{4}|\d{4}[\/\-.]\d{1,2}[\/\-.]\d{1,2}|\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4})/i
  );
  if (dobLabelMatch) {
    out.dob = normalizeDateToIso(dobLabelMatch[1]);
  } else {
    const yobMatch = text.match(/(?:YEAR\s*OF\s*BIRTH|YOB)[\s:.\-]*(\d{4})/i);
    if (yobMatch) out.dob = `${yobMatch[1]}-01-01`;
  }

  const issueMatch = text.match(
    /(?:ISSUE\s*DATE|DATE\s*OF\s*ISSUE|ISSUED\s*ON)[\s:.\-]*(\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{4}|\d{4}[\/\-.]\d{1,2}[\/\-.]\d{1,2}|\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4})/i
  );
  if (issueMatch) out.kycIdIssueDate = normalizeDateToIso(issueMatch[1]);

  const expiryMatch = text.match(
    /(?:EXPIRY\s*DATE|DATE\s*OF\s*EXPIRY|VALID\s*UNTIL|VALID\s*THRU|EXPIRES)[\s:.\-]*(\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{4}|\d{4}[\/\-.]\d{1,2}[\/\-.]\d{1,2}|\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4})/i
  );
  if (expiryMatch) out.kycIdExpiryDate = normalizeDateToIso(expiryMatch[1]);

  // 4. Gender
  if (/\bFEMALE\b/i.test(text) || /(?:GENDER|SEX)[\s:.\-]*F\b/i.test(text)) {
    out.gender = 'F';
  } else if (/\bMALE\b/i.test(text) || /(?:GENDER|SEX)[\s:.\-]*M\b/i.test(text)) {
    out.gender = 'M';
  } else if (/\bTRANSGENDER\b|\bOTHER\b/i.test(text)) {
    out.gender = 'O';
  }

  // 5. Nationality
  const natMatch = text.match(/(?:NATIONALITY|CITIZENSHIP)[\s:.\-]*([A-Za-z\s]{3,35})/i);
  if (natMatch) {
    out.nationality = natMatch[1].split(/\n|,|DOB|SEX|GENDER/i)[0].trim();
  }

  // 6. Father / Spouse Name (S/O, D/O, W/O, C/O, Father's Name)
  const relMatch = text.match(/(?:S\/O|D\/O|W\/O|C\/O|FATHER(?:'S)?\s*NAME|HUSBAND(?:'S)?\s*NAME)[\s:.\-]*([A-Za-z][A-Za-z.\s]{2,60})/i);
  if (relMatch) {
    out.fatherSpouseName = relMatch[1].split(/\n|,|ADDRESS|DOB/i)[0].trim();
  }

  // 7. Full Name extraction
  const nameLabelMatch = text.match(/(?:FULL\s*NAME|HOLDER\s*NAME|NAME)[\s:.\-]+([A-Za-z][A-Za-z.\s]{2,60})/i);
  if (nameLabelMatch) {
    const candidate = nameLabelMatch[1].split(/\n|DOB|DATE|GENDER|SEX|FATHER|ADDRESS|ID\s*NO/i)[0].trim();
    if (candidate && !/GOVERNMENT|INDIA|AUTHORITY|DEPARTMENT|IDENTIFICATION|INCOME\s*TAX/i.test(candidate)) {
      out.customerName = candidate;
    }
  }

  // Heuristic for Aadhaar / PAN where Name is on the line right above DOB or S/O
  if (!out.customerName) {
    const dobIdx = lines.findIndex((l) => /(?:DOB|DATE\s*OF\s*BIRTH|YEAR\s*OF\s*BIRTH|YOB)/i.test(l));
    if (dobIdx > 0) {
      for (let i = dobIdx - 1; i >= Math.max(0, dobIdx - 3); i--) {
        const cand = lines[i];
        if (
          /^[A-Za-z][A-Za-z.\s]{2,50}$/.test(cand) &&
          !/GOVERNMENT|INDIA|UNIQUE|IDENTIFICATION|AUTHORITY|AADHAAR|INCOME|TAX|PERMANENT|CARD|DEPARTMENT|MALE|FEMALE/i.test(cand)
        ) {
          out.customerName = cand;
          break;
        }
      }
    }
  }

  if (out.customerName) {
    const parts = splitFullName(out.customerName);
    out.firstName = parts.firstName;
    if (parts.middleName) out.middleName = parts.middleName;
    if (parts.lastName) out.lastName = parts.lastName;
  }

  // 8. Address, City, State, Postal / PIN Code
  const addrIdx = lines.findIndex((l) => /^ADDRESS[\s:.\-]*/i.test(l) || /(?:S\/O|D\/O|W\/O|C\/O)/i.test(l));
  if (addrIdx >= 0) {
    const addrLines: string[] = [];
    const firstLine = lines[addrIdx].replace(/^ADDRESS[\s:.\-]*/i, '').trim();
    if (firstLine) addrLines.push(firstLine);
    for (let i = addrIdx + 1; i < Math.min(lines.length, addrIdx + 5); i++) {
      const l = lines[i];
      if (/^(?:VID|AADHAAR|MOBILE|PHONE|EMAIL|HELP@|WWW\.|HTTP)/i.test(l)) break;
      if (/^\d{4}\s?\d{4}\s?\d{4}$/.test(l)) break;
      addrLines.push(l);
      if (/\b\d{6}\b/.test(l)) break;
    }
    if (addrLines.length > 0) {
      out.address = addrLines.join(', ');
    }
  }

  // Postal / PIN code (6 digits for India, or explicit Postal/ZIP label)
  const pinMatch =
    text.match(/(?:PIN\s*CODE|POSTAL\s*CODE|ZIP\s*CODE|PIN)[\s:.\-]*(\d{5,6})/i) ||
    (out.address ? out.address.match(/\b([1-9]\d{5})\b/) : null) ||
    text.match(/\b([1-9]\d{5})\b/);
  if (pinMatch) {
    out.postalCode = pinMatch[1];
  }

  // State detection
  for (const st of INDIAN_STATES) {
    if (new RegExp(`\\b${st}\\b`, 'i').test(text)) {
      out.state = st;
      if (!out.country) out.country = 'India';
      break;
    }
  }

  // City detection from explicit label or token right before State
  const cityLabel = text.match(/(?:CITY|TOWN|DIST|DISTRICT)[\s:.\-]*([A-Za-z\s]{2,35})/i);
  if (cityLabel) {
    out.city = cityLabel[1].split(/\n|,|\d/)[0].trim();
  } else if (out.address && out.state) {
    const parts = out.address.split(',').map((p) => p.trim()).filter(Boolean);
    const stIdx = parts.findIndex((p) => p.toLowerCase().includes(out.state!.toLowerCase()));
    if (stIdx > 0) {
      const possibleCity = parts[stIdx - 1].replace(/\d+/g, '').trim();
      if (possibleCity.length >= 2 && possibleCity.length <= 35) {
        out.city = possibleCity;
      }
    }
  }

  return out;
}

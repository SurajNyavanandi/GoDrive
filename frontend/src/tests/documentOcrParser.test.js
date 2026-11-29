import { describe, it, expect } from 'vitest';
import {
  parseAadhaarText,
  parseDrivingLicenseText,
  parseAadhaarQrPayload,
  mergeExtractionResults,
} from '../utils/documentOcrScanner';

describe('KYC Document OCR & QR Parsers', () => {
  describe('parseAadhaarQrPayload', () => {
    it('extracts 12-digit Aadhaar and name from legacy UIDAI XML QR', () => {
      const xml =
        '<PrintLetterBarcodeData uid="543287654321" name="Ramesh Kumar Naidu" gender="M" yob="1991" co="S/O Venkat Naidu" />';
      const parsed = parseAadhaarQrPayload(xml);
      expect(parsed).toEqual({
        qrDetected: true,
        aadhaarNo: '5432-8765-4321',
        name: 'Ramesh Kumar Naidu',
      });
    });

    it('recognizes compressed numeric Secure QR strings for OCR fallback', () => {
      const secureNumeric = '2938475610293847561029384756102938475610293847';
      const parsed = parseAadhaarQrPayload(secureNumeric);
      expect(parsed).toEqual({
        qrDetected: true,
        isSecureNumericQr: true,
      });
    });

    it('rejects invalid Aadhaar starting with 0 or 1 in QR payload', () => {
      const badXml = '<PrintLetterBarcodeData uid="123456789012" name="Test Driver" />';
      const parsed = parseAadhaarQrPayload(badXml);
      expect(parsed.aadhaarNo).toBeUndefined();
      expect(parsed.name).toBe('Test Driver');
    });
  });

  describe('parseAadhaarText', () => {
    it('extracts Aadhaar number and applicant name above DOB while ignoring noise', () => {
      const noisyText = `
        GOVERNMENT OF INDIA
        Unique Identification Authority of India
        Srinivas Rao Goud
        DOB: 14/05/1988
        Male / MALE
        VID : 9123 4567 8901 2345
        6789 4321 5678
        help@uidai.gov.in
      `;
      const parsed = parseAadhaarText(noisyText);
      expect(parsed.aadhaarNo).toBe('6789-4321-5678');
      expect(parsed.name).toBe('Srinivas Rao Goud');
    });

    it('rejects Aadhaar numbers starting with 1 or having repetitive digits', () => {
      const invalidText = `
        1234 5678 9012
        2222 2222 2222
        DOB: 01/01/1990
      `;
      const parsed = parseAadhaarText(invalidText);
      expect(parsed.aadhaarNo).toBeUndefined();
    });
  });

  describe('parseDrivingLicenseText', () => {
    it('extracts formatted DL number and name from noisy Telangana DL OCR text', () => {
      const dlText = `
        INDIAN UNION DRIVING LICENCE
        STATE OF TELANGANA
        TS09 2O23OO98765
        Issue Date: 12-03-2023 Valid Till: 11-03-2043
        Name: Kiran Kumar Reddy
        S/D/W of: Mohan Reddy
        Class of Vehicle: LMV MCWG
      `;
      const parsed = parseDrivingLicenseText(dlText);
      expect(parsed.licenseNo).toBe('TS-09-2023-0098765');
      expect(parsed.name).toBe('Kiran Kumar Reddy');
    });

    it('falls back to line above relation indicator when Name label is missing', () => {
      const dlText = `
        UNION OF INDIA DRIVING LICENSE
        AP-07-2019-1234567
        Mahesh Babu K
        S/O Subba Rao
        RTA GUNTUR
      `;
      const parsed = parseDrivingLicenseText(dlText);
      expect(parsed.licenseNo).toBe('AP-07-2019-1234567');
      expect(parsed.name).toBe('Mahesh Babu K');
    });

    it('ignores random short invalid alphanumeric strings', () => {
      const badDlText = `
        FORM 7
        AB1234
        RTA HYDERABAD
      `;
      const parsed = parseDrivingLicenseText(badDlText);
      expect(parsed.licenseNo).toBeUndefined();
    });
  });

  describe('mergeExtractionResults', () => {
    it('merges QR and multi-pass OCR without overwriting stronger earlier fields', () => {
      const merged = mergeExtractionResults(
        { qrDetected: true, aadhaarNo: '5432-8765-4321' },
        { aadhaarNo: '9999-8888-7777', name: 'Ramesh Naidu' },
        { licenseNo: 'TS-09-2023-0098765' }
      );
      expect(merged).toEqual({
        qrDetected: true,
        aadhaarNo: '5432-8765-4321',
        name: 'Ramesh Naidu',
        licenseNo: 'TS-09-2023-0098765',
      });
    });
  });
});

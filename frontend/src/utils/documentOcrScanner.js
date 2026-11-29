/**
 * Client-Side Aadhaar & Driving License OCR + QR Extraction Utility
 * Lazily imports `tesseract.js` (cached singleton worker) and `jsqr` on demand so initial
 * bundle size stays zero-overhead until a driver uploads KYC documents.
 */
import {
  validateAadhaar,
  formatAadhaarInput,
  validateDrivingLicense,
  formatDrivingLicenseInput,
} from './helpers';

let workerPromise = null;

/**
 * Lazily initializes and caches a singleton Tesseract v7 English OCR worker.
 */
export async function getOrCreateTesseractWorker() {
  if (!workerPromise) {
    workerPromise = (async () => {
      const { createWorker } = await import('tesseract.js');
      const worker = await createWorker('eng');
      return worker;
    })().catch((err) => {
      workerPromise = null;
      throw err;
    });
  }
  return workerPromise;
}

export async function terminateOcrWorker() {
  if (!workerPromise) return;
  try {
    const worker = await workerPromise;
    await worker.terminate();
  } catch {
    // ignore cleanup errors
  } finally {
    workerPromise = null;
  }
}

const AADHAAR_NOISE_REGEX =
  /\b(government|india|unique|identification|authority|uidai|aadhaar|aadhar|enrollment|enrolment|dob|year of birth|yob|male|female|transgender|address|help|resident|download|date|issued|print|vid)\b/i;

const LICENSE_NOISE_REGEX =
  /\b(union of india|indian union|driving|licence|license|transport|department|authority|rta|rto|form|telangana|andhra|pradesh|karnataka|maharashtra|delhi|kerala|tamil|valid|validity|issue|dob|date of birth|blood|group|holder|signature|badge|class|vehicle|lmv|mcwg|nt|tr|non-transport|transport|s\/o|d\/o|w\/o)\b/i;

function cleanExtractedName(raw) {
  if (!raw) return '';
  const cleaned = String(raw)
    .replace(/[^a-zA-Z\s.]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (cleaned.length < 3 || cleaned.length > 50) return '';
  if (!/[a-zA-Z]{2,}/.test(cleaned)) return '';

  // Reject single-char noise or purely uppercase boilerplate codes
  const words = cleaned.split(' ').filter((w) => w.length >= 2 || w.endsWith('.'));
  if (words.length === 0) return '';
  return cleaned;
}

/**
 * Parses UIDAI / Aadhaar QR payloads (legacy XML or delimited plain text).
 * Secure v2/v3 QR codes are numeric big-ints compressed with UIDAI's binary format;
 * when detected, returns `{ qrDetected: true, isSecureNumericQr: true }` for OCR fallback.
 */
export function parseAadhaarQrPayload(qrData) {
  if (!qrData || typeof qrData !== 'string') return {};
  const trimmed = qrData.trim();

  // Aadhaar Secure QR (pure large numeric string)
  if (/^\d{40,}$/.test(trimmed)) {
    return { qrDetected: true, isSecureNumericQr: true };
  }

  const out = { qrDetected: true };

  // Legacy UIDAI XML barcode: <PrintLetterBarcodeData uid="543287654321" name="Ramesh Naidu" .../>
  const uidAttr = trimmed.match(/\buid\s*=\s*["'](\d{12})["']/i);
  if (uidAttr) {
    const val = validateAadhaar(uidAttr[1]);
    if (val.isValid) out.aadhaarNo = val.formatted;
  }

  const nameAttr = trimmed.match(/\bname\s*=\s*["']([^"']+)["']/i);
  if (nameAttr) {
    const clean = cleanExtractedName(nameAttr[1]);
    if (clean) out.name = clean;
  }

  // Fallback plain-text 12-digit match in QR string (avoiding 16-digit VID)
  if (!out.aadhaarNo) {
    const numMatch = trimmed.match(/(?:^|\D)([2-9]\d{3}[\s-]?\d{4}[\s-]?\d{4})(?:\D|$)/);
    if (numMatch) {
      const val = validateAadhaar(numMatch[1]);
      if (val.isValid) out.aadhaarNo = val.formatted;
    }
  }

  return out;
}

/**
 * Normalizes common OCR digit confusions inside Indian DL numeric tail segments
 * while keeping the 2-letter state prefix intact.
 */
function normalizeLicenseOcrCandidate(raw) {
  const compact = String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');

  if (compact.length < 13 || compact.length > 16) return '';

  const state = compact.slice(0, 2);
  if (!/^[A-Z]{2}$/.test(state)) return '';

  // Remaining part of Indian DL (RTO 2 chars + Year 4 + Serial 7) should mostly be digits
  const rest = compact
    .slice(2)
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1')
    .replace(/Z/g, '2')
    .replace(/S/g, '5')
    .replace(/B/g, '8');

  if (!/^\d{11,14}$/.test(rest)) return '';
  return `${state}${rest}`;
}

/**
 * Parses Aadhaar Card OCR text into structured, validated fields.
 */
export function parseAadhaarText(text) {
  if (!text || typeof text !== 'string') return {};
  const result = {};

  // 1. Extract valid 12-digit Aadhaar number (reject 16-digit VID, phone numbers, dates)
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  for (const line of lines) {
    // Skip VID lines explicitly
    if (/\bvid\b/i.test(line)) continue;
    if (/\+91/.test(line)) continue;

    // Match 4-4-4 grouped digits or contiguous 12 digits not part of 16 digits
    const matches = line.matchAll(/(?:^|[^\d])([2-9]\d{3}[\s-]?\d{4}[\s-]?\d{4})(?=[^\d]|$)/g);
    for (const m of matches) {
      const cleanDigits = m[1].replace(/\D/g, '');
      const check = validateAadhaar(cleanDigits);
      if (check.isValid) {
        result.aadhaarNo = formatAadhaarInput(cleanDigits);
        break;
      }
    }
    if (result.aadhaarNo) break;
  }

  // 2. Extract applicant name (usually directly precedes DOB / Year of Birth / Gender line)
  const dobIdx = lines.findIndex((l) => /\b(dob|d\.o\.b|year of birth|yob)\b/i.test(l));
  if (dobIdx > 0) {
    for (let i = dobIdx - 1; i >= Math.max(0, dobIdx - 3); i--) {
      const candidate = lines[i];
      if (AADHAAR_NOISE_REGEX.test(candidate)) continue;
      if (/\d/.test(candidate)) continue;
      const cleaned = cleanExtractedName(candidate);
      if (cleaned && cleaned.split(' ').length >= 2) {
        result.name = cleaned;
        break;
      }
    }
  }

  // Fallback name search across all clean alphabetic lines
  if (!result.name) {
    for (const line of lines) {
      if (AADHAAR_NOISE_REGEX.test(line) || /\d/.test(line)) continue;
      const cleaned = cleanExtractedName(line);
      if (cleaned && cleaned.split(' ').length >= 2) {
        result.name = cleaned;
        break;
      }
    }
  }

  return result;
}

/**
 * Parses Indian Driving License OCR text into structured, validated fields.
 */
export function parseDrivingLicenseText(text) {
  if (!text || typeof text !== 'string') return {};
  const result = {};

  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  // 1. Extract Indian Driving License Number (SS-RR-YYYY-NNNNNNN or spaced/compact variations)
  const dlPattern =
    /\b([A-Z]{2}[\s-]?[0-9OIZSB]{2}[\s-]?(?:[1I]9|[2Z][0O])[0-9OIZSB]{2}[\s-]?[0-9OIZSB]{6,8})\b/gi;

  for (const line of lines) {
    const matches = line.matchAll(dlPattern);
    for (const m of matches) {
      const normalized = normalizeLicenseOcrCandidate(m[1]);
      if (!normalized) continue;
      const check = validateDrivingLicense(normalized);
      if (check.isValid) {
        result.licenseNo = formatDrivingLicenseInput(check.cleaned);
        break;
      }
    }
    if (result.licenseNo) break;
  }

  // 2. Extract Holder Name (look for explicit "Name" label first, then clean alphabetic lines)
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const labeled = line.match(/(?:^|\b)(?:name|holder)\s*[:-]\s*(.+)$/i);
    if (labeled) {
      const cleaned = cleanExtractedName(labeled[1]);
      if (cleaned && !LICENSE_NOISE_REGEX.test(cleaned)) {
        result.name = cleaned;
        break;
      }
      if (!cleaned && lines[i + 1]) {
        const nextClean = cleanExtractedName(lines[i + 1]);
        if (nextClean && !LICENSE_NOISE_REGEX.test(nextClean)) {
          result.name = nextClean;
          break;
        }
      }
    }
  }

  // Fallback: line directly above S/W/D of / Father / Relation line
  if (!result.name) {
    const relIdx = lines.findIndex((l) => /\b(s\/o|d\/o|w\/o|s\/w\/d|father|relation)\b/i.test(l));
    if (relIdx > 0) {
      for (let i = relIdx - 1; i >= Math.max(0, relIdx - 2); i--) {
        if (LICENSE_NOISE_REGEX.test(lines[i]) || /\d/.test(lines[i])) continue;
        const cleaned = cleanExtractedName(lines[i]);
        if (cleaned) {
          result.name = cleaned;
          break;
        }
      }
    }
  }

  return result;
}

/**
 * Merges QR results and multiple OCR passes without losing high-confidence matches.
 */
export function mergeExtractionResults(...passes) {
  const merged = {};
  for (const pass of passes) {
    if (!pass || typeof pass !== 'object') continue;
    if (!merged.aadhaarNo && pass.aadhaarNo) merged.aadhaarNo = pass.aadhaarNo;
    if (!merged.licenseNo && pass.licenseNo) merged.licenseNo = pass.licenseNo;
    if (!merged.name && pass.name) merged.name = pass.name;
    if (pass.qrDetected) merged.qrDetected = true;
  }
  return merged;
}

/**
 * Scales an HTMLCanvasElement or HTMLImageElement up/down to target max edge (default 1900px)
 * and builds contrast-enhanced grayscale + Otsu-binarized variants for OCR.
 */
function preprocessCanvasVariants(sourceCanvas) {
  const TARGET_MAX = 1900;
  const maxDim = Math.max(sourceCanvas.width, sourceCanvas.height);
  const scale = maxDim < 1200 ? Math.min(2, 1600 / maxDim) : maxDim > TARGET_MAX ? TARGET_MAX / maxDim : 1;

  const w = Math.max(1, Math.round(sourceCanvas.width * scale));
  const h = Math.max(1, Math.round(sourceCanvas.height * scale));

  // Variant 1: Scaled color canvas (ideal for QR decoding)
  const scaledCanvas = document.createElement('canvas');
  scaledCanvas.width = w;
  scaledCanvas.height = h;
  const sCtx = scaledCanvas.getContext('2d', { willReadFrequently: true });
  sCtx.imageSmoothingEnabled = true;
  sCtx.imageSmoothingQuality = 'high';
  sCtx.drawImage(sourceCanvas, 0, 0, w, h);

  // Variant 2: Contrast-stretched grayscale
  const grayCanvas = document.createElement('canvas');
  grayCanvas.width = w;
  grayCanvas.height = h;
  const gCtx = grayCanvas.getContext('2d', { willReadFrequently: true });
  const imgData = sCtx.getImageData(0, 0, w, h);
  const data = imgData.data;
  const len = w * h;
  const lum = new Uint8Array(len);

  let minLum = 255;
  let maxLum = 0;
  for (let i = 0; i < len; i++) {
    const idx = i * 4;
    const v = Math.round(0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2]);
    lum[i] = v;
    if (v < minLum) minLum = v;
    if (v > maxLum) maxLum = v;
  }

  const range = Math.max(1, maxLum - minLum);
  const hist = new Uint32Array(256);
  const stretched = new Uint8ClampedArray(len);

  for (let i = 0; i < len; i++) {
    const s = Math.round(((lum[i] - minLum) * 255) / range);
    stretched[i] = s;
    hist[s]++;
  }

  // Simple 3x3 sharpening pass on contrast-stretched buffer into grayCanvas
  const grayData = gCtx.createImageData(w, h);
  const gOut = grayData.data;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      let val = stretched[p];
      if (x > 0 && x < w - 1 && y > 0 && y < h - 1) {
        const sharp =
          5 * stretched[p] -
          stretched[p - 1] -
          stretched[p + 1] -
          stretched[p - w] -
          stretched[p + w];
        val = Math.max(0, Math.min(255, sharp));
      }
      const o = p * 4;
      gOut[o] = val;
      gOut[o + 1] = val;
      gOut[o + 2] = val;
      gOut[o + 3] = 255;
    }
  }
  gCtx.putImageData(grayData, 0, 0);

  // Variant 3: Otsu adaptive threshold binarization for dark/glare photos
  let sum = 0;
  for (let t = 0; t < 256; t++) sum += t * hist[t];
  let sumB = 0;
  let wB = 0;
  let maxVar = -1;
  let otsuThreshold = 128;
  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (wB === 0) continue;
    const wF = len - wB;
    if (wF === 0) break;
    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    const varBetween = wB * wF * (mB - mF) * (mB - mF);
    if (varBetween > maxVar) {
      maxVar = varBetween;
      otsuThreshold = t;
    }
  }

  const binCanvas = document.createElement('canvas');
  binCanvas.width = w;
  binCanvas.height = h;
  const bCtx = binCanvas.getContext('2d', { willReadFrequently: true });
  const binData = bCtx.createImageData(w, h);
  const bOut = binData.data;
  for (let i = 0; i < len; i++) {
    const bw = stretched[i] >= otsuThreshold ? 255 : 0;
    const o = i * 4;
    bOut[o] = bw;
    bOut[o + 1] = bw;
    bOut[o + 2] = bw;
    bOut[o + 3] = 255;
  }
  bCtx.putImageData(binData, 0, 0);

  return { scaledCanvas, grayCanvas, binCanvas };
}

/**
 * Attempts QR detection via `jsqr` on scaled & contrast-enhanced canvases.
 */
async function scanQrFromCanvases(scaledCanvas, grayCanvas) {
  try {
    const jsQR = (await import('jsqr')).default;
    for (const canvas of [scaledCanvas, grayCanvas]) {
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      const { data, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const code = jsQR(data, width, height, { inversionAttempts: 'attemptBoth' });
      if (code?.data) {
        return code.data;
      }
    }
  } catch {
    // Non-fatal: continue with OCR
  }
  return null;
}

/**
 * Converts a File / Blob / image data URL into an HTMLCanvasElement if a canvas isn't passed directly.
 */
async function resolveSourceCanvas(input) {
  if (input && typeof HTMLCanvasElement !== 'undefined' && input instanceof HTMLCanvasElement) {
    return input;
  }
  const url =
    input instanceof Blob
      ? URL.createObjectURL(input)
      : typeof input === 'string'
      ? input
      : '';
  if (!url) throw new Error('No document image provided for scanning');

  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to load document image'));
      el.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth || img.width;
    canvas.height = img.naturalHeight || img.height;
    canvas.getContext('2d').drawImage(img, 0, 0);
    return canvas;
  } finally {
    if (input instanceof Blob) {
      URL.revokeObjectURL(url);
    }
  }
}

/**
 * End-to-end local KYC document scanner for Aadhaar Card & Driving License photos.
 * 1. Preprocesses image onto scaled contrast + binarized canvases
 * 2. Scans QR code via `jsqr`
 * 3. Runs multi-pass OCR (`PSM 6` + fallback `PSM 11`) via `tesseract.js`
 * 4. Parses & validates Aadhaar No., Driving License No., and Applicant Name
 *
 * @param {HTMLCanvasElement|File|Blob|string} imageSource
 * @param {'aadhaarPhoto'|'licensePhoto'} documentType
 * @returns {Promise<{ aadhaarNo?: string, licenseNo?: string, name?: string, qrDetected?: boolean, confidence: number, rawText: string }>}
 */
export async function scanKycDocumentLocally(imageSource, documentType = 'licensePhoto') {
  const sourceCanvas = await resolveSourceCanvas(imageSource);
  const { scaledCanvas, grayCanvas, binCanvas } = preprocessCanvasVariants(sourceCanvas);

  // 1. QR pass (useful on Aadhaar cards)
  let qrParsed = {};
  const qrRaw = await scanQrFromCanvases(scaledCanvas, grayCanvas);
  if (qrRaw && documentType === 'aadhaarPhoto') {
    qrParsed = parseAadhaarQrPayload(qrRaw);
  }

  const parser = documentType === 'aadhaarPhoto' ? parseAadhaarText : parseDrivingLicenseText;

  // 2. Multi-pass OCR with Tesseract v7
  const [{ PSM }, worker] = await Promise.all([
    import('tesseract.js'),
    getOrCreateTesseractWorker(),
  ]);

  await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK });
  const pass1 = await worker.recognize(grayCanvas);
  const parsed1 = parser(pass1?.data?.text || '');
  let confidence = pass1?.data?.confidence || 0;
  let rawText = pass1?.data?.text || '';

  const needsPass2 =
    (documentType === 'aadhaarPhoto' && !(qrParsed.aadhaarNo || parsed1.aadhaarNo)) ||
    (documentType === 'licensePhoto' && !parsed1.licenseNo) ||
    !parsed1.name ||
    confidence < 75;

  let parsed2 = {};
  if (needsPass2) {
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT });
    const pass2 = await worker.recognize(binCanvas);
    parsed2 = parser(pass2?.data?.text || '');
    confidence = Math.max(confidence, pass2?.data?.confidence || 0);
    if (!rawText) rawText = pass2?.data?.text || '';
  }

  const merged = mergeExtractionResults(qrParsed, parsed1, parsed2);
  return {
    ...merged,
    confidence: Math.round(confidence),
    rawText,
  };
}

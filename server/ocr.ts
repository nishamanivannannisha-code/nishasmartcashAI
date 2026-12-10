import { GoogleGenAI, Type } from '@google/genai';
import { PDFParse } from 'pdf-parse';
import type { ExtractedInvoiceData, InvoiceLineItem } from '../src/types/finance.ts';
import { categorizeTransactionText } from './analytics.ts';
import { findDuplicateTransaction } from './db.ts';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY' || apiKey === 'YOUR_API_KEY_HERE') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function normalizeDateString(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;

  const dmy = trimmed.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})$/);
  if (dmy) {
    let p1 = Number(dmy[1]);
    let p2 = Number(dmy[2]);
    let y = Number(dmy[3]);
    if (y < 100) y += 2000;
    let m = p1;
    let d = p2;
    if (p1 > 12 && p2 <= 12) {
      d = p1;
      m = p2;
    }
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }

  const parsed = Date.parse(trimmed);
  if (!Number.isNaN(parsed)) {
    return new Date(parsed).toISOString().slice(0, 10);
  }
  return '';
}

function parseInvoiceFromPlainText(
  text: string,
  method: 'pdf_text' | 'tesseract_ocr',
  pageCount: number
): ExtractedInvoiceData {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const invoiceNumberMatch =
    text.match(/\b(?:invoice\s*(?:no|number|#)|inv\s*(?:no|#)|bill\s*no)\s*[:#.-]?\s*([A-Z0-9][A-Z0-9\-/]{2,24})\b/i) ??
    text.match(/\b(INV-[A-Z0-9\-]{2,18}|INV\d{3,10})\b/i);
  const invoiceNumber = invoiceNumberMatch ? invoiceNumberMatch[1].trim() : '';

  const dateMatch =
    text.match(/(?:invoice\s*date|date|issued\s*on|dated)\s*[:#-]?\s*(\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]\d{2,4}|[A-Za-z]{3,9}\s+\d{1,2},?\s+\d{4})/i) ??
    text.match(/\b(\d{4}-\d{2}-\d{2}|\d{1,2}[/-]\d{1,2}[/-]\d{4})\b/);
  const invoiceDate = dateMatch ? normalizeDateString(dateMatch[1]) : '';

  const gstinMatch = text.match(/\b(\d{2}[A-Z]{5}\d{4}[A-Z]{1}[A-Z\d]{1}Z[A-Z\d]{1})\b/i);
  const gstin = gstinMatch ? gstinMatch[1].toUpperCase() : '';

  const vendorMatch = text.match(/(?:from|vendor|billed\s*by|supplier|company)\s*[:\-]\s*(.+)/i);
  const firstMeaningfulLine =
    lines.find(
      (l) =>
        l.length > 2 &&
        l.length < 70 &&
        !/^(tax\s*invoice|invoice|receipt|bill\s*to|date|page\s*\d)/i.test(l)
    ) ?? '';
  const vendorName = (vendorMatch ? vendorMatch[1] : firstMeaningfulLine).trim();

  const customerMatch = text.match(/(?:bill\s*to|billed\s*to|customer|client)\s*[:\-]\s*(.+)/i);
  const customerName = customerMatch ? customerMatch[1].trim() : '';

  const paymentMatch = text.match(
    /(?:payment\s*(?:method|mode|terms)|paid\s*via)\s*[:\-]\s*([A-Za-z0-9\s/&-]{3,40})/i
  );
  const paymentMethod = paymentMatch ? paymentMatch[1].trim() : '';

  const extractMoney = (pattern: RegExp): number => {
    const m = text.match(pattern);
    if (!m) return 0;
    const val = Number(m[1].replace(/[$,\s]/g, ''));
    return Number.isFinite(val) ? val : 0;
  };

  const grandTotal =
    extractMoney(/(?:grand\s*total|total\s*due|amount\s*due|balance\s*due|total\s*amount)\s*[:\-]?\s*[$€£₹S]?\s*([\d,]+\.\d{2}|\d[\d,]*)/i) ||
    extractMoney(/\btotal\s*[:\-]?\s*[$€£₹S]?\s*([\d,]+\.\d{2})/i);

  const subtotal = extractMoney(/(?:sub\s*total|subtotal|net\s*amount)\s*[:\-]?\s*[$€£₹S]?\s*([\d,]+\.\d{2}|\d[\d,]*)/i);
  const taxAmount = extractMoney(/(?:tax\s*amount|gst|vat|sales\s*tax|total\s*tax)\s*(?:\([^)]+\))?\s*[:\-]?\s*[$€£₹S]?\s*([\d,]+\.\d{2}|\d[\d,]*)/i);

  const taxPctMatch = text.match(/(?:tax|gst|vat)\s*@?\s*(\d{1,2}(?:\.\d{1,2})?)\s*%/i);
  const taxPercent = taxPctMatch
    ? Number(taxPctMatch[1])
    : subtotal > 0 && taxAmount > 0
      ? Number(((taxAmount / subtotal) * 100).toFixed(2))
      : 0;

  // Attempt to parse line items matching: Description Qty UnitPrice Total
  const items: InvoiceLineItem[] = [];
  for (const line of lines) {
    const itemMatch = line.match(
      /^([A-Za-z0-9][A-Za-z0-9\s,&()\/.-]{2,48}?)\s+(\d+(?:\.\d+)?)\s+[$€£₹]?([\d,]+\.\d{2})\s+[$€£₹]?([\d,]+\.\d{2})$/
    );
    if (itemMatch) {
      const qty = Number(itemMatch[2]);
      const unitPrice = Number(itemMatch[3].replace(/,/g, ''));
      const total = Number(itemMatch[4].replace(/,/g, ''));
      if (!/subtotal|total|tax|discount/i.test(itemMatch[1])) {
        items.push({
          name: itemMatch[1].trim(),
          description: '',
          quantity: qty,
          unitPrice,
          taxPercent,
          total,
        });
      }
    }
  }

  const warnings: string[] = [];
  if (!invoiceNumber && !vendorName && grandTotal === 0) {
    warnings.push(
      'No clear invoice fields (invoice number, vendor, or total) were detected in this document. Please review or upload a clearer invoice.'
    );
  }

  const resolvedSubtotal =
    subtotal > 0 ? subtotal : grandTotal > 0 ? Number((grandTotal - taxAmount).toFixed(2)) : 0;

  return {
    invoiceNumber,
    invoiceDate,
    vendorName,
    vendorAddress: '',
    customerName,
    customerAddress: '',
    gstin,
    items,
    subtotal: resolvedSubtotal,
    taxPercent,
    taxAmount,
    grandTotal,
    paymentMethod,
    suggestedCategory: categorizeTransactionText(
      `${vendorName} ${items.map((i) => i.name).join(' ')}`,
      vendorName,
      'expense'
    ),
    rawText: text.slice(0, 8000),
    extractionMethod: method,
    pageCount,
    warnings,
  };
}

async function extractWithGeminiMultimodal(
  buffer: Buffer,
  mimeType: string,
  pageCountHint: number
): Promise<ExtractedInvoiceData> {
  const ai = getGeminiClient();
  if (!ai) {
    throw new Error('GEMINI_NOT_CONFIGURED');
  }

  const prompt = `You are a strict invoice and receipt data extraction engine.
Analyze the entire document (including all pages if multi-page PDF) and extract ONLY fields that are visibly present.
CRITICAL RULES:
1. Do NOT invent, guess, or fabricate missing values. If a field is not present, return "" for strings and 0 for numbers.
2. Convert dates to YYYY-MM-DD format if clearly readable, otherwise "".
3. Combine multi-page line items and totals accurately.
4. Also set "hasReadableInvoice" to true only if this document actually contains invoice/receipt/billing information, and "noInvoiceReason" explaining why if false.`;

  const models = ['gemini-4-hydrogen', 'gemini-3.5-flash-lite'];
  let responseText = '';
  let lastErr: unknown = null;

  for (let i = 0; i < models.length; i++) {
    try {
      const response = await ai.models.generateContent({
        model: models[i],
        contents: {
          parts: [
            {
              inlineData: {
                mimeType,
                data: buffer.toString('base64'),
              },
            },
            { text: prompt },
          ],
        },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              hasReadableInvoice: { type: Type.BOOLEAN },
              noInvoiceReason: { type: Type.STRING },
              invoiceNumber: { type: Type.STRING },
              invoiceDate: { type: Type.STRING },
              vendorName: { type: Type.STRING },
              vendorAddress: { type: Type.STRING },
              customerName: { type: Type.STRING },
              customerAddress: { type: Type.STRING },
              gstin: { type: Type.STRING },
              paymentMethod: { type: Type.STRING },
              subtotal: { type: Type.NUMBER },
              taxPercent: { type: Type.NUMBER },
              taxAmount: { type: Type.NUMBER },
              grandTotal: { type: Type.NUMBER },
              suggestedCategory: { type: Type.STRING },
              rawTextSummary: { type: Type.STRING },
              items: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    description: { type: Type.STRING },
                    quantity: { type: Type.NUMBER },
                    unitPrice: { type: Type.NUMBER },
                    taxPercent: { type: Type.NUMBER },
                    total: { type: Type.NUMBER },
                  },
                },
              },
            },
          },
        },
      });
      responseText = (response.text ?? '{}').trim();
      break;
    } catch (err) {
      lastErr = err;
      if (i < models.length - 1) {
        await new Promise((r) => setTimeout(r, 600));
      }
    }
  }

  if (!responseText) {
    throw lastErr instanceof Error ? lastErr : new Error('Gemini OCR failed');
  }

  const rawJson = responseText;
  const parsed = JSON.parse(rawJson) as {
    hasReadableInvoice?: boolean;
    noInvoiceReason?: string;
    invoiceNumber?: string;
    invoiceDate?: string;
    vendorName?: string;
    vendorAddress?: string;
    customerName?: string;
    customerAddress?: string;
    gstin?: string;
    paymentMethod?: string;
    subtotal?: number;
    taxPercent?: number;
    taxAmount?: number;
    grandTotal?: number;
    suggestedCategory?: string;
    rawTextSummary?: string;
    items?: InvoiceLineItem[];
  };

  if (parsed.hasReadableInvoice === false) {
    throw new Error(
      parsed.noInvoiceReason ||
        'The uploaded document does not contain readable invoice information.'
    );
  }

  const warnings: string[] = [];
  if (!parsed.invoiceNumber) warnings.push('Invoice number was not found on the document.');
  if (!parsed.invoiceDate) warnings.push('Invoice date was not clearly detected.');
  if (!parsed.grandTotal) warnings.push('Grand total amount was not detected.');

  const items = Array.isArray(parsed.items)
    ? parsed.items.map((it) => ({
        name: String(it.name ?? ''),
        description: String(it.description ?? ''),
        quantity: Number(it.quantity ?? 0),
        unitPrice: Number(it.unitPrice ?? 0),
        taxPercent: Number(it.taxPercent ?? 0),
        total: Number(it.total ?? 0),
      }))
    : [];

  const vendorName = String(parsed.vendorName ?? '').trim();
  const category =
    String(parsed.suggestedCategory ?? '').trim() ||
    categorizeTransactionText(
      `${vendorName} ${items.map((i) => i.name).join(' ')}`,
      vendorName,
      'expense'
    );

  return {
    invoiceNumber: String(parsed.invoiceNumber ?? '').trim(),
    invoiceDate: normalizeDateString(String(parsed.invoiceDate ?? '')),
    vendorName,
    vendorAddress: String(parsed.vendorAddress ?? '').trim(),
    customerName: String(parsed.customerName ?? '').trim(),
    customerAddress: String(parsed.customerAddress ?? '').trim(),
    gstin: String(parsed.gstin ?? '').trim(),
    items,
    subtotal: Number(parsed.subtotal ?? 0),
    taxPercent: Number(parsed.taxPercent ?? 0),
    taxAmount: Number(parsed.taxAmount ?? 0),
    grandTotal: Number(parsed.grandTotal ?? 0),
    paymentMethod: String(parsed.paymentMethod ?? '').trim(),
    suggestedCategory: category,
    rawText: String(parsed.rawTextSummary ?? '').slice(0, 8000),
    extractionMethod: 'gemini_multimodal',
    pageCount: pageCountHint,
    warnings,
  };
}

async function runTesseractOcr(buffer: Buffer): Promise<string> {
  const { createWorker } = await import('tesseract.js');
  const worker = await createWorker('eng');
  try {
    const result = await Promise.race([
      worker.recognize(buffer),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Local OCR timed out after 25s')), 25000)
      ),
    ]);
    return result.data?.text ?? '';
  } finally {
    await worker.terminate();
  }
}

export async function processInvoiceDocument(
  userId: string,
  buffer: Buffer,
  fileName: string,
  mimeType: string
): Promise<ExtractedInvoiceData> {
  const ext = fileName.split('.').pop()?.toLowerCase() ?? '';
  const isPdf = mimeType === 'application/pdf' || ext === 'pdf';
  const isImage =
    ['image/jpeg', 'image/jpg', 'image/png'].includes(mimeType) ||
    ['jpg', 'jpeg', 'png'].includes(ext);

  if (!isPdf && !isImage) {
    throw new Error(
      `Unsupported invoice document format ".${ext}". Upload PDF, JPG, JPEG, or PNG.`
    );
  }

  let extracted: ExtractedInvoiceData | null = null;
  let pdfPages = 1;
  let pdfText = '';
  let pdfPageBuffers: Buffer[] = [];

  if (isPdf) {
    const parser = new PDFParse({ data: new Uint8Array(buffer) });
    try {
      const textRes = await parser.getText();
      pdfPages = textRes.total || textRes.pages?.length || 1;
      pdfText = (textRes.text || '').trim();

      if (pdfText.length < 25 && getGeminiClient() === null) {
        const shots = await parser.getScreenshot({ imageBuffer: true, first: 4 });
        pdfPageBuffers = (shots.pages || [])
          .map((p) => (p.data ? Buffer.from(p.data) : null))
          .filter((b): b is NonNullable<typeof b> => b !== null);
      }
    } catch (err) {
      console.warn('pdf-parse fallback note:', err instanceof Error ? err.message : err);
    } finally {
      await parser.destroy().catch(() => {});
    }
  }

  const effectiveMime = isPdf
    ? 'application/pdf'
    : ext === 'png' || mimeType === 'image/png'
      ? 'image/png'
      : 'image/jpeg';

  // Prefer Gemini multimodal understanding for rich multi-page PDF & image OCR
  const aiAvailable = getGeminiClient() !== null;
  if (aiAvailable) {
    try {
      extracted = await extractWithGeminiMultimodal(buffer, effectiveMime, pdfPages);
      if (pdfText && !extracted.rawText) {
        extracted.rawText = pdfText.slice(0, 8000);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('does not contain readable invoice')) {
        throw err;
      }
      console.warn('Gemini multimodal invoice extraction fallback triggered:', msg);
    }
  }

  // Fallback 1: Digital PDF text parser or page-by-page Tesseract OCR on scanned PDF pages
  if (!extracted && isPdf) {
    if (pdfText.length >= 25) {
      extracted = parseInvoiceFromPlainText(pdfText, 'pdf_text', pdfPages);
    } else if (pdfPageBuffers.length > 0) {
      const pageTexts: string[] = [];
      for (const pageBuf of pdfPageBuffers) {
        try {
          const t = (await runTesseractOcr(pageBuf)).trim();
          if (t) pageTexts.push(t);
        } catch {
          // Continue to remaining pages
        }
      }
      const combined = pageTexts.join('\n').trim();
      if (combined.length >= 15) {
        extracted = parseInvoiceFromPlainText(combined, 'tesseract_ocr', pdfPages);
      }
    }

    if (!extracted) {
      throw new Error(
        aiAvailable
          ? 'Could not extract readable invoice information from this scanned PDF. Ensure the document is clear and legible.'
          : 'This PDF appears to be a scanned image without embedded text, and GEMINI_API_KEY is not configured for multimodal PDF OCR. Add GEMINI_API_KEY in Settings -> Secrets or upload a JPG/PNG image.'
      );
    }
  }

  // Fallback 2: Local Tesseract.js OCR for JPG/JPEG/PNG
  if (!extracted && isImage) {
    let ocrText = '';
    try {
      ocrText = (await runTesseractOcr(buffer)).trim();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new Error(
        aiAvailable
          ? `Invoice OCR failed (${msg}). Please try a clearer image.`
          : `Local image OCR could not complete (${msg}) and GEMINI_API_KEY is not configured. Configure GEMINI_API_KEY in Settings -> Secrets for reliable AI OCR.`
      );
    }

    if (ocrText.length < 15) {
      throw new Error(
        'No readable text or invoice information was detected in this image. Please upload a sharper, well-lit invoice image.'
      );
    }
    extracted = parseInvoiceFromPlainText(ocrText, 'tesseract_ocr', 1);
  }

  if (!extracted) {
    throw new Error('Unable to extract invoice details from this file.');
  }

  if (
    !extracted.invoiceNumber &&
    !extracted.vendorName &&
    extracted.grandTotal <= 0 &&
    extracted.items.length === 0
  ) {
    throw new Error(
      'No readable invoice fields (vendor, invoice number, line items, or total) were found in this document.'
    );
  }

  // Duplicate invoice check against existing user database records
  const dupCheck = findDuplicateTransaction(userId, {
    invoice_number: extracted.invoiceNumber,
    vendor: extracted.vendorName,
    date: extracted.invoiceDate,
    amount: extracted.grandTotal,
  });

  extracted.duplicateWarning = dupCheck;
  return extracted;
}

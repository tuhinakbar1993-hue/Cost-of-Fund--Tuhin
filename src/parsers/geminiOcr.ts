import { getActiveAuthToken } from '../firebase/authContext';
import { LedgerReport, OutstandingReport, PartyPerformanceReport } from '../types';

export type OcrReportKind = 'ledger' | 'outstanding' | 'partyPerformance';

async function fileToBase64(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  const bytes = new Uint8Array(buf);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export async function runGeminiOcr(
  file: File,
  kind: OcrReportKind
): Promise<LedgerReport[] | OutstandingReport | PartyPerformanceReport> {
  const idToken = await getActiveAuthToken();
  if (!idToken) {
    throw new Error('Authentication required. Please sign in with an approved account.');
  }

  const base64 = await fileToBase64(file);
  const res = await fetch('/api/ocr', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      fileName: file.name,
      kind,
      mimeType: file.type || 'application/pdf',
      base64Data: base64,
    }),
  });

  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(payload.error || `OCR request failed (${res.status})`);
  }
  return payload.data;
}

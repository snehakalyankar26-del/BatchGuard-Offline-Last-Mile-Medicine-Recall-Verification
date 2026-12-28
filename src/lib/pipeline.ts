import type { AlertCategory, PipelineRow } from '../types';
import { normalizeBatch } from './matcher';

/**
 * Parses messy CDSCO-style pipe/CSV/tab table text into normalized rows
 * and flags anomalies requiring human review before signing & publishing.
 */
export function parseRawAlertTable(rawText: string): PipelineRow[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length === 0) return [];

  // Skip header row if detected
  const startIndex = /batch\s*no|product|manufacturer/i.test(lines[0]) ? 1 : 0;
  const rows: PipelineRow[] = [];

  for (let i = startIndex; i < lines.length; i++) {
    const rawLine = lines[i];
    const delim = rawLine.includes('|') ? '|' : rawLine.includes('\t') ? '\t' : ',';
    const cols = rawLine.split(delim).map((c) => c.trim());

    const rawBatch = cols[0] ?? '';
    const productName = cols[1] ?? '';
    const manufacturer = cols[2] ?? '';
    const mfgDate = cols[3] ?? '';
    const expDate = cols[4] ?? '';
    const rawCat = (cols[5] ?? 'NSQ').toUpperCase();
    const reason = cols[6] ?? '';
    const labName = cols[7] ?? 'State/Central Lab';

    const category: AlertCategory = rawCat.includes('SPURIOUS')
      ? 'SPURIOUS'
      : rawCat.includes('MISBRAND')
      ? 'MISBRANDED'
      : 'NSQ';

    const anomalies: string[] = [];
    const norm = normalizeBatch(rawBatch);

    if (norm.length < 4) {
      anomalies.push('Batch code unusually short (< 4 chars)');
    }
    if (/[a-z]/.test(rawBatch)) {
      anomalies.push('Mixed/lowercase batch code — auto-uppercased');
    }
    if (/\dO\d|[A-Z]O\d|\dO[A-Z]/.test(rawBatch.toUpperCase())) {
      anomalies.push('Possible OCR "O" vs digit "0" ambiguity detected');
    }
    if (!manufacturer) {
      anomalies.push('Missing manufacturer field');
    }
    if (!expDate) {
      anomalies.push('Missing expiry date');
    }
    if (!reason) {
      anomalies.push('Missing pharmacopoeial failure reason');
    }

    rows.push({
      rowId: `row-${Date.now()}-${i}`,
      rawLine,
      batchNo: rawBatch.toUpperCase().replace(/\s+/g, ''),
      productName: productName || 'Unspecified Medicine',
      manufacturer: manufacturer || 'Unknown Manufacturer',
      mfgDate: mfgDate || 'Not listed',
      expDate: expDate || 'See label',
      category,
      reason: reason || 'Not specified',
      labName,
      alertMonth: 'Pipeline Review Draft',
      anomalies,
      status: anomalies.length === 0 ? 'approved' : 'pending_review',
    });
  }

  return rows;
}

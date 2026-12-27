import type { AlertCategory, DataSourceType, HitReport } from '../types';

export interface SeedRecallRaw {
  batchNo: string;
  productName: string;
  brandName?: string;
  salt?: string;
  manufacturer: string;
  mfgDate: string;
  expDate: string;
  category: AlertCategory;
  reason: string;
  labName: string;
  alertMonth: string;
  source: DataSourceType;
}

/**
 * Verified real records cited from published CDSCO July 2026 NSQ & Spurious Drug Alerts
 * (sources: CDSCO cdscoonline.gov.in, Medical Dialogues Aug 2026, PharmaTutor, The Health Master).
 * Note: Failure applies specifically to the tested batch only.
 */
export const CDSCO_JULY_2026_SEED: SeedRecallRaw[] = [
  {
    batchNo: 'CHT-50351',
    productName: 'Paracetamol Tablets IP 500 mg',
    salt: 'Paracetamol 500 mg',
    manufacturer: 'M/s. Cotec Healthcare Pvt. Ltd., Roorkee (UK)',
    mfgDate: 'Feb 2025',
    expDate: 'Jan 2028',
    category: 'NSQ',
    reason: 'Does not comply as per I.P. 2022 with respect to the test for Dissolution of Paracetamol.',
    labName: 'RDTL, Guwahati',
    alertMonth: 'July 2026',
    source: 'CDSCO_CENTRAL',
  },
  {
    batchNo: 'LM1888',
    productName: 'Buprenorphine Injection IP 2 ml',
    salt: 'Buprenorphine',
    manufacturer: 'Purported spurious — label-named firm denied manufacturing',
    mfgDate: 'Apr 2023',
    expDate: 'May 2029',
    category: 'SPURIOUS',
    reason: 'Failed Assay of Buprenorphine; flagged as purported spurious subject to investigation.',
    labName: 'CDL, Kolkata',
    alertMonth: 'July 2026',
    source: 'CDSCO_CENTRAL',
  },
  {
    batchNo: 'L04A032607',
    productName: 'Metronidazole Infusion BP 0.5% w/v',
    salt: 'Metronidazole',
    manufacturer: 'Althea Pharma Pvt. Ltd.',
    mfgDate: 'Mar 2026',
    expDate: 'Feb 2029',
    category: 'NSQ',
    reason: 'Does not comply as per B.P. 2025 with respect to the test for Sterility.',
    labName: 'RDTL, Guwahati',
    alertMonth: 'July 2026',
    source: 'CDSCO_CENTRAL',
  },
  {
    batchNo: 'SPT-41378',
    productName: 'Folic Acid Tablets IP',
    salt: 'Folic Acid',
    manufacturer: 'Shervotec Pharmaceuticals',
    mfgDate: 'Nov 2025',
    expDate: 'Oct 2027',
    category: 'NSQ',
    reason: 'Does not comply as per I.P. 2022 with respect to the test for Dissolution.',
    labName: 'RDTL, Guwahati',
    alertMonth: 'July 2026',
    source: 'CDSCO_CENTRAL',
  },
  {
    batchNo: '25CT0314',
    productName: 'Buprenorphine 2 mg & Naloxone 0.5 mg Sublingual Tablets IP',
    salt: 'Buprenorphine + Naloxone',
    manufacturer: 'Consern Pharma Limited',
    mfgDate: 'Mar 2025',
    expDate: 'Feb 2027',
    category: 'NSQ',
    reason: 'Not of standard quality for reason stated under Description of tablets.',
    labName: 'RDTL, Guwahati',
    alertMonth: 'July 2026',
    source: 'CDSCO_CENTRAL',
  },
  {
    batchNo: '26-XJFD-098',
    productName: 'Colecalciferol Drops',
    salt: 'Colecalciferol (Vitamin D3)',
    manufacturer: 'Stedman Pharmaceuticals Pvt. Ltd., Tamil Nadu',
    mfgDate: 'Apr 2026',
    expDate: 'Sep 2027',
    category: 'NSQ',
    reason: 'Does not conform to claim with respect to the test for Related substances.',
    labName: 'CDL, Kolkata',
    alertMonth: 'July 2026',
    source: 'CDSCO_CENTRAL',
  },
  {
    batchNo: 'DY0225060',
    productName: 'Lactic Acid Bacillus Capsules',
    salt: 'Lactic Acid Bacillus',
    manufacturer: 'Uni. Medicolabs, Uttarakhand',
    mfgDate: 'Nov 2025',
    expDate: 'Oct 2027',
    category: 'NSQ',
    reason: 'Does not conform to Manufacturer’s specification.',
    labName: 'CDL, Kolkata',
    alertMonth: 'July 2026',
    source: 'CDSCO_CENTRAL',
  },
  {
    batchNo: 'L09-2501',
    productName: 'Methotrexate Tablets IP 7.5 mg',
    brandName: 'Trexodate',
    salt: 'Methotrexate',
    manufacturer: 'Macmillon Pharmaceuticals Pvt. Ltd.',
    mfgDate: '2025',
    expDate: 'See label',
    category: 'NSQ',
    reason: 'Flagged under Description parameter failure.',
    labName: 'Govt. Analyst, Punjab (State Lab)',
    alertMonth: 'July 2026',
    source: 'CDSCO_STATE',
  },
  {
    batchNo: 'L09-2402',
    productName: 'Methotrexate Tablets IP 7.5 mg',
    brandName: 'Trexodate',
    salt: 'Methotrexate',
    manufacturer: 'Macmillon Pharmaceuticals Pvt. Ltd.',
    mfgDate: '2024',
    expDate: 'See label',
    category: 'NSQ',
    reason: 'Flagged under Description parameter failure.',
    labName: 'Govt. Analyst, Punjab (State Lab)',
    alertMonth: 'July 2026',
    source: 'CDSCO_STATE',
  },
  {
    batchNo: 'CH26T203',
    productName: 'Calcium and Vitamin D3 Tablets IP',
    salt: 'Calcium + Cholecalciferol',
    manufacturer: 'Cureza Healthcare Pvt. Ltd.',
    mfgDate: '2026',
    expDate: 'See label',
    category: 'NSQ',
    reason: 'Failed Calcium Dissolution requirement (3 of 6 tablets below Q-25% limit).',
    labName: 'State Drugs Testing Lab',
    alertMonth: 'July 2026',
    source: 'CDSCO_STATE',
  },
  {
    batchNo: 'DMC-260508A',
    productName: 'Pregabalin Capsules IP 300 mg',
    brandName: 'Regatic 300',
    salt: 'Pregabalin',
    manufacturer: 'Divine Medicare',
    mfgDate: 'May 2026',
    expDate: 'See label',
    category: 'NSQ',
    reason: 'Failed Assay — measured 211.16 mg/capsule vs 300.0 mg labeled claim.',
    labName: 'State Drugs Testing Lab',
    alertMonth: 'July 2026',
    source: 'CDSCO_STATE',
  },
  {
    batchNo: 'MC004',
    productName: 'Itraconazole 100 mg Capsules',
    salt: 'Itraconazole',
    manufacturer: 'MK Healthcare',
    mfgDate: '2025',
    expDate: 'See label',
    category: 'NSQ',
    reason: 'Failed Assay content and monograph composition conformity.',
    labName: 'State Drugs Testing Lab',
    alertMonth: 'July 2026',
    source: 'CDSCO_STATE',
  },
  {
    batchNo: 'PEP5001',
    productName: 'Pantoprazole Tablets IP',
    salt: 'Pantoprazole',
    manufacturer: 'Finecure Pharmaceuticals Ltd.',
    mfgDate: 'Feb 2025',
    expDate: 'Jan 2027',
    category: 'NSQ',
    reason: 'Failed Dissolution test as reported by state testing laboratory.',
    labName: 'SDTRL, Bhubaneswar',
    alertMonth: 'July 2026',
    source: 'CDSCO_STATE',
  },
  {
    batchNo: 'G2604H025',
    productName: 'Sodium Chloride Injection IP 0.9% w/v',
    salt: 'Sodium Chloride 0.9%',
    manufacturer: 'MKA Remedies Pvt. Ltd., Sitapur (UP)',
    mfgDate: 'May 2026',
    expDate: 'Apr 2028',
    category: 'NSQ',
    reason: 'Failed Particulate contamination test.',
    labName: 'CDL / CDSCO Central Alert',
    alertMonth: 'July 2026',
    source: 'CDSCO_CENTRAL',
  },
];

/**
 * Simulated signed delta update entries for demonstrating incremental delta sync
 * (clearly tagged with alertMonth "Demo Delta Pack v2").
 */
export const DEMO_DELTA_ENTRIES: SeedRecallRaw[] = [
  {
    batchNo: 'AZM-260914',
    productName: 'Azithromycin Tablets IP 500 mg (Demo Delta)',
    salt: 'Azithromycin',
    manufacturer: 'Demo Sample Alert Entry — Delta Sync Test',
    mfgDate: 'Sep 2026',
    expDate: 'Aug 2028',
    category: 'NSQ',
    reason: 'Synthetic delta test record: demonstrates Ed25519-signed incremental update over low bandwidth.',
    labName: 'BatchGuard Demo Publisher',
    alertMonth: 'Delta Sync Demo (v2)',
    source: 'PIPELINE_LOCAL',
  },
  {
    batchNo: 'TEL-4081B',
    productName: 'Telmisartan 40 mg Tablets IP (Demo Delta)',
    salt: 'Telmisartan',
    manufacturer: 'Demo Sample Alert Entry — Delta Sync Test',
    mfgDate: 'Aug 2026',
    expDate: 'Jul 2028',
    category: 'NSQ',
    reason: 'Synthetic delta test record: demonstrates look-alike OCR safety after offline pack import.',
    labName: 'BatchGuard Demo Publisher',
    alertMonth: 'Delta Sync Demo (v2)',
    source: 'PIPELINE_LOCAL',
  },
  {
    batchNo: 'CFX-9902S',
    productName: 'Cefixime Oral Suspension IP (Demo Spurious)',
    salt: 'Cefixime',
    manufacturer: 'Demo Sample Alert Entry — Spurious Simulation',
    mfgDate: 'Jul 2026',
    expDate: 'Jun 2028',
    category: 'SPURIOUS',
    reason: 'Synthetic delta test record: demonstrates immediate spurious alert escalation after delta sync.',
    labName: 'BatchGuard Demo Publisher',
    alertMonth: 'Delta Sync Demo (v2)',
    source: 'PIPELINE_LOCAL',
  },
];

/**
 * Exact monthly figures from Slide 2 of Incursion 2027 IdeaSubmissionNarrativeX.pptx
 * Sources: CDSCO monthly alerts via ETV Bharat, Newsonair, Asianet; PIB 24 Mar 2026.
 */
export const CDSCO_2026_MONTHLY_STATS = [
  { month: 'Mar', flagged: 168, note: 'NSQ + Spurious' },
  { month: 'Jul', flagged: 280, note: '40 Central + 240 State' },
  { month: 'Aug', flagged: 221, note: 'NSQ + Spurious' },
  { month: 'Sep', flagged: 331, note: 'NSQ + Spurious' },
  { month: 'Oct', flagged: 324, note: 'NSQ only' },
];

export const FY_2024_25_HEADLINE = {
  nsqSamples: 3104,
  totalTested: 116323,
  failureRatePct: ((3104 / 116323) * 100).toFixed(2),
};

export const INITIAL_HIT_REPORTS: HitReport[] = [
  {
    id: 'hit-demo-1',
    batchNo: 'CHT-50351',
    productName: 'Paracetamol Tablets IP 500 mg',
    category: 'NSQ',
    districtCode: 'MH-PUN',
    reportedAt: '2026-12-26T10:15:00.000Z',
    synced: true,
    verdict: 'RECALLED',
  },
  {
    id: 'hit-demo-2',
    batchNo: 'LM1888',
    productName: 'Buprenorphine Injection IP 2 ml',
    category: 'SPURIOUS',
    districtCode: 'MH-MUM',
    reportedAt: '2026-12-25T16:40:00.000Z',
    synced: true,
    verdict: 'RECALLED',
  },
  {
    id: 'hit-demo-3',
    batchNo: 'DMC-260508A',
    productName: 'Pregabalin Capsules IP 300 mg',
    category: 'NSQ',
    districtCode: 'GJ-AMD',
    reportedAt: '2026-12-24T09:20:00.000Z',
    synced: true,
    verdict: 'RECALLED',
  },
];

/**
 * Sample messy CDSCO-style CSV/table rows for the Regulator Ingestion & Review Console.
 * Intentionally includes casing issues, O/0 noise, missing expiry, and trailing spaces!
 */
export const SAMPLE_MESSY_INGEST_TEXT = `Batch No | Product | Manufacturer | Mfg | Exp | Category | Reason | Lab
amx-5O221  | Amoxicillin 500mg Capsules IP | Apex Demo Labs Pvt Ltd | Jan 2026 | Dec 2027 | NSQ | Failed Dissolution test (demo) | CDL Demo Lab
MET-8812   | Metformin HCl Tablets 500mg   | Sunrise Demo Pharma    | 2026     |          | NSQ | Assay below 85% claim (demo) | State Lab MH
CIP-9930X  | Ciprofloxacin Eye Drops       | BioTest Demo Unit      | Mar 2026 | Feb 2028 | SPURIOUS | Label-named firm denied batch | RDTL Demo
BAD        | Unclear Tablet Entry          |                        |          |          | NSQ | Row with missing batch/mfg    | Raw PDF OCR`;

/**
 * Featured quick-test pills for pharmacy counter & judge demo flow.
 */
export const QUICK_DEMO_BATCHES = [
  { code: 'CHT-50351', label: 'CHT-50351', tag: 'Demo Recalled', kind: 'recalled' as const },
  { code: 'CHT-5O35I', label: 'CHT-5O35I', tag: 'OCR 0/O + 1/I Slip', kind: 'recalled' as const },
  { code: 'LM1888', label: 'LM1888', tag: 'Spurious Alert', kind: 'recalled' as const },
  { code: 'DMC-260508A', label: 'DMC-260508A', tag: 'NSQ Assay Fail', kind: 'recalled' as const },
  { code: 'L09-250X', label: 'L09-250X', tag: 'Near-Match (1 off)', kind: 'unverified' as const },
  { code: 'PUNE-2026-K9', label: 'PUNE-2026-K9', tag: 'Not in Index', kind: 'clean' as const },
];

import { parseLedgerPdf } from '../parsers/ledger';
import { parseOutstandingPdf } from '../parsers/outstanding';
import { parsePartyPerformancePdf } from '../parsers/partyPerformance';
import { extractPdfText } from '../parsers/pdfText';
import { ParsedDataBundle } from '../types';

export const SAMPLE_PDF_PATHS = {
  ledger: '/assets/aistudio/0359530000265_989d91b9.pdf',
  outstanding: '/assets/aistudio/Outstanding_18.11.26_644e801e.pdf',
  partyPerformance: '/assets/aistudio/Party_Performance_55885ce3.pdf',
};

export const SAMPLE_AS_ON_DATE = '2026-11-18';

export async function loadSampleCaseBundle(): Promise<ParsedDataBundle> {
  const [ledgerBuf, outBuf, ppBuf] = await Promise.all([
    fetch(SAMPLE_PDF_PATHS.ledger).then((r) => {
      if (!r.ok) throw new Error('Failed to load sample ledger PDF');
      return r.arrayBuffer();
    }),
    fetch(SAMPLE_PDF_PATHS.outstanding).then((r) => {
      if (!r.ok) throw new Error('Failed to load sample outstanding PDF');
      return r.arrayBuffer();
    }),
    fetch(SAMPLE_PDF_PATHS.partyPerformance).then((r) => {
      if (!r.ok) throw new Error('Failed to load sample party performance PDF');
      return r.arrayBuffer();
    }),
  ]);

  const [ledgerPdf, outPdf, ppPdf] = await Promise.all([
    extractPdfText(ledgerBuf),
    extractPdfText(outBuf),
    extractPdfText(ppBuf),
  ]);

  const ledgers = parseLedgerPdf(ledgerPdf, '0359530000265.pdf');
  const outstanding = parseOutstandingPdf(outPdf, 'Outstanding_18.11.26.pdf');
  const partyPerformance = parsePartyPerformancePdf(ppPdf, 'Party_Performance.pdf');

  ledgers.forEach((l) => (l.parseSource = 'sample'));
  outstanding.parseSource = 'sample';
  partyPerformance.parseSource = 'sample';

  return {
    ledgers,
    outstanding,
    partyPerformance,
  };
}

import { useState } from 'react';
import ExcelJS from 'exceljs';
import { CheckCircle2, FlaskConical, Loader2, X, XCircle } from 'lucide-react';
import { createDefaultSettings } from '../data/defaults';
import { loadSampleCaseBundle, SAMPLE_AS_ON_DATE } from '../data/sampleCase';
import { calculateCof } from '../engine/cof';
import { calculateSettlement } from '../engine/settlement';
import { validateAll } from '../engine/validation';
import { sheetToDocxBlob } from '../exporters/docx';
import { sheetToPdfBytes } from '../exporters/pdf';
import { sheetToXlsxBuffer } from '../exporters/xlsx';
import { buildCofSheet } from '../layout/cofSheet';
import { buildSettlementSheet } from '../layout/settlementSheet';
import {
  SETTLEMENT_BASE_MERGES,
  validateSettlementWorkbook,
} from '../layout/settlementTemplate';

interface TestItem {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
}

interface SelfTestModalProps {
  onClose: () => void;
}

function approx(a: number, b: number, tol = 0.01): boolean {
  return Math.abs(a - b) <= tol;
}

export function SelfTestModal({ onClose }: SelfTestModalProps) {
  const [running, setRunning] = useState(false);
  const [results, setResults] = useState<TestItem[] | null>(null);

  const runTests = async () => {
    setRunning(true);
    const items: TestItem[] = [];
    try {
      const bundle = await loadSampleCaseBundle();
      const settings = createDefaultSettings();
      settings.masterDate = SAMPLE_AS_ON_DATE;
      settings.masterDateEdited = true;

      const ledger = bundle.ledgers[0];
      const lastTx = ledger?.transactions[ledger.transactions.length - 1];

      // Test 1: Ledger parses to 54 transaction rows; final balance principal 222,609.66
      const t1Ok =
        Boolean(ledger) &&
        ledger.transactions.length === 54 &&
        approx(lastTx?.balancePrincipal ?? 0, 222609.66, 0.001);
      items.push({
        id: 't1',
        label: '1. Ledger parsing (54 rows, final balance 222,609.66)',
        passed: t1Ok,
        detail: `Rows: ${ledger?.transactions.length ?? 0}, Final Balance Principal: ${(lastTx?.balancePrincipal ?? 0).toFixed(2)}`,
      });

      // Test 2: COF periods = 22 rows; total 156,189.90; realized 107,025.66; surplus 49,164.24
      const cof = calculateCof(
        bundle.ledgers,
        settings.rates,
        SAMPLE_AS_ON_DATE,
        bundle.partyPerformance
      );
      const t2Ok =
        cof.allRows.length === 22 &&
        approx(cof.totalCof, 156189.90, 0.01) &&
        approx(cof.totalAlreadyRealized, 107025.66, 0.01) &&
        approx(cof.surplusDeficit, 49164.24, 0.01);
      items.push({
        id: 't2',
        label: '2. COF calculation on 18/11/2026 (22 rows, 156,189.90)',
        passed: t2Ok,
        detail: `Rows: ${cof.allRows.length}, Total COF: ${cof.totalCof.toFixed(2)}, Realized: ${cof.totalAlreadyRealized.toFixed(2)}, Surplus/Deficit: ${cof.surplusDeficit.toFixed(2)}`,
      });

      // Test 3: Settlement values
      const sett = calculateSettlement(
        bundle.ledgers,
        bundle.outstanding,
        bundle.partyPerformance,
        cof,
        settings,
        SAMPLE_AS_ON_DATE
      );
      const branch = bundle.partyPerformance?.branchName ?? '';
      const client = bundle.outstanding?.customerName ?? '';
      const clStatus = bundle.outstanding?.accounts[0]?.status ?? '';
      const t3Ok =
        approx(sett.aPrincipal, 0.222609, 1e-6) &&
        approx(sett.aUnchargedCompensation, 0.056963, 1e-6) &&
        approx(sett.totalLiabilityA, 0.279572, 1e-6) &&
        approx(sett.bActualPrincipal, 0.5, 1e-6) &&
        approx(sett.bCostOfFund, 0.156189, 1e-6) &&
        approx(sett.bActualTotalRepayment, 0.385366, 1e-6) &&
        approx(sett.totalSettlementB, 0.270823, 1e-6) &&
        approx(sett.proposedWaiverC, 0.008749, 1e-6) &&
        branch.includes('PATIYA BRANCH') &&
        client.includes('ANOWAR HOSSAIN') &&
        clStatus === 'BL';
      items.push({
        id: 't3',
        label: '3. Settlement Summary values & metadata',
        passed: t3Ok,
        detail: `A=${sett.totalLiabilityA.toFixed(6)}, B=${sett.totalSettlementB.toFixed(6)}, C=${sett.proposedWaiverC.toFixed(6)}, Branch=${branch}, Client=${client}, CL=${clStatus}`,
      });

      // Test 4: Change date to 17/12/2026
      const cofDec17 = calculateCof(
        bundle.ledgers,
        settings.rates,
        '2026-12-17',
        bundle.partyPerformance
      );
      const lastRowDec17 = cofDec17.allRows[cofDec17.allRows.length - 1];
      const t4Ok =
        lastRowDec17?.startDate === '2026-10-11' &&
        lastRowDec17?.endDate === '2026-12-17' &&
        lastRowDec17?.effectiveDays === 68 &&
        approx(cofDec17.totalCof, 157716.27, 0.01);
      items.push({
        id: 't4',
        label: '4. Date change to 17/12/2026 (68 days, total 157,716.27)',
        passed: t4Ok,
        detail: `Last row: ${lastRowDec17?.startDate}..${lastRowDec17?.endDate} (${lastRowDec17?.effectiveDays} days), Total COF: ${cofDec17.totalCof.toFixed(2)}`,
      });

      // Test 5: Change 2025 rate 15.88 -> 16.00
      const editedRates = settings.rates.map((r) =>
        r.year === 2025 ? { ...r, rate: 16.0 } : r
      );
      const cofRate16 = calculateCof(
        bundle.ledgers,
        editedRates,
        SAMPLE_AS_ON_DATE,
        bundle.partyPerformance
      );
      const t5Ok = cofRate16.totalCof > cof.totalCof && cofRate16.allRows[12].rate === 16.0;
      items.push({
        id: 't5',
        label: '5. Edit 2025 rate (15.88 -> 16.00) recalculates rows 13-18',
        passed: t5Ok,
        detail: `New Total COF: ${cofRate16.totalCof.toFixed(2)} (was ${cof.totalCof.toFixed(2)})`,
      });

      // Test 6: Remove 2024 rate -> red error appears
      const missing2024Rates = settings.rates.filter((r) => r.year !== 2024);
      const cofNo2024 = calculateCof(
        bundle.ledgers,
        missing2024Rates,
        SAMPLE_AS_ON_DATE,
        bundle.partyPerformance
      );
      const valNo2024 = validateAll(
        bundle.ledgers,
        bundle.outstanding,
        bundle.partyPerformance,
        cofNo2024,
        SAMPLE_AS_ON_DATE,
        SAMPLE_AS_ON_DATE
      );
      const hasRed2024 = valNo2024.some(
        (v) => v.severity === 'error' && v.title.includes('2024')
      );
      items.push({
        id: 't6',
        label: '6. Removing 2024 rate raises blocking red validation error',
        passed: hasRed2024 && cofNo2024.missingRateYears.includes(2024),
        detail: hasRed2024 ? 'Red error flagged for missing 2024 rate.' : 'Missing error flag!',
      });

      // Test 7: Exports & ExcelJS read-back verification
      const cofSheet = buildCofSheet(
        cof,
        settings,
        client,
        clStatus,
        branch,
        SAMPLE_AS_ON_DATE
      );
      const setSheet = buildSettlementSheet(
        sett,
        settings,
        client,
        branch,
        SAMPLE_AS_ON_DATE
      );

      const [cofXlsx, setXlsx, cofDocx, setDocx, cofPdf, setPdf] = await Promise.all([
        sheetToXlsxBuffer(cofSheet),
        sheetToXlsxBuffer(setSheet),
        sheetToDocxBlob(cofSheet),
        sheetToDocxBlob(setSheet),
        sheetToPdfBytes(cofSheet),
        sheetToPdfBytes(setSheet),
      ]);

      const wbCof = new ExcelJS.Workbook();
      await wbCof.xlsx.load(cofXlsx.buffer as ArrayBuffer);
      const wsCof = wbCof.getWorksheet('Calculation of COF (2)');

      const wbSet = new ExcelJS.Workbook();
      await wbSet.xlsx.load(setXlsx.buffer as ArrayBuffer);
      const wsSet = wbSet.getWorksheet('Cust Name');

      const getFormula = (addr: string): string | undefined => {
        const val = wsSet?.getCell(addr).value;
        return val && typeof val === 'object' && 'formula' in val ? val.formula : undefined;
      };
      const mergeSet = new Set(wsSet?.model.merges ?? []);
      const mergesOk =
        mergeSet.size === SETTLEMENT_BASE_MERGES.length &&
        SETTLEMENT_BASE_MERGES.every((m) => mergeSet.has(m));
      const formulasOk =
        getFormula('B25') === 'B24+1' &&
        getFormula('B26') === 'B25+1' &&
        getFormula('B27') === 'B26+1' &&
        getFormula('K20') === 'SUM(K13:K19)' &&
        getFormula('K28') === 'SUM(K24:K26)-K27' &&
        getFormula('K30') === '(K20-K28)' &&
        getFormula('K33') === 'K13' &&
        getFormula('K34') === 'K14' &&
        getFormula('K35') === 'K15' &&
        getFormula('K37') === 'SUM(K33:K36)' &&
        getFormula('K38') === 'K17' &&
        getFormula('K39') === 'K18' &&
        getFormula('K41') === 'SUM(K33:K40)-K37';
      const tplValidation = validateSettlementWorkbook(wbSet, { readBack: true });

      const t7Ok =
        Boolean(wsCof) &&
        wsCof?.pageSetup.orientation === 'landscape' &&
        wsCof?.pageSetup.paperSize === 9 &&
        wsCof?.pageSetup.fitToWidth === 1 &&
        wsCof?.pageSetup.fitToHeight === 0 &&
        Boolean(wsSet) &&
        wsSet?.rowCount === 57 &&
        wsSet?.pageSetup.orientation === 'portrait' &&
        wsSet?.pageSetup.paperSize === 9 &&
        wsSet?.pageSetup.printArea === 'A1:L57' &&
        wsSet?.pageSetup.fitToWidth === 1 &&
        wsSet?.pageSetup.fitToHeight === 1 &&
        wsSet?.pageSetup.horizontalCentered === true &&
        wsSet?.pageSetup.verticalCentered === true &&
        wsSet?.pageSetup.showGridLines === false &&
        wsSet?.views?.[0]?.showGridLines === false &&
        mergesOk &&
        formulasOk &&
        tplValidation.valid &&
        cofDocx.size > 1000 &&
        setDocx.size > 1000 &&
        cofPdf.byteLength > 1000 &&
        setPdf.byteLength > 1000;

      items.push({
        id: 't7',
        label: '7. XLSX, DOCX & PDF export verification & page setup check',
        passed: t7Ok,
        detail: `COF XLSX=${cofXlsx.byteLength}B, Set XLSX=${setXlsx.byteLength}B (printArea=${wsSet?.pageSetup.printArea}, merges=${mergeSet.size}/${SETTLEMENT_BASE_MERGES.length}, formulasOk=${formulasOk}, templateChecks=${tplValidation.checkedCount} passed=${tplValidation.valid}${tplValidation.issues.length ? ` issues=${tplValidation.issues[0].cellOrRange}: ${tplValidation.issues[0].message}` : ''}), PDFs=${cofPdf.byteLength}B/${setPdf.byteLength}B`,
      });
    } catch (err) {
      items.push({
        id: 'err',
        label: 'Unexpected test failure',
        passed: false,
        detail: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setResults(items);
      setRunning(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-xs flex items-center justify-center p-4 animate-backdrop-fade">
      <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden animate-modal-in">
        <div className="px-6 py-4 border-b border-slate-200/80 flex items-center justify-between bg-slate-50/60">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-50 border border-blue-100 text-[#1d4ed8] flex items-center justify-center">
              <FlaskConical className="w-4 h-4" />
            </div>
            <h2 className="font-display text-base font-bold text-slate-900">
              Acceptance Self-Test Suite
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 text-slate-400 hover:text-slate-900 hover:bg-slate-200/60 rounded-lg cursor-pointer transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-4">
          <p className="text-sm text-slate-600 leading-relaxed">
            Runs all 7 acceptance checks against the bundled sample PDFs, calculation engine,
            rate/date recalculation, validation rules, and Excel/Word/PDF exporters.
          </p>

          {results && (
            <div className="space-y-2.5">
              {results.map((item) => (
                <div
                  key={item.id}
                  className={`p-3.5 rounded-xl border text-sm transition-colors ${
                    item.passed
                      ? 'bg-teal-50/60 border-teal-200/80 text-slate-900'
                      : 'bg-rose-50 border-rose-200/80 text-rose-950'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    {item.passed ? (
                      <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
                    ) : (
                      <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    )}
                    <div className="space-y-1 min-w-0">
                      <p className="font-semibold text-slate-900">{item.label}</p>
                      <p className="text-xs text-slate-600 font-mono tabular-nums break-words">
                        {item.detail}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-slate-200/80 bg-slate-50/60 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="btn-secondary px-4 py-2 text-sm rounded-lg"
          >
            Close
          </button>
          <button
            type="button"
            onClick={runTests}
            disabled={running}
            className="btn-primary px-5 py-2 text-sm rounded-lg"
          >
            {running && <Loader2 className="w-4 h-4 animate-spin" />}
            {running ? 'Running checks...' : results ? 'Run again' : 'Run all 7 tests'}
          </button>
        </div>
      </div>
    </div>
  );
}

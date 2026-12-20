import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;

const OCR_SCHEMAS: Record<string, { prompt: string; schema: Record<string, unknown> }> = {
  ledger: {
    prompt:
      'Extract this Investment Ledger Report PDF into structured JSON. Keep accountNo as exact text preserving leading zeros. Format all dates as YYYY-MM-DD.',
    schema: {
      type: 'object',
      properties: {
        accountNo: { type: 'string' },
        accountName: { type: 'string' },
        address: { type: 'string' },
        accountType: { type: 'string' },
        dateOfOpening: { type: 'string' },
        dateOfExpiry: { type: 'string' },
        lastTransactionDate: { type: 'string' },
        currentBalance: { type: 'number' },
        fromDate: { type: 'string' },
        toDate: { type: 'string' },
        printDate: { type: 'string' },
        bfPrincipal: { type: 'number' },
        transactions: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              date: { type: 'string' },
              debitPrincipal: { type: 'number' },
              debitGestation: { type: 'number' },
              debitProfit: { type: 'number' },
              debitCompensation: { type: 'number' },
              debitCharge: { type: 'number' },
              creditPrincipal: { type: 'number' },
              creditGestation: { type: 'number' },
              creditProfit: { type: 'number' },
              creditCompensation: { type: 'number' },
              creditCharge: { type: 'number' },
              balancePrincipal: { type: 'number' },
              balanceGestation: { type: 'number' },
              balanceProfit: { type: 'number' },
              balanceCompensation: { type: 'number' },
              balanceCharge: { type: 'number' },
              balanceTotal: { type: 'number' },
            },
            required: ['date', 'debitPrincipal', 'creditPrincipal', 'balancePrincipal'],
          },
        },
      },
      required: ['accountNo', 'transactions'],
    },
  },
  outstanding: {
    prompt:
      'Extract this Customer Outstanding Report PDF into structured JSON. Keep accountNo as exact text preserving leading zeros. Format dates as YYYY-MM-DD. Extract grandTotal strictly from the Grand Total row at the bottom of the table (do not sum individual accounts for grandTotal).',
    schema: {
      type: 'object',
      properties: {
        cisId: { type: 'string' },
        customerName: { type: 'string' },
        accounts: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              no: { type: 'integer' },
              accountNo: { type: 'string' },
              status: { type: 'string' },
              type: { type: 'string' },
              openDate: { type: 'string' },
              expireDate: { type: 'string' },
              disburse: { type: 'number' },
              rate: { type: 'number' },
              princOut: { type: 'number' },
              profitOut: { type: 'number' },
              compensation: { type: 'number' },
              unappliedPro: { type: 'number' },
              charge: { type: 'number' },
              rebate: { type: 'number' },
              netOut: { type: 'number' },
            },
            required: ['accountNo', 'status', 'princOut', 'netOut'],
          },
        },
        grandTotal: {
          type: 'object',
          properties: {
            disburse: { type: 'number' },
            princOut: { type: 'number' },
            profitOut: { type: 'number' },
            compensation: { type: 'number' },
            unappliedPro: { type: 'number' },
            charge: { type: 'number' },
            rebate: { type: 'number' },
            netOut: { type: 'number' },
          },
        },
      },
      required: ['customerName', 'accounts'],
    },
  },
  partyPerformance: {
    prompt:
      'Extract this Party Performance Report PDF into structured JSON. branchName is the branch line under Union Bank PLC. Format dates as YYYY-MM-DD. Extract recoveryPrincipal, recoveryProfit, recoveryOthers, recoveryCompensation, and recoveryTotal strictly from the Customer Total section under the Recovery Amt. column (not Product Total or individual accounts).',
    schema: {
      type: 'object',
      properties: {
        branchName: { type: 'string' },
        customerName: { type: 'string' },
        printDate: { type: 'string' },
        productName: { type: 'string' },
        sanctionAmount: { type: 'number' },
        disbursementPrincipal: { type: 'number' },
        recoveryPrincipal: { type: 'number' },
        recoveryProfit: { type: 'number' },
        recoveryOthers: { type: 'number' },
        recoveryCompensation: { type: 'number' },
        recoveryTotal: { type: 'number' },
        outstandingPrincipal: { type: 'number' },
        accounts: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              slNo: { type: 'integer' },
              accountNo: { type: 'string' },
              disbursementDate: { type: 'string' },
              expiryDate: { type: 'string' },
              disbursementPrincipal: { type: 'number' },
              recoveryPrincipal: { type: 'number' },
              outstandingPrincipal: { type: 'number' },
            },
            required: ['accountNo'],
          },
        },
      },
      required: ['branchName', 'customerName', 'disbursementPrincipal', 'recoveryTotal'],
    },
  },
};

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '25mb' }));

  app.post('/api/ocr', async (req, res) => {
    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        res.status(500).json({ error: 'Gemini API key is not configured on the server.' });
        return;
      }

      const { kind, mimeType, base64Data, fileName } = req.body ?? {};
      if (!kind || !OCR_SCHEMAS[kind] || !base64Data) {
        res.status(400).json({ error: 'Missing required OCR parameters.' });
        return;
      }

      const spec = OCR_SCHEMAS[kind];
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });

      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: [
          {
            type: 'document',
            mime_type: mimeType || 'application/pdf',
            data: base64Data,
          },
          {
            type: 'text',
            text: spec.prompt,
          },
        ],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: spec.schema,
        },
        store: false,
      });

      const rawJson = interaction.output_text?.trim();
      if (!rawJson) {
        res.status(502).json({ error: 'Gemini OCR returned an empty response.' });
        return;
      }

      const parsed = JSON.parse(rawJson);

      if (kind === 'ledger') {
        const txs = (parsed.transactions || []).map((t: Record<string, unknown>, idx: number) => ({
          id: `tx-ocr-${idx + 1}`,
          date: String(t.date || ''),
          debitPrincipal: Number(t.debitPrincipal || 0),
          debitGestation: Number(t.debitGestation || 0),
          debitProfit: Number(t.debitProfit || 0),
          debitCompensation: Number(t.debitCompensation || 0),
          debitCharge: Number(t.debitCharge || 0),
          creditPrincipal: Number(t.creditPrincipal || 0),
          creditGestation: Number(t.creditGestation || 0),
          creditProfit: Number(t.creditProfit || 0),
          creditCompensation: Number(t.creditCompensation || 0),
          creditCharge: Number(t.creditCharge || 0),
          balancePrincipal: Number(t.balancePrincipal || 0),
          balanceGestation: Number(t.balanceGestation || 0),
          balanceProfit: Number(t.balanceProfit || 0),
          balanceCompensation: Number(t.balanceCompensation || 0),
          balanceCharge: Number(t.balanceCharge || 0),
          balanceTotal: Number(t.balanceTotal || 0),
        }));
        res.json({
          data: [
            {
              id: `ledger-${parsed.accountNo || 'ocr'}`,
              fileName: fileName || 'ocr-ledger.pdf',
              accountNo: String(parsed.accountNo || ''),
              accountName: String(parsed.accountName || ''),
              address: String(parsed.address || ''),
              accountType: String(parsed.accountType || ''),
              dateOfOpening: String(parsed.dateOfOpening || ''),
              dateOfExpiry: String(parsed.dateOfExpiry || ''),
              lastTransactionDate: String(parsed.lastTransactionDate || ''),
              currentBalance: Number(parsed.currentBalance || 0),
              fromDate: String(parsed.fromDate || ''),
              toDate: String(parsed.toDate || ''),
              printDate: String(parsed.printDate || ''),
              bfBalances: {
                principal: Number(parsed.bfPrincipal || 0),
                gestation: 0,
                profit: 0,
                compensation: 0,
                charge: 0,
              },
              totals: {
                debitPrincipal: 0,
                debitGestation: 0,
                debitProfit: 0,
                debitCompensation: 0,
                debitCharge: 0,
                creditPrincipal: 0,
                creditGestation: 0,
                creditProfit: 0,
                creditCompensation: 0,
                creditCharge: 0,
              },
              transactions: txs,
              parseSource: 'gemini-ocr',
              warnings: ['Extracted via Gemini OCR. Please review every field carefully.'],
            },
          ],
        });
        return;
      }

      if (kind === 'outstanding') {
        const accounts = (parsed.accounts || []).map((a: Record<string, unknown>, idx: number) => ({
          id: `out-${a.accountNo || idx}`,
          no: Number(a.no || idx + 1),
          accountNo: String(a.accountNo || ''),
          status: String(a.status || ''),
          type: String(a.type || ''),
          openDate: String(a.openDate || ''),
          expireDate: String(a.expireDate || ''),
          disburse: Number(a.disburse || 0),
          rate: Number(a.rate || 0),
          princOut: Number(a.princOut || 0),
          profitOut: Number(a.profitOut || 0),
          compensation: Number(a.compensation || 0),
          unappliedPro: Number(a.unappliedPro || 0),
          charge: Number(a.charge || 0),
          rebate: Number(a.rebate || 0),
          netOut: Number(a.netOut || 0),
        }));
        const ocrGt = parsed.grandTotal as Record<string, unknown> | undefined;
        const grandTotal = ocrGt
          ? {
              disburse: Number(ocrGt.disburse || 0),
              princOut: Number(ocrGt.princOut || 0),
              profitOut: Number(ocrGt.profitOut || 0),
              compensation: Number(ocrGt.compensation || 0),
              unappliedPro: Number(ocrGt.unappliedPro || 0),
              charge: Number(ocrGt.charge || 0),
              rebate: Number(ocrGt.rebate || 0),
              netOut: Number(ocrGt.netOut || 0),
            }
          : accounts.reduce(
              (acc: Record<string, number>, row: Record<string, number>) => ({
                disburse: acc.disburse + row.disburse,
                princOut: acc.princOut + row.princOut,
                profitOut: acc.profitOut + row.profitOut,
                compensation: acc.compensation + row.compensation,
                unappliedPro: acc.unappliedPro + row.unappliedPro,
                charge: acc.charge + row.charge,
                rebate: acc.rebate + row.rebate,
                netOut: acc.netOut + row.netOut,
              }),
              {
                disburse: 0,
                princOut: 0,
                profitOut: 0,
                compensation: 0,
                unappliedPro: 0,
                charge: 0,
                rebate: 0,
                netOut: 0,
              }
            );
        res.json({
          data: {
            fileName: fileName || 'ocr-outstanding.pdf',
            cisId: String(parsed.cisId || ''),
            customerName: String(parsed.customerName || ''),
            accounts,
            grandTotal,
            parseSource: 'gemini-ocr',
            warnings: ['Extracted via Gemini OCR. Please review every field carefully.'],
          },
        });
        return;
      }

      // partyPerformance
      const accounts = (parsed.accounts || []).map((a: Record<string, unknown>, idx: number) => ({
        id: `pp-${a.accountNo || idx}`,
        slNo: Number(a.slNo || idx + 1),
        accountNo: String(a.accountNo || ''),
        disbursementDate: String(a.disbursementDate || ''),
        expiryDate: String(a.expiryDate || ''),
        adjustDate: '',
        productName: String(parsed.productName || ''),
        sanctionAmount: Number(parsed.sanctionAmount || 0),
        principal: {
          disbursement: Number(a.disbursementPrincipal || 0),
          recovery: Number(a.recoveryPrincipal || 0),
          outstanding: Number(a.outstandingPrincipal || 0),
        },
        profit: { disbursement: 0, recovery: 0, outstanding: 0 },
        others: { disbursement: 0, recovery: 0, outstanding: 0 },
        compensation: { disbursement: 0, recovery: 0, outstanding: 0 },
        total: { disbursement: 0, recovery: 0, outstanding: 0 },
        income: 0,
        rebateAllowed: 0,
      }));
      res.json({
        data: {
          fileName: fileName || 'ocr-party-performance.pdf',
          branchName: String(parsed.branchName || ''),
          customerName: String(parsed.customerName || ''),
          printDate: String(parsed.printDate || ''),
          productName: String(parsed.productName || ''),
          sanctionAmount: Number(parsed.sanctionAmount || 0),
          accounts,
          customerTotal: {
            principal: {
              disbursement: Number(parsed.disbursementPrincipal || 0),
              recovery: Number(parsed.recoveryPrincipal || 0),
              outstanding: Number(parsed.outstandingPrincipal || 0),
            },
            profit: {
              disbursement: Number(parsed.recoveryProfit || 0),
              recovery: Number(parsed.recoveryProfit || 0),
              outstanding: 0,
            },
            others: {
              disbursement: Number(parsed.recoveryOthers || 0),
              recovery: Number(parsed.recoveryOthers || 0),
              outstanding: 0,
            },
            compensation: {
              disbursement: Number(parsed.recoveryCompensation || 0),
              recovery: Number(parsed.recoveryCompensation || 0),
              outstanding: 0,
            },
            total: {
              disbursement: 0,
              recovery: Number(parsed.recoveryTotal || 0),
              outstanding: Number(parsed.outstandingPrincipal || 0),
            },
            income: Number(parsed.recoveryProfit || 0),
            rebateAllowed: 0,
          },
          uncertainFields: [],
          parseSource: 'gemini-ocr',
          warnings: ['Extracted via Gemini OCR. Please review every field carefully.'],
        },
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'OCR processing error';
      res.status(500).json({ error: message });
    }
  });

  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: false,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();

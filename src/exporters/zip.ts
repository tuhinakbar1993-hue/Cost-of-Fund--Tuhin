import JSZip from 'jszip';
import { Sheet } from '../layout/types';
import { sheetToDocxBlob } from './docx';
import { sheetToPdfBytes } from './pdf';
import { sheetToXlsxBuffer } from './xlsx';

export async function buildAllExportsZip(
  cofSheet: Sheet,
  settlementSheet: Sheet
): Promise<Blob> {
  const [cofXlsx, cofDocx, cofPdf, setXlsx, setDocx, setPdf] = await Promise.all([
    sheetToXlsxBuffer(cofSheet),
    sheetToDocxBlob(cofSheet),
    sheetToPdfBytes(cofSheet),
    sheetToXlsxBuffer(settlementSheet),
    sheetToDocxBlob(settlementSheet),
    sheetToPdfBytes(settlementSheet),
  ]);

  const zip = new JSZip();
  zip.file('Cost_of_Fund.xlsx', cofXlsx);
  zip.file('Cost_of_Fund.docx', cofDocx);
  zip.file('Cost_of_Fund.pdf', cofPdf);
  zip.file('Settlement_Summary.xlsx', setXlsx);
  zip.file('Settlement_Summary.docx', setDocx);
  zip.file('Settlement_Summary.pdf', setPdf);

  return zip.generateAsync({ type: 'blob' });
}

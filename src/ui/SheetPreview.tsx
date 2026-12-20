import React from 'react';
import { formatCellDisplay } from '../layout/formatCell';
import { Sheet, SheetCell, SheetMerge } from '../layout/types';

interface SheetPreviewProps {
  sheet: Sheet;
  zoom?: number;
}

function parsePrintAreaBounds(sheet: Sheet): { maxRow: number; maxCol: number } {
  if (!sheet.page.printArea) {
    return { maxRow: sheet.rows.length, maxCol: sheet.columns.length };
  }
  const m = sheet.page.printArea.match(/^[A-Z]+\d+:([A-Z]+)(\d+)$/i);
  if (!m) {
    return { maxRow: sheet.rows.length, maxCol: sheet.columns.length };
  }
  const colStr = m[1].toUpperCase();
  let maxCol = 0;
  for (let i = 0; i < colStr.length; i++) {
    maxCol = maxCol * 26 + (colStr.charCodeAt(i) - 64);
  }
  return {
    maxRow: Math.min(Number(m[2]), sheet.rows.length),
    maxCol: Math.min(maxCol, sheet.columns.length),
  };
}

function argbToCss(argb?: string): string | undefined {
  if (!argb) return undefined;
  const hex = argb.length === 8 ? argb.slice(2) : argb;
  return `#${hex}`;
}

export function SheetPreview({ sheet, zoom = 1 }: SheetPreviewProps) {
  const { maxRow, maxCol } = parsePrintAreaBounds(sheet);

  const cellMap = new Map<string, SheetCell>();
  for (const c of sheet.cells) {
    if (c.r <= maxRow && c.c <= maxCol) {
      cellMap.set(`${c.r}:${c.c}`, c);
    }
  }

  const mergeByAnchor = new Map<string, SheetMerge>();
  const mergedSkip = new Set<string>();
  for (const m of sheet.merges) {
    if (m.startRow > maxRow || m.startCol > maxCol) continue;
    const endRow = Math.min(m.endRow, maxRow);
    const endCol = Math.min(m.endCol, maxCol);
    mergeByAnchor.set(`${m.startRow}:${m.startCol}`, { ...m, endRow, endCol });
    for (let r = m.startRow; r <= endRow; r++) {
      for (let c = m.startCol; c <= endCol; c++) {
        if (r !== m.startRow || c !== m.startCol) {
          mergedSkip.add(`${r}:${c}`);
        }
      }
    }
  }

  const totalWidthPx = sheet.columns
    .slice(0, maxCol)
    .reduce((sum, col) => sum + col.widthPx, 0);

  return (
    <div className="overflow-auto bg-slate-100/90 p-5 md:p-8 rounded-2xl border border-slate-200/80 shadow-inner">
      <div
        className="bg-white shadow-[0_14px_38px_-12px_rgba(15,23,42,0.18),0_2px_6px_rgba(15,23,42,0.06)] mx-auto border border-slate-200/70 rounded-[2px] p-6 sheet-preview-font text-black transition-all duration-150"
        style={{
          width: `${Math.round(totalWidthPx * zoom) + 48}px`,
        }}
      >
        <table
          className="border-collapse table-fixed"
          style={{
            width: `${Math.round(totalWidthPx * zoom)}px`,
          }}
        >
          <colgroup>
            {sheet.columns.slice(0, maxCol).map((col, idx) => (
              <col key={idx} style={{ width: `${col.widthPx * zoom}px` }} />
            ))}
          </colgroup>
          <tbody>
            {sheet.rows.slice(0, maxRow).map((row, rIdx) => {
              const r = rIdx + 1;
              const rowHeightPx = row.heightPt * 1.3333 * zoom;

              return (
                <tr key={r} style={{ height: `${rowHeightPx}px` }}>
                  {sheet.columns.slice(0, maxCol).map((_, cIdx) => {
                    const c = cIdx + 1;
                    const key = `${r}:${c}`;
                    if (mergedSkip.has(key)) return null;

                    const merge = mergeByAnchor.get(key);
                    const colSpan = merge ? merge.endCol - merge.startCol + 1 : 1;
                    const rowSpan = merge ? merge.endRow - merge.startRow + 1 : 1;
                    const cell = cellMap.get(key);
                    const st = cell?.style;
                    const borders = st?.borders;

                    const cellText = cell ? formatCellDisplay(cell) : '';
                    const isEmptyOrAbsent = (rr: number, cc: number) => {
                      const nb = cellMap.get(`${rr}:${cc}`);
                      if (mergedSkip.has(`${rr}:${cc}`)) return false;
                      if (!nb) return true;
                      const nbVal = formatCellDisplay(nb);
                      return !nbVal && !nb.style.borders?.left && !nb.style.borders?.top && !nb.style.fillArgb;
                    };
                    const canOverflowRight =
                      Boolean(cellText) &&
                      !st?.wrapText &&
                      (st?.hAlign ?? 'left') === 'left' &&
                      !borders?.right &&
                      c < maxCol &&
                      colSpan === 1 &&
                      isEmptyOrAbsent(r, c + 1);

                    const tdStyle: React.CSSProperties = {
                      fontSize: `${(st?.fontSize ?? 10.5) * 1.3333 * zoom}px`,
                      fontWeight: st?.bold ? 700 : 400,
                      fontStyle: st?.italic ? 'italic' : 'normal',
                      textAlign: st?.hAlign || 'left',
                      verticalAlign: st?.vAlign || 'top',
                      whiteSpace: st?.wrapText ? 'normal' : 'nowrap',
                      overflow: canOverflowRight ? 'visible' : 'hidden',
                      position: canOverflowRight ? 'relative' : undefined,
                      zIndex: canOverflowRight ? 1 : undefined,
                      backgroundColor: argbToCss(st?.fillArgb),
                      borderTop: borders?.top ? '1px solid #000' : 'none',
                      borderBottom: borders?.bottom ? '1px solid #000' : 'none',
                      borderLeft: borders?.left ? '1px solid #000' : 'none',
                      borderRight: borders?.right ? '1px solid #000' : 'none',
                      paddingLeft: `${3 * zoom}px`,
                      paddingRight: `${3 * zoom}px`,
                      paddingTop: 0,
                      paddingBottom: 0,
                      lineHeight: 1.15,
                    };

                    return (
                      <td
                        key={c}
                        colSpan={colSpan > 1 ? colSpan : undefined}
                        rowSpan={rowSpan > 1 ? rowSpan : undefined}
                        style={tdStyle}
                      >
                        {cell ? formatCellDisplay(cell) : ''}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

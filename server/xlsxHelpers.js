const FONT = { name: 'Arial', size: 10 };
const TITLE_FILL = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF142A41' } };
const SECTION_FILL = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE9DFCF' } };
const HEADER_FILL = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF4EFE7' } };
const borderThin = { style: 'thin', color: { argb: 'FF000000' } };
const BORDER = { top: borderThin, bottom: borderThin, left: borderThin, right: borderThin };
function cell(ws, r, c, value, opts = {}) {
  const cl = ws.getCell(r, c);
  cl.value = value;
  cl.font = { ...FONT, bold: !!opts.bold, italic: !!opts.italic, color: { argb: opts.color || 'FF000000' } };
  cl.border = BORDER;
  cl.alignment = { horizontal: opts.align || 'left', vertical: 'middle', wrapText: !!opts.wrap };
  if (opts.fill) cl.fill = opts.fill;
  if (opts.numFmt) cl.numFmt = opts.numFmt;
  return cl;
}
function mergeTitle(ws, r, c1, c2, text) {
  ws.mergeCells(r, c1, r, c2);
  cell(ws, r, c1, text, { bold: true, fill: TITLE_FILL, align: 'center', color: 'FFFFFFFF' });
  ws.getRow(r).height = 22;
}
function sectionHeader(ws, r, c1, c2, text) {
  ws.mergeCells(r, c1, r, c2);
  cell(ws, r, c1, text, { bold: true, fill: SECTION_FILL, align: 'left', color: 'FF002060' });
}
function tableHeader(ws, r, headers) {
  headers.forEach((h, i) => cell(ws, r, i + 1, h, { bold: true, fill: HEADER_FILL, align: 'center', wrap: true, color: 'FF002060' }));
}
function writeSection(ws, startRow, title, headers, rows, rowWriter, colSpan = 9) {
  let r = startRow;
  sectionHeader(ws, r, 1, colSpan, title); r += 1;
  tableHeader(ws, r, headers);
  // Stretch the last column so every table is as wide as its section title
  const last = headers.length;
  const stretch = (row) => { if (last < colSpan) ws.mergeCells(row, last, row, colSpan); };
  stretch(r); r += 1;
  const dataStart = r;
  if (!rows.length) {
    ws.mergeCells(r, 1, r, colSpan);
    cell(ws, r, 1, '\u2014 none \u2014', { italic: true, align: 'center' });
    r += 1;
  } else {
    rows.forEach((row, i) => {
      cell(ws, r, 1, i + 1, { align: 'center' }); rowWriter(ws, r, row, i);
      for (let c = 2; c <= last; c += 1) ws.getCell(r, c).alignment = { ...ws.getCell(r, c).alignment, vertical: 'middle', wrapText: true };
      stretch(r); r += 1;
    });
  }
  const dataEnd = r - 1;
  return { dataStart, dataEnd, nextRow: r + 1 };
}
module.exports = { FONT, TITLE_FILL, SECTION_FILL, HEADER_FILL, BORDER, cell, mergeTitle, sectionHeader, tableHeader, writeSection };

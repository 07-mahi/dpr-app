const fs = require('fs');
const path = require('path');
const ExcelJS = require('exceljs');
const { cell, mergeTitle, sectionHeader, writeSection, HEADER_FILL } = require('./xlsxHelpers');
const { summarise } = require('./carryForward');
async function generateExcel(finalData, outPath) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('DPR');
  const h = finalData.header;
  const s = finalData.sections;
  let row = 1;
  // Logo gets its own row above the title banner
  ws.mergeCells(row, 1, row, 9);
  ws.getRow(row).height = 82; // points, tall enough for the logo
  const logoPath = path.join(__dirname, 'assets', 'bricklane-logo.png');
  const logo = fs.existsSync(logoPath) ? wb.addImage({ filename: logoPath, extension: 'png' }) : null;
  const logoRow = row - 1;
  row += 1;
  mergeTitle(ws, row, 1, 9, 'DAILY PROGRESS REPORT'); row += 1;
  [['Owner/Client', h.companyName], ['PMC/Contractor', h.pmc], ['Name of project / site', h.siteName], ['Date', h.date]].forEach(([label, value]) => {
    ws.mergeCells(row, 1, row, 3); cell(ws, row, 1, label, { bold: true });
    ws.mergeCells(row, 4, row, 9); cell(ws, row, 4, value || ''); row += 1;
  });
  row += 1;
  ({ nextRow: row } = writeSection(ws, row, "A. Day's Activities", ['Sr', 'Description', 'Unit', 'Estimated Qty', 'Qty Till Date', 'Qty Today', '% Comp.', 'Remarks'], s.activities, (sheet, r, item) => {
    cell(sheet, r, 2, item.description || ''); cell(sheet, r, 3, item.unit || '', { align: 'center' });
    cell(sheet, r, 4, item.estimatedQty ?? '', { align: 'center' }); cell(sheet, r, 5, item.qtyTillDate ?? '', { align: 'center' });
    cell(sheet, r, 6, item.qtyToday ?? '', { align: 'center' });
    cell(sheet, r, 7, { formula: `IFERROR(E${r}/D${r},0)` }, { align: 'center', numFmt: '0%' });
    cell(sheet, r, 8, item.remarks || '');
  }));
  // B. Manpower: one line per labour category, contractor cells merged down its block
  const mp = summarise(s.manpower);
  const line = (sr, name, category, nos, opts = {}) => {
    cell(ws, row, 1, sr, { align: 'center' }); cell(ws, row, 2, name, { wrap: true });
    ws.mergeCells(row, 3, row, 6); cell(ws, row, 3, category, opts);
    ws.mergeCells(row, 7, row, 9); cell(ws, row, 7, nos, { ...opts, align: 'center' });
    row += 1;
  };
  sectionHeader(ws, row, 1, 9, 'B. Buildingwise Manpower'); row += 1;
  const head = { bold: true, fill: HEADER_FILL, color: 'FF002060' };
  line('Sr', 'Contractor', 'Labour Category', 'Nos', head);
  [1, 2].forEach((c) => cell(ws, row - 1, c, c === 1 ? 'Sr' : 'Contractor', head));
  const totalCells = [];
  mp.contractors.forEach((c, i) => {
    const start = row;
    c.items.forEach((it) => line(i + 1, c.name, it.category || '\u2014', it.nos));
    line(i + 1, c.name, 'Contractor total', { formula: `SUM(G${start}:G${row - 1})`, result: c.total }, { bold: true });
    ws.mergeCells(start, 1, row - 1, 1); ws.mergeCells(start, 2, row - 1, 2);
    totalCells.push(`G${row - 1}`);
  });
  if (totalCells.length) {
    line('', '', 'Grand total', { formula: totalCells.join('+'), result: mp.grandTotal }, { bold: true });
    if (mp.categories.length) {
      ws.mergeCells(row, 1, row, 9);
      cell(ws, row, 1, 'By category: ' + mp.categories.map((c) => `${c.category} ${c.nos}`).join(', '), { wrap: true });
      ws.getRow(row).height = 28; row += 1;
    }
  } else {
    ws.mergeCells(row, 1, row, 9); cell(ws, row, 1, '\u2014 none \u2014', { italic: true, align: 'center' }); row += 1;
  }
  row += 1;
  ({ nextRow: row } = writeSection(ws, row, 'C. Material Status', ['Sr', 'Description', 'Unit', 'Total Received', 'Consumption', 'Balance', 'Remarks'], s.materials, (sheet, r, item) => {
    cell(sheet, r, 2, item.description || ''); cell(sheet, r, 3, item.unit || '', { align: 'center' });
    cell(sheet, r, 4, item.received ?? 0, { align: 'center' }); cell(sheet, r, 5, item.consumption ?? 0, { align: 'center' });
    cell(sheet, r, 6, { formula: `D${r}-E${r}` }, { align: 'center' }); cell(sheet, r, 7, item.remark || '');
  }));
  ({ nextRow: row } = writeSection(ws, row, 'D. Machinery', ['Sr', 'Name of Machinery', 'Numbers', 'Remarks'], s.machinery, (sheet, r, item) => {
    cell(sheet, r, 2, item.name || ''); cell(sheet, r, 3, item.numbers ?? '', { align: 'center' }); cell(sheet, r, 5, item.remark || '');
  }));
  ({ nextRow: row } = writeSection(ws, row, 'E. Special Site Visits', ['Sr', 'Firm', 'Visitor', 'Purpose'], s.siteVisits, (sheet, r, item) => {
    cell(sheet, r, 2, item.firm || ''); cell(sheet, r, 3, item.visitor || ''); cell(sheet, r, 4, item.purpose || '');
  }));
  ({ nextRow: row } = writeSection(ws, row, 'F. Site Instruction', ['Sr', 'Instruction', 'Given By', 'Remarks'], s.instructions, (sheet, r, item) => {
    cell(sheet, r, 2, item.instruction || ''); cell(sheet, r, 3, item.givenBy || ''); cell(sheet, r, 4, item.remarks || '');
  }));
  ({ nextRow: row } = writeSection(ws, row, 'G. Planned V/S Achieved', ['Sr', 'Description', 'Unit', 'Planned', 'Achieved', 'Remarks'], s.plannedVsAchieved, (sheet, r, item) => {
    cell(sheet, r, 2, item.description || '', { wrap: true }); cell(sheet, r, 3, item.unit || '', { align: 'center' });
    cell(sheet, r, 4, item.planned || '', { wrap: true }); cell(sheet, r, 5, item.achieved || '', { wrap: true }); cell(sheet, r, 6, item.remarks || '');
  }));
  ({ nextRow: row } = writeSection(ws, row, 'H. Delay', ['Sr', 'Description', 'Reason for Delay'], s.delays, (sheet, r, item) => {
    cell(sheet, r, 2, item.description || ''); cell(sheet, r, 3, item.reason || '');
  }));
  ({ nextRow: row } = writeSection(ws, row, 'I. Plan for Next Day', ['Sr', 'Description', 'Planned Qty', 'Unit', 'Remarks'], s.nextDayPlan, (sheet, r, item) => {
    cell(sheet, r, 2, item.description || ''); cell(sheet, r, 3, item.plannedQty ?? '', { align: 'center' });
    cell(sheet, r, 4, item.unit || '', { align: 'center' }); cell(sheet, r, 5, item.resourceNeeded || '');
  }));
  ({ nextRow: row } = writeSection(ws, row, 'J. Petty Cash', ['Sr', 'Description', 'Amount Received (Rs.)', 'Expenses', 'Balance'], s.pettyCash, (sheet, r, item, i) => {
    cell(sheet, r, 2, item.description || ''); cell(sheet, r, 3, item.amountIn ?? 0, { align: 'center' }); cell(sheet, r, 4, item.expenditure ?? 0, { align: 'center' });
    const formula = i === 0 ? `C${r}-D${r}` : `E${r - 1}+C${r}-D${r}`;
    cell(sheet, r, 5, { formula }, { align: 'center' });
  }));
  sectionHeader(ws, row, 1, 9, 'K. Site Images'); row += 1;
  const grouped = {};
  (s.siteImages || []).forEach((img) => { const tag = img.building || 'Untagged'; (grouped[tag] = grouped[tag] || []).push(img); });
  const visitPhotos = (s.siteVisits || []).filter((v) => v.photoPath);
  if (visitPhotos.length) grouped['Special Site Visits'] = (grouped['Special Site Visits'] || []).concat(visitPhotos);
  const tags = Object.keys(grouped);
  if (!tags.length) {
    ws.mergeCells(row, 1, row, 9); cell(ws, row, 1, '\u2014 none \u2014', { italic: true, align: 'center' }); row += 2;
  } else {
    for (const tag of tags) {
      // The long visit heading gets its own row so photos don't cover it
      if (tag === 'Special Site Visits') { ws.mergeCells(row, 1, row, 9); cell(ws, row, 1, tag, { bold: true }); row += 1; }
      else cell(ws, row, 1, tag, { bold: true });
      const imgs = grouped[tag]; let col = 2; let placedAny = false;
      for (const img of imgs) {
        if (!img.photoPath) continue;
        const abs = path.isAbsolute(img.photoPath) ? img.photoPath : path.join(__dirname, 'data', 'uploads', img.photoPath);
        if (!fs.existsSync(abs)) continue;
        const ext = path.extname(abs).replace('.', '').toLowerCase();
        const imgExt = ['png', 'jpeg', 'gif'].includes(ext) ? ext : 'jpeg';
        const imageId = wb.addImage({ buffer: fs.readFileSync(abs), extension: imgExt });
        ws.addImage(imageId, { tl: { col: col - 1, row: row - 1 }, ext: { width: 140, height: 100 } });
        placedAny = true; col += 2;
      }
      ws.getRow(row).height = 78;
      if (!placedAny) cell(ws, row, 2, '(no photo uploaded)', { italic: true });
      row += 1;
    }
    row += 1;
  }
  ws.columns = [{ width: 6 }, { width: 30 }, { width: 10 }, { width: 13 }, { width: 13 }, { width: 11 }, { width: 10 }, { width: 22 }, { width: 12 }];
  ws.getColumn(1).alignment = { horizontal: 'center', vertical: 'middle' };
  // Print on A4 landscape, one page wide
  ws.pageSetup = { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 };
  ws.views = [{ state: 'frozen', ySplit: 6 }];
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  // Placed after the column widths are set, so its right edge lines up with column I
  const px = (c) => Math.floor((ws.getColumn(c).width || 9) * 7 + 5);
  let col = 9;
  let left = 130; // logo width still to fit, counting back from the right edge
  while (left > px(col)) { left -= px(col); col -= 1; }
  if (logo !== null) ws.addImage(logo, { tl: { col: col - 1 + (px(col) - left) / px(col), row: logoRow + 0.02 }, ext: { width: 130, height: 104 } });
  await wb.xlsx.writeFile(outPath);
  return outPath;
}
module.exports = { generateExcel };

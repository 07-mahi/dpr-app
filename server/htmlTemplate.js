const { summarise } = require('./carryForward');
// A missing logo must not stop the server: reports are then made without it
const LOGO_PATH = require('path').join(__dirname, 'assets', 'bricklane-logo.png');
const HAS_LOGO = require('fs').existsSync(LOGO_PATH);
if (!HAS_LOGO) console.warn(`Report logo not found: ${LOGO_PATH}`);
const LOGO = HAS_LOGO ? `<img class="logo" alt="Bricklane" src="data:image/png;base64,${require('fs').readFileSync(LOGO_PATH).toString('base64')}" />` : '';
function esc(v) { if (v === null || v === undefined) return ''; return String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
function pct(v) { const n = Number(v) || 0; return `${Math.round(n * 100)}%`; }
function num(v) { const n = Number(v); return Number.isFinite(n) ? n : ''; }
function photoDataUri(photoPath, uploadsDir) {
  if (!photoPath) return null;
  const fs = require('fs'); const path = require('path');
  const abs = path.isAbsolute(photoPath) ? photoPath : path.join(uploadsDir, photoPath);
  if (!fs.existsSync(abs)) return null;
  const ext = path.extname(abs).replace('.', '').toLowerCase();
  const mime = ext === 'png' ? 'image/png' : ext === 'gif' ? 'image/gif' : 'image/jpeg';
  return `data:${mime};base64,${fs.readFileSync(abs).toString('base64')}`;
}
function table(headers, rows, rowRenderer) {
  return `<table><thead><tr>${headers.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.length ? rows.map((row, i) => `<tr>${rowRenderer(row, i)}</tr>`).join('') : `<tr><td colspan="${headers.length}" class="empty">\u2014 none \u2014</td></tr>`}</tbody></table>`;
}
// Keeps a heading on the same page as its table. Short sections move as one block;
// long ones may split between rows, but never straight after the heading.
function section(title, body) {
  const short = body.startsWith('<table') && body.split('<tr').length <= 16;
  return `<div class="${short ? 'keep' : 'flow'}"><h2>${title}</h2>${body}</div>`;
}
function buildHtml(finalData, uploadsDir) {
  const h = finalData.header; const s = finalData.sections;
  const activities = table(['Sr', 'Description', 'Unit', 'Estimated Qty', 'Qty Till Date', 'Qty Today', '% Comp.', 'Remarks'], s.activities, (r, i) => `<td>${i + 1}</td><td>${esc(r.description)}</td><td>${esc(r.unit)}</td><td>${num(r.estimatedQty)}</td><td>${num(r.qtyTillDate)}</td><td>${num(r.qtyToday)}</td><td>${pct(r.percentComplete)}</td><td>${esc(r.remarks)}</td>`);
  const mp = summarise(s.manpower);
  const mpBody = mp.contractors.map((c, i) => c.items.map((it, n) => `<tr>${n ? '' : `<td rowspan="${c.items.length + 1}">${i + 1}</td><td rowspan="${c.items.length + 1}">${esc(c.name)}</td>`}<td>${esc(it.category || '\u2014')}</td><td>${it.nos}</td></tr>`).join('') + `<tr><td><b>Contractor total</b></td><td><b>${c.total}</b></td></tr>`).join('');
  const manpower = `<table><thead><tr><th>Sr</th><th>Contractor</th><th>Labour Category</th><th>Nos</th></tr></thead><tbody>${mpBody || '<tr><td colspan="4" class="empty">\u2014 none \u2014</td></tr>'}</tbody></table>` + (mp.contractors.length ? `<div class="totalline">${mp.categories.map((c) => `${esc(c.category)} ${c.nos}`).join(', ')}${mp.categories.length ? '. ' : ''}<b>Grand total ${mp.grandTotal}</b></div>` : '');
  const materials = table(['Sr', 'Description', 'Unit', 'Total Received', 'Consumption', 'Balance', 'Remarks'], s.materials, (r, i) => `<td>${i + 1}</td><td>${esc(r.description)}</td><td>${esc(r.unit)}</td><td>${num(r.received)}</td><td>${num(r.consumption)}</td><td><b>${num(r.balance)}</b></td><td>${esc(r.remark)}</td>`);
  const machinery = table(['Sr', 'Machine', 'Numbers', 'Remarks'], s.machinery, (r, i) => `<td>${i + 1}</td><td>${esc(r.name)}</td><td>${num(r.numbers)}</td><td>${esc(r.remark)}</td>`);
  const siteVisits = table(['Sr', 'Firm', 'Visitor', 'Purpose'], s.siteVisits, (r, i) => `<td>${i + 1}</td><td>${esc(r.firm)}</td><td>${esc(r.visitor)}</td><td>${esc(r.purpose)}</td>`);
  const instructions = table(['Sr', 'Instruction', 'Given By', 'Remarks'], s.instructions, (r, i) => `<td>${i + 1}</td><td>${esc(r.instruction)}</td><td>${esc(r.givenBy)}</td><td>${esc(r.remarks)}</td>`);
  const plannedVsAchieved = table(['Sr', 'Description', 'Unit', 'Planned', 'Achieved', 'Remarks'], s.plannedVsAchieved, (r, i) => `<td>${i + 1}</td><td>${esc(r.description)}</td><td>${esc(r.unit)}</td><td>${esc(r.planned)}</td><td>${esc(r.achieved)}</td><td>${esc(r.remarks)}</td>`);
  const delays = table(['Sr', 'Description', 'Reason for Delay'], s.delays, (r, i) => `<td>${i + 1}</td><td>${esc(r.description)}</td><td>${esc(r.reason)}</td>`);
  const nextDayPlan = table(['Sr', 'Description', 'Planned Qty', 'Unit', 'Remarks'], s.nextDayPlan, (r, i) => `<td>${i + 1}</td><td>${esc(r.description)}</td><td>${num(r.plannedQty)}</td><td>${esc(r.unit)}</td><td>${esc(r.resourceNeeded)}</td>`);
  const pettyCash = table(['Sr', 'Description', 'Amount Received (Rs.)', 'Expenses', 'Balance'], s.pettyCash, (r, i) => `<td>${i + 1}</td><td>${esc(r.description)}</td><td>${num(r.amountIn)}</td><td>${num(r.expenditure)}</td><td><b>${num(r.balance)}</b></td>`);
  const grouped = {};
  (s.siteImages || []).forEach((img) => { const tag = img.building || 'Untagged'; (grouped[tag] = grouped[tag] || []).push(img); });
  const visitPhotos = (s.siteVisits || []).filter((v) => v.photoPath);
  if (visitPhotos.length) grouped['Special Site Visits'] = (grouped['Special Site Visits'] || []).concat(visitPhotos);
  const tags = Object.keys(grouped);
  const images = tags.length ? tags.map((tag) => `<div class="imggroup"><div class="imgtag">${esc(tag)}</div><div class="imgrow">${grouped[tag].map((img) => { const uri = photoDataUri(img.photoPath, uploadsDir); return uri ? `<img class="sitephoto" src="${uri}" />` : `<div class="imgcard">(no photo)</div>`; }).join('')}</div></div>`).join('') : '<p class="empty">\u2014 no photos \u2014</p>';
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
  * { box-sizing: border-box; } body { font-family: Arial, Helvetica, sans-serif; font-size: 11px; color: #1a1a1a; margin: 24px; }
  h1 { text-align: center; background: #142A41; color: #fff; padding: 8px; font-size: 16px; margin: 0 0 12px; }
  .logo { display: block; margin: 0 0 8px auto; height: 100px; width: 125px; }
  .headerblock { display: flex; flex-wrap: wrap; gap: 12px 32px; margin-bottom: 16px; padding: 8px; border: 1px solid #ccc; }
  .headerblock div { font-size: 12px; } .headerblock b { display: inline-block; min-width: 140px; }
  h2 { background: #E9DFCF; color: #002060; padding: 4px 8px; font-size: 12px; margin: 18px 0 6px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 4px; } th, td { border: 1px solid #999; padding: 3px 6px; text-align: left; font-size: 10px; }
  th { background: #F4EFE7; color: #002060; } .empty { text-align: center; color: #888; font-style: italic; } .totalline { font-size: 10px; margin: 4px 0 0; color: #333; }
  .keep { break-inside: avoid; } h2 { break-after: avoid; } tr { break-inside: avoid; }
  .imggroup { margin-bottom: 10px; } .imgtag { font-weight: bold; font-size: 11px; margin-bottom: 4px; } .imgrow { display: flex; flex-wrap: wrap; gap: 12px; }
  .imgtag { break-after: avoid; }
  .sitephoto { width: calc(50% - 6px); height: 330px; object-fit: contain; background: #f4f5f7; border: 1px solid #999; break-inside: avoid; } .imgcard { border: 1px solid #999; padding: 6px 10px; font-size: 10px; color: #888; }
  </style></head><body>
  ${LOGO}<h1>Daily Progress Report</h1>
  <div class="headerblock"><div><b>Owner/Client:</b> ${esc(h.companyName)}</div><div><b>PMC/Contractor:</b> ${esc(h.pmc)}</div><div><b>Site:</b> ${esc(h.siteName)}</div><div><b>Date:</b> ${esc(h.date)}</div></div>
  ${section("A. Day's Activities", activities)}
  ${section("B. Buildingwise Manpower", manpower)}
  ${section("C. Material Status", materials)}
  ${section("D. Machinery", machinery)}
  ${section("E. Special Site Visits", siteVisits)}
  ${section("F. Site Instruction", instructions)}
  ${section("G. Planned V/S Achieved", plannedVsAchieved)}
  ${section("H. Delay", delays)}
  ${section("I. Plan for Next Day", nextDayPlan)}
  ${section("J. Petty Cash", pettyCash)}
  ${section("K. Site Images", images)}
  </body></html>`;
}
module.exports = { buildHtml };

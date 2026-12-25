function num(v) { const n = Number(v); return Number.isFinite(n) ? n : 0; }
const nameKey = (v) => String(v ?? '').trim().toLowerCase();

/** The newest entry for each description across earlier reports (history is newest first). */
function latestRows(history, sectionId) {
  const latest = new Map();
  for (const report of history) {
    for (const row of (report.sections || {})[sectionId] || []) {
      const key = nameKey(row.description);
      if (key && !latest.has(key)) latest.set(key, row);
    }
  }
  return latest;
}

/** history: every earlier report of the project, newest first. */
function applyCarryForward(rawSections, history) {
  const sections = JSON.parse(JSON.stringify(rawSections));
  const prev = history[0] ? history[0].sections : {};
  const lastActivity = latestRows(history, 'activities');
  const lastMaterial = latestRows(history, 'materials');
  sections.activities = sections.activities.map((row) => {
    const prevRow = lastActivity.get(nameKey(row.description));
    const prevTillDate = prevRow ? num(prevRow.qtyTillDate) : 0;
    const qtyTillDate = prevTillDate + num(row.qtyToday);
    const percentComplete = num(row.estimatedQty) ? qtyTillDate / num(row.estimatedQty) : 0;
    return { ...row, qtyTillDate, percentComplete };
  });
  const tradeKeys = ['carpenter', 'carpenterHelper', 'barbender', 'barbenderHelper', 'mason', 'semiUnskilled'];
  sections.manpower = sections.manpower.map((row) => {
    const total = tradeKeys.reduce((sum, k) => sum + num(row[k]), 0);
    return { ...row, total };
  });
  sections.manpowerTotals = tradeKeys.reduce((acc, k) => { acc[k] = sections.manpower.reduce((sum, r) => sum + num(r[k]), 0); return acc; }, {});
  sections.manpowerTotals.grandTotal = sections.manpower.reduce((sum, r) => sum + num(r.total), 0);
  sections.materials = sections.materials.map((row) => {
    const prevRow = lastMaterial.get(nameKey(row.description));
    const prevReceived = prevRow ? num(prevRow.received) : 0;
    const prevConsumption = prevRow ? num(prevRow.consumption) : 0;
    const received = prevReceived + num(row.receivedToday);
    const consumption = prevConsumption + num(row.consumedToday);
    const balance = received - consumption;
    return { ...row, received, consumption, balance };
  });
  const prevPettyRows = prev.pettyCash || [];
  const prevBalance = prevPettyRows.length ? num(prevPettyRows[prevPettyRows.length - 1].balance) : 0;
  const pettyOut = [];
  let running = prevBalance;
  if (prevBalance !== 0) pettyOut.push({ description: 'Opening balance b/f', amountIn: prevBalance, expenditure: 0, balance: prevBalance });
  for (const row of sections.pettyCash) {
    running = running + num(row.amountIn) - num(row.expenditure);
    pettyOut.push({ ...row, balance: running });
  }
  sections.pettyCash = pettyOut;
  return sections;
}
// Reads "10", "1,000", "10 Cum" or "80%"; anything else (e.g. "2nd floor slab") is not a quantity
function quantity(v) {
  const m = /^\s*(\d[\d,]*(?:\.\d+)?)(?:\s*(%)|\s+[a-z./]+)?\s*$/i.exec(String(v ?? ''));
  return m ? { value: Number(m[1].replace(/,/g, '')), percent: !!m[2] } : null;
}
const round = (n) => Math.round(n * 100) / 100;

/** How far behind a Planned vs Achieved row is, or null if it isn't (or can't be told). */
function shortfall(row) {
  const planned = quantity(row.planned);
  const achieved = quantity(row.achieved);
  const unit = row.unit ? ` ${row.unit}` : '';
  if (achieved) {
    if (achieved.percent) {
      const target = planned && planned.percent ? planned.value : 100;
      if (achieved.value >= target) return null;
      if (planned && !planned.percent) return `short by ${round(planned.value * (1 - achieved.value / 100))}${unit}`;
      return `${round(target - achieved.value)}% pending`;
    }
    if (!planned || planned.percent || achieved.value >= planned.value) return null;
    return `short by ${round(planned.value - achieved.value)}${unit}`;
  }
  const status = String(row.achieved ?? '');
  if (/\bno delay\b|\bon time\b/i.test(status)) return null;
  return /\b(not|pending|delayed|delay|partial|partially|in ?progress|wip|incomplete|on hold|remaining)\b/i.test(status) ? status.trim() : null;
}

function delayedItems(rows) {
  return (rows || []).map((row) => {
    const name = String(row.description || row.planned || '').trim();
    const gap = name ? shortfall(row) : null;
    return gap ? { description: `${name} (${gap})`, reason: '' } : null;
  }).filter(Boolean);
}
module.exports = { applyCarryForward, delayedItems, latestRows };

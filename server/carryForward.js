function num(v) { const n = Number(v); return Number.isFinite(n) ? n : 0; }
// Manpower is stored as one row per contractor + labour category: { contractor, category, nos }
// Reports saved before this change had one column per trade; they are converted on the fly.
const OLD_COLUMNS = {
  carpenter: 'Carpenter', carpenterHelper: 'Carpenter Helper', barbender: 'Barbender',
  barbenderHelper: 'Barbender Helper', mason: 'Mason', semiUnskilled: 'Semi-skilled / Unskilled',
};

function toLabourRows(rows) {
  return (rows || []).flatMap((row) => {
    if ('category' in row) return [{ contractor: row.contractor || '', category: row.category || '', nos: num(row.nos) }];
    const found = Object.keys(OLD_COLUMNS).filter((k) => num(row[k]) !== 0)
      .map((k) => ({ contractor: row.contractor || '', category: OLD_COLUMNS[k], nos: num(row[k]) }));
    return found.length ? found : [{ contractor: row.contractor || '', category: '', nos: 0 }];
  });
}

// Groups by contractor (ignoring case) and adds up a category entered twice
function summarise(rows) {
  const contractors = new Map();
  const categories = new Map();
  let grandTotal = 0;
  for (const r of toLabourRows(rows)) {
    const key = r.contractor.trim().toLowerCase();
    if (!contractors.has(key)) contractors.set(key, { name: r.contractor, items: new Map(), total: 0 });
    const c = contractors.get(key);
    c.items.set(r.category, (c.items.get(r.category) || 0) + r.nos);
    c.total += r.nos; grandTotal += r.nos;
    if (r.category) categories.set(r.category, (categories.get(r.category) || 0) + r.nos);
  }
  return {
    contractors: [...contractors.values()].map((c) => ({ name: c.name, total: c.total, items: [...c.items].map(([category, nos]) => ({ category, nos })) })),
    categories: [...categories].map(([category, nos]) => ({ category, nos })),
    grandTotal,
  };
}
function applyCarryForward(rawSections, previous) {
  const sections = JSON.parse(JSON.stringify(rawSections));
  const prev = previous ? previous.sections : {};
  sections.activities = sections.activities.map((row) => {
    const prevRow = (prev.activities || []).find((p) => String(p.description).trim().toLowerCase() === String(row.description).trim().toLowerCase());
    const prevTillDate = prevRow ? num(prevRow.qtyTillDate) : 0;
    const qtyTillDate = prevTillDate + num(row.qtyToday);
    const percentComplete = num(row.estimatedQty) ? qtyTillDate / num(row.estimatedQty) : 0;
    return { ...row, qtyTillDate, percentComplete };
  });
  sections.manpower = toLabourRows(sections.manpower);
  sections.materials = sections.materials.map((row) => {
    const prevRow = (prev.materials || []).find((p) => String(p.description).trim().toLowerCase() === String(row.description).trim().toLowerCase());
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
module.exports = { applyCarryForward, delayedItems, toLabourRows, summarise };

function num(v) { const n = Number(v); return Number.isFinite(n) ? n : 0; }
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
  const tradeKeys = ['carpenter', 'carpenterHelper', 'barbender', 'barbenderHelper', 'mason', 'semiUnskilled'];
  sections.manpower = sections.manpower.map((row) => {
    const total = tradeKeys.reduce((sum, k) => sum + num(row[k]), 0);
    return { ...row, total };
  });
  sections.manpowerTotals = tradeKeys.reduce((acc, k) => { acc[k] = sections.manpower.reduce((sum, r) => sum + num(r[k]), 0); return acc; }, {});
  sections.manpowerTotals.grandTotal = sections.manpower.reduce((sum, r) => sum + num(r.total), 0);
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
module.exports = { applyCarryForward };

const fs = require('fs');
const path = require('path');
const { toLabourRows } = require('./carryForward');
const config = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'question_config.json'), 'utf8'));
function todayIso() {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}
function sectionById(id) { return config.sections.find((s) => s.id === id) || null; }
function newSession(id, userId, projectId, project) {
  const session = {
    id, userId, projectId, phase: 'section', activeSectionId: null, subphase: null, touched: {},
    answers: {
      header: { companyName: project.company || '', pmc: project.pmc || '', siteName: project.name, date: todayIso() },
      sections: Object.fromEntries(config.sections.map((s) => [s.id, []])),
    },
  };
  jumpToSection(session, config.sections[0].id);
  return session;
}
function newSessionFromReport(id, userId, projectId, finalData) {
  const session = {
    id, userId, projectId, phase: 'idle', activeSectionId: null, subphase: null, touched: {},
    answers: { header: { ...finalData.header }, sections: {} },
  };
  config.sections.forEach((sec) => {
    let rows = (finalData.sections[sec.id] || []).map((r) => ({ ...r }));
    if (sec.id === 'manpower') rows = toLabourRows(rows);
    if (sec.id === 'pettyCash') rows = rows.filter((r) => r.description !== 'Opening balance b/f');
    session.answers.sections[sec.id] = rows;
    if (rows.length > 0) session.touched[sec.id] = true;
  });
  return session;
}
function jumpToSection(session, sectionId) {
  const sec = sectionById(sectionId);
  if (!sec) return session;
  session.phase = 'section';
  session.activeSectionId = sectionId;
  const hasRows = (session.answers.sections[sectionId] || []).length > 0;
  session.subphase = hasRows ? 'confirmAnother' : 'confirmStart';
  return session;
}
module.exports = { config, newSession, newSessionFromReport, jumpToSection, sectionById, todayIso };

const { query } = require('./db');
async function createUser({ email, passwordHash, googleId, name }) {
  const { rows } = await query(`INSERT INTO users (email, password_hash, google_id, name) VALUES ($1, $2, $3, $4) RETURNING id, email, name, password_hash AS "passwordHash", google_id AS "googleId"`, [email.toLowerCase(), passwordHash || null, googleId || null, name]);
  return rows[0];
}
async function getUserByEmail(email) {
  const { rows } = await query(`SELECT id, email, name, password_hash AS "passwordHash", google_id AS "googleId" FROM users WHERE email = $1`, [email.toLowerCase()]);
  return rows[0] || null;
}
async function getUserById(id) {
  const { rows } = await query(`SELECT id, email, name FROM users WHERE id = $1`, [id]);
  return rows[0] || null;
}
async function linkGoogleId(userId, googleId) { await query(`UPDATE users SET google_id = $1 WHERE id = $2`, [googleId, userId]); }
async function createProject({ ownerUserId, name, company, pmc }) {
  const { rows } = await query(`INSERT INTO projects (owner_user_id, name, company, pmc) VALUES ($1, $2, $3, $4) RETURNING id, name, company, pmc, created_at AS "createdAt"`, [ownerUserId, name, company || '', pmc || '']);
  return rows[0];
}
async function getProject(id, ownerUserId) {
  const { rows } = await query(`SELECT id, name, company, pmc FROM projects WHERE id = $1 AND owner_user_id = $2`, [id, ownerUserId]);
  return rows[0] || null;
}
async function listProjects(ownerUserId) {
  const { rows } = await query(`SELECT p.id, p.name, p.company, p.pmc, p.created_at AS "createdAt", COUNT(r.id) AS "reportCount", COALESCE(MAX(r.date)::text, p.created_at::text) AS "lastActivityAt" FROM projects p LEFT JOIN reports r ON r.project_id = p.id WHERE p.owner_user_id = $1 GROUP BY p.id ORDER BY "lastActivityAt" DESC`, [ownerUserId]);
  return rows.map((r) => ({ ...r, reportCount: Number(r.reportCount) }));
}
async function saveReport(projectId, finalData, enteredByUserId) {
  const { date } = finalData.header;
  await query(`INSERT INTO reports (project_id, date, entered_by, data_json, updated_at) VALUES ($1, $2, $3, $4, now()) ON CONFLICT (project_id, date) DO UPDATE SET entered_by = excluded.entered_by, data_json = excluded.data_json, updated_at = now()`, [projectId, date, enteredByUserId, JSON.stringify(finalData)]);
}
async function loadReport(projectId, date) {
  const { rows } = await query(`SELECT data_json FROM reports WHERE project_id = $1 AND date = $2`, [projectId, date]);
  return rows[0] ? rows[0].data_json : null;
}
async function earlierReports(projectId, beforeDate) {
  const { rows } = await query(`SELECT data_json FROM reports WHERE project_id = $1 AND date < $2 ORDER BY date DESC`, [projectId, beforeDate]);
  return rows.map((r) => r.data_json);
}
async function savePhoto(projectId, photoPath, data) {
  await query(`INSERT INTO photos (path, project_id, data) VALUES ($1, $2, $3)`, [photoPath, projectId, data]);
}
async function loadPhoto(projectId, photoPath) {
  const { rows } = await query(`SELECT data FROM photos WHERE path = $1 AND project_id = $2`, [photoPath, projectId]);
  return rows[0] ? rows[0].data : null;
}
async function listReports(projectId) {
  const { rows } = await query(`SELECT r.date, u.name AS "enteredBy", r.updated_at AS "updatedAt" FROM reports r LEFT JOIN users u ON u.id = r.entered_by WHERE r.project_id = $1 ORDER BY r.date DESC`, [projectId]);
  return rows;
}
async function recentReports(ownerUserId, limit = 4) {
  const { rows } = await query(`SELECT p.id AS "projectId", p.name AS "siteName", r.date, u.name AS "enteredBy", r.updated_at AS "updatedAt" FROM reports r JOIN projects p ON p.id = r.project_id LEFT JOIN users u ON u.id = r.entered_by WHERE p.owner_user_id = $1 ORDER BY r.updated_at DESC LIMIT $2`, [ownerUserId, limit]);
  return rows;
}
module.exports = { createUser, getUserByEmail, getUserById, linkGoogleId, createProject, getProject, listProjects, saveReport, loadReport, earlierReports, savePhoto, loadPhoto, listReports, recentReports };

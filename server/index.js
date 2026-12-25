require('dotenv').config();

const path = require('path');
const fs = require('fs');
const express = require('express');
const cookieParser = require('cookie-parser');
const cors = require('cors');
const multer = require('multer');
const jwt = require('jsonwebtoken');
const { nanoid } = require('nanoid');

const {
  hashPassword, verifyPassword, issueToken, setAuthCookie, clearAuthCookie,
  requireAuth, verifyGoogleToken, isValidEmail, isValidPassword,
} = require('./auth');
const { createRateLimiter } = require('./rateLimit');
const store = require('./store');
const { config, newSession, newSessionFromReport, jumpToSection } = require('./questionEngine');
const { applyCarryForward, delayedItems, latestRows } = require('./carryForward');
const { generateExcel } = require('./excelGenerator');
const { generatePdf } = require('./pdfGenerator');

const app = express();
if (process.env.CORS_ORIGIN) {
  app.use(cors({ origin: process.env.CORS_ORIGIN, credentials: true }));
}
app.use(express.json());
app.use(cookieParser());
app.use(express.static(path.join(__dirname, '..', 'public')));

const OUTPUT_DIR = path.join(__dirname, 'data', 'generated');
const UPLOADS_DIR = path.join(__dirname, 'data', 'uploads');
fs.mkdirSync(OUTPUT_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => {
      const dir = path.join(UPLOADS_DIR, req.params.id);
      fs.mkdirSync(dir, { recursive: true });
      cb(null, dir);
    },
    filename: (req, file, cb) => {
      const safe = file.originalname.replace(/[^a-zA-Z0-9.\-_]/g, '_');
      cb(null, `${Date.now()}-${safe}`);
    },
  }),
  limits: { fileSize: 10 * 1024 * 1024 },
});

const authLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 10 });

app.post('/api/auth/signup', authLimiter, async (req, res) => {
  try {
    const { email, password, name } = req.body || {};
    if (!isValidEmail(email)) return res.status(400).json({ error: 'Enter a valid email address' });
    if (!isValidPassword(password)) return res.status(400).json({ error: 'Password must be at least 8 characters' });
    if (!name || !String(name).trim()) return res.status(400).json({ error: 'Name is required' });
    const existing = await store.getUserByEmail(email);
    if (existing) return res.status(409).json({ error: 'An account with that email already exists. Try logging in instead.' });
    const passwordHash = await hashPassword(password);
    const user = await store.createUser({ email, passwordHash, name: String(name).trim() });
    const token = issueToken(user);
    setAuthCookie(res, token);
    res.json({ user: { id: user.id, email: user.email, name: user.name } });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not create account' });
  }
});

app.post('/api/auth/login', authLimiter, async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (!isValidEmail(email) || !password) return res.status(400).json({ error: 'Email and password are required' });
    const user = await store.getUserByEmail(email);
    if (!user || !user.passwordHash) return res.status(401).json({ error: 'Incorrect email or password' });
    const ok = await verifyPassword(password, user.passwordHash);
    if (!ok) return res.status(401).json({ error: 'Incorrect email or password' });
    const token = issueToken(user);
    setAuthCookie(res, token);
    res.json({ user: { id: user.id, email: user.email, name: user.name } });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not log in' });
  }
});

app.post('/api/auth/google', authLimiter, async (req, res) => {
  try {
    const { idToken } = req.body || {};
    if (!idToken) return res.status(400).json({ error: 'Missing Google token' });
    const g = await verifyGoogleToken(idToken);
    let user = await store.getUserByEmail(g.email);
    if (!user) user = await store.createUser({ email: g.email, googleId: g.googleId, name: g.name });
    else if (!user.googleId) await store.linkGoogleId(user.id, g.googleId);
    const token = issueToken(user);
    setAuthCookie(res, token);
    res.json({ user: { id: user.id, email: user.email, name: user.name } });
  } catch (err) {
    console.error(err);
    res.status(401).json({ error: 'Google sign-in failed' });
  }
});

app.get('/api/auth/google-client-id', (req, res) => {
  res.json({ clientId: process.env.GOOGLE_CLIENT_ID || null });
});

app.post('/api/auth/logout', (req, res) => {
  clearAuthCookie(res);
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

// ---- Share links: open without login, expire after 7 days ----
// Separate secret, so a share link can never be used as a login token
const SHARE_SECRET = `${process.env.JWT_SECRET}:share`;
function reportUrls(base) {
  const share = (file) => `/share/${jwt.sign({ file }, SHARE_SECRET, { expiresIn: '7d' })}`;
  return {
    excelUrl: `/api/download/excel/${base}.xlsx`, pdfUrl: `/api/download/pdf/${base}.pdf`,
    excelShareUrl: share(`${base}.xlsx`), pdfShareUrl: share(`${base}.pdf`),
  };
}
// Put back any photos that a redeploy removed from disk
async function restorePhotos(projectId, finalData) {
  const rows = [...(finalData.sections.siteImages || []), ...(finalData.sections.siteVisits || [])];
  for (const { photoPath } of rows) {
    if (!photoPath) continue;
    const abs = path.join(UPLOADS_DIR, photoPath);
    if (fs.existsSync(abs)) continue;
    const data = await store.loadPhoto(projectId, photoPath);
    if (!data) continue;
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, data);
  }
}

// The server's disk is cleared on redeploy, so rebuild a missing report from the database
async function ensureReportFile(file) {
  const filePath = path.join(OUTPUT_DIR, file);
  if (fs.existsSync(filePath)) return filePath;
  const match = /^([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})__(\d{4}-\d{2}-\d{2})\.(xlsx|pdf)$/i.exec(file);
  const finalData = match ? await store.loadReport(match[1], match[2]) : null;
  if (!finalData) return null;
  await restorePhotos(match[1], finalData);
  if (match[3] === 'xlsx') await generateExcel(finalData, filePath);
  else await generatePdf(finalData, filePath, UPLOADS_DIR);
  return filePath;
}

async function sendReport(res, file) {
  try {
    const filePath = await ensureReportFile(file);
    if (!filePath) return res.status(404).send('This report is no longer available. Ask the sender to generate it again.');
    res.download(filePath, (err) => { if (err && !res.headersSent) res.status(500).send('Could not download the report.'); });
  } catch (err) {
    console.error(err);
    res.status(500).send('Could not prepare the report. Please try again.');
  }
}

app.get('/share/:token', (req, res) => {
  let file;
  try { file = path.basename(jwt.verify(req.params.token, SHARE_SECRET).file); }
  catch (err) { return res.status(403).send('This link has expired or is invalid.'); }
  sendReport(res, file);
});

app.use('/api', requireAuth);

app.get('/api/projects', async (req, res) => {
  res.json(await store.listProjects(req.user.id));
});

app.post('/api/projects', async (req, res) => {
  const { name, company, pmc } = req.body || {};
  if (!name || !String(name).trim()) return res.status(400).json({ error: 'Project name is required' });
  const project = await store.createProject({ ownerUserId: req.user.id, name: String(name).trim(), company, pmc });
  res.json(project);
});

app.get('/api/projects/:id/reports', async (req, res) => {
  const project = await store.getProject(req.params.id, req.user.id);
  if (!project) return res.status(404).json({ error: 'Project not found' });
  res.json(await store.listReports(project.id));
});

const sessions = new Map();

function getOwnedSession(req, res) {
  const session = sessions.get(req.params.id);
  if (!session) { res.status(404).json({ error: 'Session not found' }); return null; }
  if (session.userId !== req.user.id) { res.status(403).json({ error: 'Not your session' }); return null; }
  return session;
}

function requireOwnedSession(req, res, next) {
  const session = sessions.get(req.params.id);
  if (!session) return res.status(404).json({ error: 'Session not found' });
  if (session.userId !== req.user.id) return res.status(403).json({ error: 'Not your session' });
  next();
}

app.post('/api/session', async (req, res) => {
  const { projectId, loadReport } = req.body || {};
  const id = nanoid();

  if (loadReport) {
    const project = await store.getProject(loadReport.projectId, req.user.id);
    if (!project) return res.status(404).json({ error: 'Project not found' });
    const finalData = await store.loadReport(project.id, loadReport.date);
    if (!finalData) return res.status(404).json({ error: 'Report not found' });
    const session = newSessionFromReport(id, req.user.id, project.id, finalData);
    sessions.set(id, session);
    return res.json({ sessionId: id, sectionsStatus: await sectionsStatusOf(session) });
  }

  if (!projectId) return res.status(400).json({ error: 'projectId is required' });
  const project = await store.getProject(projectId, req.user.id);
  if (!project) return res.status(404).json({ error: 'Project not found' });

  const session = newSession(id, req.user.id, project.id, project);
  sessions.set(id, session);
  res.json({ sessionId: id, sectionsStatus: await sectionsStatusOf(session) });
});

app.post('/api/session/:id/upload', requireOwnedSession, upload.single('photo'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
  const relPath = `${req.params.id}/${req.file.filename}`;
  try {
    await store.savePhoto(sessions.get(req.params.id).projectId, relPath, await fs.promises.readFile(req.file.path));
    res.json({ path: relPath });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not save the photo. Please try again.' });
  }
});

app.post('/api/session/:id/jump', async (req, res) => {
  const session = getOwnedSession(req, res);
  if (!session) return;
  const { sectionId } = req.body;
  if (!config.sections.some((s) => s.id === sectionId)) return res.status(400).json({ error: 'Unknown section' });
  jumpToSection(session, sectionId);
  res.json({ sectionsStatus: await sectionsStatusOf(session) });
});

app.patch('/api/session/:id/header', async (req, res) => {
  const session = getOwnedSession(req, res);
  if (!session) return;
  Object.assign(session.answers.header, req.body.header || {});
  res.json({ ok: true, sectionsStatus: await sectionsStatusOf(session) });
});

app.patch('/api/session/:id/section/:sectionId', async (req, res) => {
  const session = getOwnedSession(req, res);
  if (!session) return;
  const sec = config.sections.find((s) => s.id === req.params.sectionId);
  if (!sec) return res.status(404).json({ error: 'Unknown section' });
  const rows = Array.isArray(req.body.rows) ? req.body.rows : [];
  const existingPhotos = new Set((session.answers.sections[sec.id] || []).map((r) => r.photoPath));
  const ownUpload = (p) => p.startsWith(`${req.params.id}/`) && /^[a-zA-Z0-9._-]+$/.test(p.slice(req.params.id.length + 1));
  const coerced = rows.map((row) => {
    const out = {};
    sec.fields.forEach((f) => {
      const raw = row[f.id];
      out[f.id] = f.type === 'number' ? (Number.isFinite(Number(raw)) ? Number(raw) : (f.default ?? 0)) : String(raw ?? '').trim();
      // Photos must come from this session's uploads, or already be part of this report
      if (f.type === 'image' && !ownUpload(out[f.id]) && !existingPhotos.has(out[f.id])) out[f.id] = '';
    });
    return out;
  });
  session.answers.sections[sec.id] = coerced;
  session.touched[sec.id] = true;
  res.json({ ok: true, sectionsStatus: await sectionsStatusOf(session) });
});

app.post('/api/session/:id/generate', async (req, res) => {
  const session = getOwnedSession(req, res);
  if (!session) return;
  try {
    const { date } = session.answers.header;
    const history = await store.earlierReports(session.projectId, date);
    const computedSections = applyCarryForward(session.answers.sections, history);
    const finalData = { header: session.answers.header, sections: computedSections };
    await store.saveReport(session.projectId, finalData, req.user.id);
    const base = `${session.projectId}__${date}`;
    const excelPath = path.join(OUTPUT_DIR, `${base}.xlsx`);
    const pdfPath = path.join(OUTPUT_DIR, `${base}.pdf`);
    await restorePhotos(session.projectId, finalData);
    await generateExcel(finalData, excelPath);
    await generatePdf(finalData, pdfPath, UPLOADS_DIR);
    res.json({ ok: true, ...reportUrls(base) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// Report files are named <projectId>__<date>.<ext>; only the project's owner may download them
async function downloadReport(req, res, ext) {
  try {
    const file = req.params.filename;
    const match = /^([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})__\d{4}-\d{2}-\d{2}\.(xlsx|pdf)$/i.exec(file);
    const project = match && match[2] === ext ? await store.getProject(match[1], req.user.id) : null;
    if (!project) return res.status(404).json({ error: 'Report not found' });
    await sendReport(res, file);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not download the report' });
  }
}
app.get('/api/download/excel/:filename', (req, res) => downloadReport(req, res, 'xlsx'));
app.get('/api/download/pdf/:filename', (req, res) => downloadReport(req, res, 'pdf'));

app.get('/api/reports/recent', async (req, res) => { res.json(await store.recentReports(req.user.id, 4)); });

app.post('/api/reports/regenerate', async (req, res) => {
  const { projectId, date } = req.body || {};
  const project = await store.getProject(projectId, req.user.id);
  if (!project) return res.status(404).json({ error: 'Project not found' });
  const finalData = await store.loadReport(project.id, date);
  if (!finalData) return res.status(404).json({ error: 'Report not found' });
  try {
    const base = `${project.id}__${date}`;
    const excelPath = path.join(OUTPUT_DIR, `${base}.xlsx`);
    const pdfPath = path.join(OUTPUT_DIR, `${base}.pdf`);
    await restorePhotos(project.id, finalData);
    await generateExcel(finalData, excelPath);
    await generatePdf(finalData, pdfPath, UPLOADS_DIR);
    res.json({ ok: true, ...reportUrls(base) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

function suggestedRowsFor(sectionId, history) {
  const previous = history[0];
  if (!previous) return [];
  const p = previous.sections || {};
  if (sectionId === 'manpower') return (p.manpower || []).map((r) => ({ contractor: r.contractor || '', carpenter: 0, carpenterHelper: 0, barbender: 0, barbenderHelper: 0, mason: 0, semiUnskilled: 0 }));
  if (sectionId === 'materials') return [...latestRows(history, 'materials').values()].map((r) => ({ description: r.description || '', unit: r.unit || '', receivedToday: 0, consumedToday: 0, remark: '' }));
  if (sectionId === 'machinery') return (p.machinery || []).map((r) => ({ name: r.name || '', numbers: r.numbers ?? '', workDone: '', remark: '' }));
  // Yesterday's plan becomes today's Description, Unit and "What was planned"
  if (sectionId === 'plannedVsAchieved') return (p.nextDayPlan || []).filter((r) => r.description).map((r) => ({ description: r.description, unit: r.unit || '', planned: r.plannedQty ? String(r.plannedQty) : '', achieved: '', remarks: '' }));
  if (sectionId === 'activities') return [...latestRows(history, 'activities').values()].filter((r) => Number(r.percentComplete) < 1).map((r) => ({ description: r.description || '', unit: r.unit || '', estimatedQty: r.estimatedQty ?? '', qtyToday: 0, remarks: '' }));
  return [];
}

async function sectionsStatusOf(session) {
  const { date } = session.answers.header;
  const history = await store.earlierReports(session.projectId, date);
  const tabs = [{
    id: 'header', label: 'Report info', status: 'done', data: session.answers.header,
    fields: [
      { id: 'companyName', label: 'Owner/Client', type: 'text' },
      { id: 'pmc', label: 'PMC/Contractor', type: 'text' },
      { id: 'siteName', label: 'Name of the project / site', type: 'text' },
    ],
  }];
  config.sections.forEach((sec) => {
    const rows = session.answers.sections[sec.id];
    let status;
    if (session.phase === 'section' && session.activeSectionId === sec.id) status = 'active';
    else if (session.touched[sec.id] || rows.length > 0) status = 'touched';
    else status = 'pending';
    tabs.push({
      id: sec.id, label: sec.label, status, rows,
      fields: sec.fields.map((f) => ({ id: f.id, label: f.text, type: f.type, options: f.options })),
      // Delays come from today's Planned vs Achieved; the other sections from the previous report
      suggestedRows: rows.length > 0 ? [] : sec.id === 'delays' ? delayedItems(session.answers.sections.plannedVsAchieved) : suggestedRowsFor(sec.id, history),
    });
  });
  return tabs;
}

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`DPR app running at http://localhost:${PORT}`);
});

// ---- Loading indicator for every server request ----
(function () {
  const nativeFetch = window.fetch.bind(window);
  const busy = new Set();
  const bar = document.createElement('div');
  bar.className = 'netBar hidden';
  bar.setAttribute('role', 'progressbar');
  bar.setAttribute('aria-label', 'Loading');
  document.body.appendChild(bar);
  let pending = 0, lastEl = null, lastAt = 0, timer;

  function remember(el) { if (el) { lastEl = el; lastAt = Date.now(); } }
  document.addEventListener('click', function (e) {
    // Ignore repeat clicks while that action is still running
    if (e.target.closest('.isLoading')) { e.preventDefault(); e.stopPropagation(); return; }
    remember(e.target.closest('button, .recentItem, .projectGridCard, .progressTab'));
  }, true);
  document.addEventListener('submit', function (e) { remember(e.submitter); }, true);
  document.addEventListener('change', function (e) {
    if (e.target.type === 'file') remember(e.target.parentElement);
  }, true);

  window.fetch = function () {
    clearTimeout(timer);
    pending++;
    bar.classList.remove('hidden');
    if (lastEl && Date.now() - lastAt < 1000) {
      lastEl.classList.add('isLoading');
      lastEl.setAttribute('aria-busy', 'true');
      busy.add(lastEl);
      lastEl = null;
    }
    return nativeFetch.apply(null, arguments).finally(function () {
      pending--;
      // Short wait so back-to-back requests don't make the spinner flicker
      if (!pending) timer = setTimeout(function () {
        bar.classList.add('hidden');
        busy.forEach(function (el) { el.classList.remove('isLoading'); el.removeAttribute('aria-busy'); });
        busy.clear();
      }, 150);
    });
  };
})();

// ============================================================
// Auth
// ============================================================
const authGate = document.getElementById('authGate');
const tabLogin = document.getElementById('tabLogin');
const tabSignup = document.getElementById('tabSignup');
const loginForm = document.getElementById('loginForm');
const signupForm = document.getElementById('signupForm');
const authError = document.getElementById('authError');
const googleBtnContainer = document.getElementById('googleBtnContainer');

const appEl = document.getElementById('app');
const userTag = document.getElementById('userTag');
const logoutBtn = document.getElementById('logoutBtn');

let currentUser = null;

function showAuthError(msg) { authError.textContent = msg; authError.classList.remove('hidden'); }
function clearAuthError() { authError.classList.add('hidden'); }

tabLogin.addEventListener('click', function () {
  tabLogin.classList.add('activeAuthTab');
  tabSignup.classList.remove('activeAuthTab');
  loginForm.classList.remove('hidden');
  signupForm.classList.add('hidden');
  clearAuthError();
});
tabSignup.addEventListener('click', function () {
  tabSignup.classList.add('activeAuthTab');
  tabLogin.classList.remove('activeAuthTab');
  signupForm.classList.remove('hidden');
  loginForm.classList.add('hidden');
  clearAuthError();
});

loginForm.addEventListener('submit', async function (e) {
  e.preventDefault();
  clearAuthError();
  const email = document.getElementById('loginEmail').value.trim();
  const password = document.getElementById('loginPassword').value;
  const res = await fetch('/api/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include',
    body: JSON.stringify({ email: email, password: password }),
  });
  const data = await res.json();
  if (!res.ok) { showAuthError(data.error || 'Could not log in'); return; }
  onAuthed(data.user);
});

signupForm.addEventListener('submit', async function (e) {
  e.preventDefault();
  clearAuthError();
  const name = document.getElementById('signupName').value.trim();
  const email = document.getElementById('signupEmail').value.trim();
  const password = document.getElementById('signupPassword').value;
  const res = await fetch('/api/auth/signup', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include',
    body: JSON.stringify({ name: name, email: email, password: password }),
  });
  const data = await res.json();
  if (!res.ok) { showAuthError(data.error || 'Could not create account'); return; }
  onAuthed(data.user);
});

logoutBtn.addEventListener('click', async function () {
  await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
  currentUser = null;
  appEl.classList.add('hidden');
  authGate.classList.remove('hidden');
});

function onAuthed(user) {
  currentUser = user;
  authGate.classList.add('hidden');
  appEl.classList.remove('hidden');
  userTag.textContent = user.name + ' \u00b7 ' + user.email;
  goToNew();
  loadRecents();
}

function initGoogleButton() {
  if (!window.google || !window.google.accounts) { setTimeout(initGoogleButton, 300); return; }
  fetch('/api/auth/google-client-id').then(function (r) { return r.json(); }).then(function (data) {
    const clientId = data.clientId;
    if (!clientId) { googleBtnContainer.innerHTML = '<p style="font-size:12px;color:#999;">Google sign-in not configured</p>'; return; }
    window.google.accounts.id.initialize({
      client_id: clientId,
      callback: async function (response) {
        clearAuthError();
        const res = await fetch('/api/auth/google', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include',
          body: JSON.stringify({ idToken: response.credential }),
        });
        const data2 = await res.json();
        if (!res.ok) { showAuthError(data2.error || 'Google sign-in failed'); return; }
        onAuthed(data2.user);
      },
    });
    window.google.accounts.id.renderButton(googleBtnContainer, { theme: 'outline', size: 'large', width: Math.min(280, googleBtnContainer.offsetWidth || 280) });
  }).catch(function () { googleBtnContainer.innerHTML = ''; });
}
initGoogleButton();

(async function checkExistingSession() {
  try {
    const res = await fetch('/api/auth/me', { credentials: 'include' });
    if (res.ok) {
      const data = await res.json();
      onAuthed(data.user);
    }
  } catch (err) { /* not logged in */ }
})();

// ============================================================
// Element references (main app)
// ============================================================
const newLinkBtn = document.getElementById('newLinkBtn');
const projectsLinkBtn = document.getElementById('projectsLinkBtn');
const generateBtn = document.getElementById('generateBtn');
const recentsList = document.getElementById('recentsList');

const newView = document.getElementById('newView');
const newSearchInput = document.getElementById('newSearchInput');
const newProjectsGrid = document.getElementById('newProjectsGrid');
const showNewProjectFromNewBtn = document.getElementById('showNewProjectFromNewBtn');

const projectsView = document.getElementById('projectsView');
const projectsGridState = document.getElementById('projectsGridState');
const projectDetailState = document.getElementById('projectDetailState');
const projectsGrid = document.getElementById('projectsGrid');
const projectSearchInput = document.getElementById('projectSearchInput');
const projectSortSelect = document.getElementById('projectSortSelect');
const showNewProjectFormBtn = document.getElementById('showNewProjectFormBtn');
const backToProjectsBtn = document.getElementById('backToProjectsBtn');
const projectDetailName = document.getElementById('projectDetailName');
const projectDetailMeta = document.getElementById('projectDetailMeta');
const detailNewReportBtn = document.getElementById('detailNewReportBtn');
const projectDetailReports = document.getElementById('projectDetailReports');

const newProjectModal = document.getElementById('newProjectModal');
const closeNewProjectModal = document.getElementById('closeNewProjectModal');
const projName = document.getElementById('projName');
const projCompany = document.getElementById('projCompany');
const projPmc = document.getElementById('projPmc');
const saveProjectBtn = document.getElementById('saveProjectBtn');
const cancelProjectBtn = document.getElementById('cancelProjectBtn');

const activeSessionLabel = document.getElementById('activeSessionLabel');
const progressPill = document.getElementById('progressPill');
const progressPillText = document.getElementById('progressPillText');
const progressDropdown = document.getElementById('progressDropdown');
const progressTabs = document.getElementById('progressTabs');
const mainTopbar = document.querySelector('.mainTopbar');

const chatView = document.getElementById('chatView');
const chatEl = document.getElementById('chat');
const form = document.getElementById('answerForm');
const input = document.getElementById('answerInput');

const reviewView = document.getElementById('reviewView');
const reviewTitle = document.getElementById('reviewTitle');
const reviewBody = document.getElementById('reviewBody');
const addMoreBtn = document.getElementById('addMoreBtn');
const editBtn = document.getElementById('editBtn');
const backToChatBtn = document.getElementById('backToChat');
const editActions = document.getElementById('editActions');
const addRowBtn = document.getElementById('addRowBtn');
const saveEditBtn = document.getElementById('saveEditBtn');
const cancelEditBtn = document.getElementById('cancelEditBtn');

const resultEl = document.getElementById('result');

// ---- Mobile layout: slide-in menu ----
const mobileQuery = window.matchMedia('(max-width: 768px), (max-height: 500px) and (pointer: coarse)');
const menuBtn = document.getElementById('menuBtn');
const sidebar = document.getElementById('sidebar');

function setMenu(open) {
  appEl.classList.toggle('menuOpen', open);
  menuBtn.setAttribute('aria-expanded', String(open));
}
menuBtn.addEventListener('click', function () { setMenu(true); });
document.getElementById('navBackdrop').addEventListener('click', function () { setMenu(false); });
document.addEventListener('keydown', function (e) { if (e.key === 'Escape') setMenu(false); });
sidebar.addEventListener('click', function (e) {
  if (e.target.closest('button, [data-project-id]')) setMenu(false);
});

let sessionId = null;
let currentProjectId = null;
let currentTab = null;
let guidedMode = false;

function escapeHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}

// ============================================================
// Main view switching
// ============================================================
function showMainView(view) {
  newView.classList.toggle('hidden', view !== 'new');
  projectsView.classList.toggle('hidden', view !== 'projects');
  chatView.classList.toggle('hidden', view !== 'chat');
  reviewView.classList.toggle('hidden', view !== 'review');
  resultEl.classList.toggle('hidden', view !== 'result');
  const chatActive = view === 'chat' || view === 'review';
  mainTopbar.classList.toggle('hidden', !chatActive);
  progressDropdown.classList.add('hidden'); // opens only when the user clicks the progress button
}

function setActiveNav(which) {
  newLinkBtn.classList.toggle('activeNavLink', which === 'new');
  projectsLinkBtn.classList.toggle('activeNavLink', which === 'projects');
}

function goToNew() {
  showMainView('new');
  setActiveNav('new');
  loadNewProjectsGrid();
}

function goToProjects() {
  showMainView('projects');
  setActiveNav('projects');
  projectsGridState.classList.remove('hidden');
  projectDetailState.classList.add('hidden');
  loadProjectsGrid();
}

newLinkBtn.addEventListener('click', goToNew);
projectsLinkBtn.addEventListener('click', goToProjects);

// ============================================================
// Recents (sidebar)
// ============================================================
async function loadRecents() {
  const res = await fetch('/api/reports/recent', { credentials: 'include' });
  if (!res.ok) return;
  const recents = await res.json();
  recentsList.innerHTML = recents.length
    ? recents.map(function (r) {
        return '<div class="recentItem" data-project-id="' + r.projectId + '" data-date="' + r.date + '" title="' + escapeHtml(r.siteName) + ' \u2014 ' + r.date + '">' +
          '<span class="recentIcon">\u25CB</span>' +
          '<span class="recentLabel">' + escapeHtml(r.siteName) + ' \u2014 ' + r.date + '</span></div>';
      }).join('')
    : '<div class="recentItem emptyState">No reports yet</div>';
  [].slice.call(recentsList.querySelectorAll('[data-project-id]')).forEach(function (el) {
    el.addEventListener('click', function () { openReportForEditing(el.dataset.projectId, el.dataset.date); });
  });
}

// ============================================================
// New tab: list all projects, click one to immediately start a report
// ============================================================
let allProjectsForNew = [];

async function loadNewProjectsGrid() {
  const res = await fetch('/api/projects', { credentials: 'include' });
  allProjectsForNew = res.ok ? await res.json() : [];
  renderNewProjectsGrid();
}

function renderNewProjectsGrid() {
  const q = newSearchInput.value.trim().toLowerCase();
  const list = allProjectsForNew.filter(function (p) { return p.name.toLowerCase().indexOf(q) !== -1; });
  newProjectsGrid.innerHTML = list.length
    ? list.map(function (p) {
        return '<div class="projectGridCard" data-project-id="' + p.id + '">' +
          '<div class="itemTitle">' + escapeHtml(p.name) + '</div>' +
          '<div class="itemMeta">' + p.reportCount + ' report' + (p.reportCount === 1 ? '' : 's') + ' \u00b7 ' + relativeTime(p.lastActivityAt) + '</div></div>';
      }).join('')
    : '<div class="emptyState">No projects yet. Click "New project" to create one and start your first report.</div>';
  [].slice.call(newProjectsGrid.querySelectorAll('[data-project-id]')).forEach(function (el) {
    el.addEventListener('click', function () { startSession(el.dataset.projectId); });
  });
}
newSearchInput.addEventListener('input', renderNewProjectsGrid);

showNewProjectFromNewBtn.addEventListener('click', function () { openNewProjectModal(); });

// ============================================================
// Projects: grid + search/sort + detail drill-in
// ============================================================
let allProjectsCache = [];

async function loadProjectsGrid() {
  const res = await fetch('/api/projects', { credentials: 'include' });
  allProjectsCache = res.ok ? await res.json() : [];
  renderProjectsGrid();
}

function renderProjectsGrid() {
  const q = projectSearchInput.value.trim().toLowerCase();
  let list = allProjectsCache.filter(function (p) { return p.name.toLowerCase().indexOf(q) !== -1; });
  if (projectSortSelect.value === 'name') {
    list = list.slice().sort(function (a, b) { return a.name.localeCompare(b.name); });
  } else {
    list = list.slice().sort(function (a, b) { return a.lastActivityAt < b.lastActivityAt ? 1 : -1; });
  }

  projectsGrid.innerHTML = list.length
    ? list.map(function (p) {
        return '<div class="projectGridCard" data-project-id="' + p.id + '">' +
          '<div class="itemTitle">' + escapeHtml(p.name) + '</div>' +
          '<div class="itemMeta">' + p.reportCount + ' report' + (p.reportCount === 1 ? '' : 's') + ' \u00b7 ' + relativeTime(p.lastActivityAt) + '</div></div>';
      }).join('')
    : '<div class="emptyState">No projects saved yet. Click "New project" to create one.</div>';

  [].slice.call(projectsGrid.querySelectorAll('[data-project-id]')).forEach(function (el) {
    el.addEventListener('click', function () { openProjectDetail(el.dataset.projectId); });
  });
}
projectSearchInput.addEventListener('input', renderProjectsGrid);
projectSortSelect.addEventListener('change', renderProjectsGrid);

function relativeTime(isoOrDateString) {
  if (!isoOrDateString) return '';
  const then = isoOrDateString.length === 10 ? new Date(isoOrDateString + 'T00:00:00') : new Date(isoOrDateString);
  const diffDays = Math.floor((Date.now() - then.getTime()) / 86400000);
  if (diffDays <= 0) return 'today';
  if (diffDays === 1) return '1 day ago';
  if (diffDays < 30) return diffDays + ' days ago';
  const months = Math.floor(diffDays / 30);
  if (months < 12) return months + ' month' + (months === 1 ? '' : 's') + ' ago';
  const years = Math.floor(months / 12);
  return years + ' year' + (years === 1 ? '' : 's') + ' ago';
}

async function openProjectDetail(projectId) {
  const project = allProjectsCache.find(function (p) { return p.id === projectId; });
  if (!project) return;
  projectsGridState.classList.add('hidden');
  projectDetailState.classList.remove('hidden');
  projectDetailName.textContent = project.name;
  projectDetailMeta.textContent = (project.company || '\u2014') + ' \u00b7 ' + (project.pmc || '\u2014');
  detailNewReportBtn.onclick = function () { startSession(projectId); };

  const res = await fetch('/api/projects/' + projectId + '/reports', { credentials: 'include' });
  const reports = res.ok ? await res.json() : [];
  projectDetailReports.innerHTML = reports.length
    ? reports.map(function (r) {
        return '<div class="recentItem" data-date="' + r.date + '">' +
          '<span class="recentIcon">\u25CB</span><span class="recentLabel">' + r.date + '</span>' +
          '<span class="itemMeta" style="margin-left:auto;">by ' + escapeHtml(r.enteredBy || 'Unknown') + '</span></div>';
      }).join('')
    : '<div class="recentItem emptyState">No reports created under this project yet.</div>';
  [].slice.call(projectDetailReports.querySelectorAll('[data-date]')).forEach(function (el) {
    el.addEventListener('click', function () { openReportForEditing(projectId, el.dataset.date); });
  });
}
backToProjectsBtn.addEventListener('click', goToProjects);

// ---- New project modal (shared by both New tab and Projects tab) ----
function openNewProjectModal() {
  projName.value = ''; projCompany.value = ''; projPmc.value = '';
  newProjectModal.classList.remove('hidden');
  projName.focus();
}
showNewProjectFormBtn.addEventListener('click', function () { openNewProjectModal(); });
function closeNewProjectModalFn() { newProjectModal.classList.add('hidden'); }
closeNewProjectModal.addEventListener('click', closeNewProjectModalFn);
cancelProjectBtn.addEventListener('click', closeNewProjectModalFn);
newProjectModal.addEventListener('click', function (e) { if (e.target === newProjectModal) closeNewProjectModalFn(); });

saveProjectBtn.addEventListener('click', async function () {
  const name = projName.value.trim();
  if (!name) { projName.focus(); return; }
  const res = await fetch('/api/projects', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include',
    body: JSON.stringify({ name: name, company: projCompany.value.trim(), pmc: projPmc.value.trim() }),
  });
  const project = await res.json();
  if (!res.ok) return;
  closeNewProjectModalFn();
  startSession(project.id);
});

// ============================================================
// Progress pill (top right, closed until clicked)
// ============================================================
progressPill.addEventListener('click', function () {
  progressDropdown.classList.toggle('hidden');
});

function renderProgress(sectionsStatus) {
  const total = sectionsStatus.length - 1;
  const done = sectionsStatus.filter(function (t) { return t.id !== 'header' && (t.status === 'touched' || t.status === 'done'); }).length;
  progressPillText.textContent = done + ' / ' + total;

  progressTabs.innerHTML = '';
  sectionsStatus.forEach(function (tab) {
    const el = document.createElement('div');
    el.className = 'progressTab ' + tab.status;
    const dot = document.createElement('span');
    dot.className = 'dot';
    dot.textContent = (tab.status === 'done' || tab.status === 'touched') ? '\u2713' : '';
    const label = document.createElement('span');
    label.textContent = tab.label;
    el.appendChild(dot);
    el.appendChild(label);
    if (tab.rows && tab.rows.length) {
      const count = document.createElement('span');
      count.className = 'count';
      count.textContent = tab.id === 'manpower' ? groupByContractor(tab.rows).length : tab.rows.length;
      el.appendChild(count);
    }
    el.addEventListener('click', function () { progressDropdown.classList.add('hidden'); onTabClick(tab); });
    progressTabs.appendChild(el);
  });

  generateBtn.disabled = false;
}

function onTabClick(tab) {
  if (tab.id === 'header') { showReview(tab); return; }
  if (tab.rows && tab.rows.length > 0) {
    showReview(tab);
  } else {
    jumpToSection(tab.id);
  }
}

// ============================================================
// Chat (system messages / idle notice only now)
// ============================================================
function addMsg(text, who) {
  const div = document.createElement('div');
  div.className = 'msg ' + (who || 'bot');
  div.textContent = text;
  chatEl.appendChild(div);
  chatEl.scrollTop = chatEl.scrollHeight;
}

function showCaughtUp() {
  addMsg("You're all caught up here. Generate your report when ready.", 'system');
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'primaryBtn caughtUpBtn';
  btn.textContent = 'Generate report';
  btn.addEventListener('click', function () { generateReport(); });
  chatEl.appendChild(btn);
}

async function jumpToSection(sectionId) {
  const res = await fetch('/api/session/' + sessionId + '/jump', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include',
    body: JSON.stringify({ sectionId: sectionId }),
  });
  const data = await res.json();
  if (!res.ok) { addMsg('Couldn\'t switch sections: ' + data.error, 'system'); return; }
  renderProgress(data.sectionsStatus);
  const tab = data.sectionsStatus.find(function (t) { return t.id === sectionId; });
  enterGuidedSection(tab);
}

// ============================================================
// Review / edit / guided table entry
// ============================================================
function showReview(tab) {
  currentTab = tab;
  guidedMode = false;
  showMainView('review');
  editActions.classList.add('hidden');
  editBtn.classList.remove('hidden');
  backToChatBtn.classList.remove('hidden');
  addMoreBtn.classList.toggle('hidden', tab.id === 'header');
  reviewTitle.textContent = tab.label;
  renderReviewReadOnly(tab);
}

function enterGuidedSection(tab) {
  currentTab = tab;
  guidedMode = true;
  showMainView('review');
  reviewTitle.textContent = tab.label;
  editBtn.classList.add('hidden');
  backToChatBtn.classList.add('hidden');
  addMoreBtn.classList.add('hidden');
  editActions.classList.remove('hidden');
  addRowBtn.classList.remove('hidden');
  saveEditBtn.textContent = 'Save & continue';
  cancelEditBtn.textContent = 'Skip section';
  renderReviewEditable(tab);
}

async function advanceGuidedFlow(sectionsStatus) {
  renderProgress(sectionsStatus);
  const next = sectionsStatus.find(function (t) { return t.id !== 'header' && t.status !== 'touched' && (!t.rows || t.rows.length === 0); });
  if (!next) {
    guidedMode = false;
    showMainView('chat');
    chatEl.innerHTML = '';
    showCaughtUp();
    return;
  }
  await jumpToSection(next.id);
}

// ---- Manpower: one card per contractor, many labour categories in each ----
function groupByContractor(rows) {
  const groups = new Map();
  (rows || []).forEach(function (r) {
    const key = String(r.contractor || '').trim().toLowerCase();
    if (!groups.has(key)) groups.set(key, { name: r.contractor || '', rows: [] });
    groups.get(key).rows.push(r);
  });
  return Array.from(groups.values());
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  if (tag === 'button') node.type = 'button';
  return node;
}

function sumNos(values) {
  return values.reduce(function (sum, v) { return sum + (Number(v) || 0); }, 0);
}

function renderManpowerReadOnly(tab) {
  groupByContractor(tab.rows).forEach(function (g) {
    const card = el('div', 'mpCard');
    card.appendChild(el('h3', '', g.name));
    g.rows.forEach(function (r) {
      const line = el('div', 'mpRead');
      line.appendChild(el('span', '', r.category || '\u2014'));
      line.appendChild(el('span', '', r.nos));
      card.appendChild(line);
    });
    card.appendChild(el('div', 'mpTotal', 'Total: ' + sumNos(g.rows.map(function (r) { return r.nos; }))));
    reviewBody.appendChild(card);
  });
}

function renderManpowerEditor(tab) {
  const options = (tab.fields.find(function (f) { return f.id === 'category'; }) || {}).options || [];
  const list = el('div', 'mpList');
  const error = el('p', 'mpError');
  error.setAttribute('role', 'alert');

  function addContractor(group) {
    const card = el('div', 'mpCard');
    const head = el('div', 'mpHead');
    const name = el('input', 'mpName');
    name.placeholder = 'Contractor / Firm Name';
    name.setAttribute('aria-label', name.placeholder);
    name.value = group.name || '';
    const removeCard = el('button', 'mpRemove', 'Remove contractor');
    removeCard.addEventListener('click', function () { card.remove(); });
    head.appendChild(name); head.appendChild(removeCard);
    const lines = el('div');
    const total = el('div', 'mpTotal');

    // Totals the card and stops the same category being picked twice for a contractor
    function refresh() {
      const selects = Array.from(lines.querySelectorAll('select'));
      selects.forEach(function (sel) {
        Array.from(sel.options).forEach(function (o) {
          o.disabled = !!o.value && selects.some(function (other) { return other !== sel && other.value === o.value; });
        });
      });
      total.textContent = 'Total: ' + sumNos(Array.from(lines.querySelectorAll('input')).map(function (i) { return i.value; }));
    }

    function addLine(row) {
      const line = el('div', 'mpLine');
      const sel = el('select');
      sel.setAttribute('aria-label', 'Labour Category');
      sel.add(new Option('Labour Category', ''));
      options.forEach(function (o) { sel.add(new Option(o, o)); });
      sel.value = row.category || '';
      const nos = el('input');
      nos.type = 'number'; nos.min = '0'; nos.placeholder = 'Nos';
      nos.setAttribute('aria-label', 'Number of workers');
      nos.value = row.nos != null ? row.nos : '';
      const remove = el('button', 'rowDelete', '\u2715');
      remove.setAttribute('aria-label', 'Remove labour category');
      remove.addEventListener('click', function () { line.remove(); refresh(); });
      sel.addEventListener('change', refresh);
      nos.addEventListener('input', refresh);
      line.appendChild(sel); line.appendChild(nos); line.appendChild(remove);
      lines.appendChild(line);
      refresh();
    }

    const add = el('button', 'mpAdd', '+ Add labour category');
    add.addEventListener('click', function () { addLine({}); });
    card.appendChild(head); card.appendChild(lines); card.appendChild(add); card.appendChild(total);
    list.appendChild(card);
    (group.rows.length ? group.rows : [{}]).forEach(addLine);
  }

  const saved = tab.rows && tab.rows.length ? tab.rows : tab.suggestedRows || [];
  const groups = groupByContractor(saved);
  (groups.length ? groups : [{ name: '', rows: [] }]).forEach(addContractor);
  reviewBody.appendChild(list);
  reviewBody.appendChild(error);
  addRowBtn.textContent = '+ Add contractor';
  addRowBtn.onclick = function () { addContractor({ name: '', rows: [] }); };
}

// Returns null (and says why) if something entered would be lost or unnamed
function collectManpower() {
  const rows = [];
  let problem = '';
  reviewBody.querySelectorAll('.mpCard').forEach(function (card) {
    const contractor = card.querySelector('.mpName').value.trim();
    card.querySelectorAll('.mpLine').forEach(function (line) {
      const category = line.querySelector('select').value;
      const nos = line.querySelector('input').value;
      if (!category && !Number(nos)) return;
      if (!contractor) problem = 'Enter the contractor name before saving.';
      else if (!category) problem = 'Choose a Labour Category for every number entered (' + contractor + ').';
      rows.push({ contractor: contractor, category: category, nos: nos });
    });
    if (contractor && !rows.some(function (r) { return r.contractor === contractor; })) {
      problem = 'Add at least one Labour Category for ' + contractor + ', or remove that contractor.';
    }
  });
  reviewBody.querySelector('.mpError').textContent = problem;
  return problem ? null : rows;
}

function renderReviewReadOnly(tab) {
  reviewBody.innerHTML = '';
  if (tab.id === 'header') {
    const dl = document.createElement('dl');
    (tab.fields || []).forEach(function (f) {
      const dt = document.createElement('dt'); dt.textContent = f.label;
      const dd = document.createElement('dd'); dd.textContent = tab.data[f.id] || '\u2014';
      dl.appendChild(dt); dl.appendChild(dd);
    });
    const dt = document.createElement('dt'); dt.textContent = 'Date (auto-set)';
    const dd = document.createElement('dd'); dd.textContent = tab.data.date || '\u2014';
    dl.appendChild(dt); dl.appendChild(dd);
    reviewBody.appendChild(dl);
    return;
  }

  const rows = tab.rows || [];
  if (!rows.length) {
    reviewBody.innerHTML = '<p class="empty">No entries in this section yet.</p>';
    return;
  }
  if (tab.id === 'manpower') { renderManpowerReadOnly(tab); return; }
  const keys = (tab.fields || []).map(function (f) { return f.id; });
  const labels = (tab.fields || []).map(function (f) { return f.label; });
  const table = document.createElement('table');
  table.innerHTML = '<thead><tr>' + labels.map(function (l) { return '<th>' + escapeHtml(l) + '</th>'; }).join('') + '</tr></thead>' +
    '<tbody>' + rows.map(function (r) {
      return '<tr>' + keys.map(function (k) { return '<td>' + escapeHtml(r[k] != null ? r[k] : '') + '</td>'; }).join('') + '</tr>';
    }).join('') + '</tbody>';
  table.querySelectorAll('tbody tr').forEach(function (tr) {
    [].forEach.call(tr.children, function (td, i) { td.dataset.label = labels[i]; });
  });
  reviewBody.appendChild(table);
}

function renderReviewEditable(tab) {
  reviewBody.innerHTML = '';
  addRowBtn.textContent = "Add row";
  const hasSuggestions = (!tab.rows || !tab.rows.length) && tab.suggestedRows && tab.suggestedRows.length > 0;
  if (hasSuggestions) {
    const note = document.createElement('p');
    note.className = 'suggestedNote';
    note.textContent = tab.id === 'delays'
      ? "Pre-filled from Planned V/S Achieved \u2014 add the reason, or remove rows (\u2715) that don't apply."
      : "Pre-filled from your last report \u2014 check the values, or remove rows (\u2715) that don't apply today.";
    reviewBody.appendChild(note);
  }
  if (tab.id === 'header') {
    const dl = document.createElement('dl');
    (tab.fields || []).forEach(function (f) {
      const dt = document.createElement('dt'); dt.textContent = f.label;
      const dd = document.createElement('dd');
      const inp = document.createElement('input');
      inp.type = 'text';
      inp.value = tab.data[f.id] || '';
      inp.dataset.field = f.id;
      dd.appendChild(inp);
      dl.appendChild(dt); dl.appendChild(dd);
    });
    reviewBody.appendChild(dl);
    return;
  }

  if (tab.id === 'manpower') { renderManpowerEditor(tab); return; }

  const labels = (tab.fields || []).map(function (f) { return f.label; });
  const table = document.createElement('table');
  table.id = 'editTable';
  table.innerHTML = '<thead><tr>' + labels.map(function (l) { return '<th>' + escapeHtml(l) + '</th>'; }).join('') + '<th></th></tr></thead><tbody></tbody>';
  const tbody = table.querySelector('tbody');

  const addEditRow = function (rowData) {
    rowData = rowData || {};
    const tr = document.createElement('tr');
    (tab.fields || []).forEach(function (f) {
      const td = document.createElement('td');
      td.dataset.label = f.label;
      if (f.type === 'image') {
        const wrap = document.createElement('div');
        wrap.className = 'imgCellWrap';
        const hidden = document.createElement('input');
        hidden.type = 'hidden';
        hidden.dataset.field = f.id;
        hidden.value = rowData[f.id] != null ? rowData[f.id] : '';
        const fileInput = document.createElement('input');
        fileInput.type = 'file';
        fileInput.accept = 'image/*';
        const status = document.createElement('span');
        status.className = 'imgCellStatus';
        status.textContent = hidden.value ? '\u2713 uploaded' : 'no photo';
        fileInput.addEventListener('change', async function () {
          const file = fileInput.files[0];
          if (!file) return;
          status.textContent = 'Uploading\u2026';
          const fd = new FormData();
          fd.append('photo', file);
          const res = await fetch('/api/session/' + sessionId + '/upload', { method: 'POST', credentials: 'include', body: fd });
          const data = await res.json();
          if (res.ok) { hidden.value = data.path; status.textContent = '\u2713 uploaded'; }
          else { status.textContent = 'Upload failed'; }
        });
        wrap.appendChild(fileInput); wrap.appendChild(status); wrap.appendChild(hidden);
        td.appendChild(wrap);
      } else if (f.type === 'select') {
        const sel = document.createElement('select');
        sel.dataset.field = f.id;
        sel.add(new Option('Select', ''));
        (f.options || []).forEach(function (o) { sel.add(new Option(o, o)); });
        const saved = matchOption(rowData[f.id] != null ? String(rowData[f.id]) : '', f.options || []);
        // Keep a unit typed in an older report, so saving doesn't erase it
        if (saved && (f.options || []).indexOf(saved) === -1) sel.add(new Option(saved, saved));
        sel.value = saved;
        td.appendChild(sel);
      } else {
        const inp = document.createElement('input');
        inp.type = f.type === 'number' ? 'number' : 'text';
        inp.value = rowData[f.id] != null ? rowData[f.id] : '';
        inp.dataset.field = f.id;
        td.appendChild(inp);
      }
      tr.appendChild(td);
    });
    const tdDel = document.createElement('td');
    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'rowDelete';
    delBtn.textContent = '\u2715';
    delBtn.addEventListener('click', function () { tr.remove(); });
    tdDel.appendChild(delBtn);
    tr.appendChild(tdDel);
    tbody.appendChild(tr);
  };

  (tab.rows || []).forEach(function (r) { addEditRow(r); });
  if (!(tab.rows || []).length) {
    const seedRows = (tab.suggestedRows && tab.suggestedRows.length) ? tab.suggestedRows : [{}];
    seedRows.forEach(function (r) { addEditRow(r); });
  }

  reviewBody.appendChild(table);
  addRowBtn.onclick = function () { addEditRow({}); };
}

editBtn.addEventListener('click', function () {
  editActions.classList.remove('hidden');
  editBtn.classList.add('hidden');
  backToChatBtn.classList.add('hidden');
  addMoreBtn.classList.add('hidden');
  addRowBtn.classList.toggle('hidden', currentTab.id === 'header');
  saveEditBtn.textContent = 'Save changes';
  cancelEditBtn.textContent = 'Cancel';
  renderReviewEditable(currentTab);
});

cancelEditBtn.addEventListener('click', async function () {
  if (guidedMode) {
    const res = await fetch('/api/session/' + sessionId + '/section/' + currentTab.id, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, credentials: 'include',
      body: JSON.stringify({ rows: [] }),
    });
    const data = await res.json();
    await advanceGuidedFlow(data.sectionsStatus);
    return;
  }
  editActions.classList.add('hidden');
  editBtn.classList.remove('hidden');
  backToChatBtn.classList.remove('hidden');
  addMoreBtn.classList.toggle('hidden', currentTab.id === 'header');
  renderReviewReadOnly(currentTab);
});

saveEditBtn.addEventListener('click', async function () {
  if (currentTab.id === 'header') {
    const updates = {};
    reviewBody.querySelectorAll('input[data-field]').forEach(function (inp) { updates[inp.dataset.field] = inp.value; });
    const res = await fetch('/api/session/' + sessionId + '/header', {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, credentials: 'include',
      body: JSON.stringify({ header: updates }),
    });
    const data = await res.json();
    applySavedTabs(data.sectionsStatus);
    editActions.classList.add('hidden');
    editBtn.classList.remove('hidden');
    backToChatBtn.classList.remove('hidden');
    return;
  }

  const rows = currentTab.id === 'manpower' ? collectManpower() : [].slice.call(reviewBody.querySelectorAll('#editTable tbody tr')).map(function (tr) {
    const row = {};
    tr.querySelectorAll('[data-field]').forEach(function (inp) { row[inp.dataset.field] = inp.value; });
    return row;
  });
  if (!rows) return;
  const res = await fetch('/api/session/' + sessionId + '/section/' + currentTab.id, {
    method: 'PATCH', headers: { 'Content-Type': 'application/json' }, credentials: 'include',
    body: JSON.stringify({ rows: rows }),
  });
  const data = await res.json();

  if (guidedMode) {
    await advanceGuidedFlow(data.sectionsStatus);
  } else {
    applySavedTabs(data.sectionsStatus);
    editActions.classList.add('hidden');
    editBtn.classList.remove('hidden');
    backToChatBtn.classList.remove('hidden');
  }
});

function applySavedTabs(sectionsStatus) {
  renderProgress(sectionsStatus);
  const updatedTab = sectionsStatus.find(function (t) { return t.id === currentTab.id; });
  currentTab = updatedTab;
  addMoreBtn.classList.toggle('hidden', updatedTab.id === 'header');
  renderReviewReadOnly(updatedTab);
}

addMoreBtn.addEventListener('click', function () { addMoreToSection(currentTab.id); });

async function addMoreToSection(sectionId) {
  const res = await fetch('/api/session/' + sessionId + '/jump', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include',
    body: JSON.stringify({ sectionId: sectionId }),
  });
  const data = await res.json();
  if (!res.ok) { addMsg('Couldn\'t switch sections: ' + data.error, 'system'); return; }
  renderProgress(data.sectionsStatus);
  const tab = data.sectionsStatus.find(function (t) { return t.id === sectionId; });
  currentTab = tab;
  guidedMode = false;
  showMainView('review');
  reviewTitle.textContent = tab.label;
  editActions.classList.remove('hidden');
  editBtn.classList.add('hidden');
  backToChatBtn.classList.add('hidden');
  addMoreBtn.classList.add('hidden');
  addRowBtn.classList.remove('hidden');
  saveEditBtn.textContent = 'Save changes';
  cancelEditBtn.textContent = 'Cancel';
  renderReviewEditable(tab);
}

backToChatBtn.addEventListener('click', function () { showMainView('chat'); });

// ============================================================
// Session lifecycle
// ============================================================
async function startSession(projectId) {
  currentProjectId = projectId;
  chatEl.innerHTML = '';
  showMainView('chat');
  const res = await fetch('/api/session', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include',
    body: JSON.stringify({ projectId: projectId }),
  });
  const data = await res.json();
  if (!res.ok) { addMsg('Couldn\'t start a new report: ' + data.error, 'system'); return; }
  sessionId = data.sessionId;
  activeSessionLabel.textContent = 'New report';
  renderProgress(data.sectionsStatus);
  const firstPending = data.sectionsStatus.find(function (t) { return t.id !== 'header'; });
  enterGuidedSection(firstPending);
}

async function openReportForEditing(projectId, date) {
  currentProjectId = projectId;
  chatEl.innerHTML = '';
  showMainView('chat');
  const res = await fetch('/api/session', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include',
    body: JSON.stringify({ loadReport: { projectId: projectId, date: date } }),
  });
  const data = await res.json();
  if (!res.ok) { addMsg('Couldn\'t open that report: ' + data.error, 'system'); return; }
  sessionId = data.sessionId;
  activeSessionLabel.textContent = 'Editing \u2014 ' + date;
  renderProgress(data.sectionsStatus);
  showCaughtUp();
}

// ---- WhatsApp sharing ----
let shareData = null;
let sharePdfFile = null;

function prepareShare(data) {
  shareData = data;
  sharePdfFile = null;
  // Fetch the PDF now: browsers only allow sharing immediately after a tap
  fetch(data.pdfUrl, { credentials: 'include' })
    .then(function (res) {
      if (!res.ok) return null;
      // Share the PDF under the same name the server gives the download
      const header = res.headers.get('Content-Disposition') || '';
      const encoded = /filename\*=UTF-8''([^;]+)/i.exec(header);
      const plain = /filename="([^"]+)"/i.exec(header);
      const name = encoded ? decodeURIComponent(encoded[1]) : plain ? plain[1] : 'Daily-Progress-Report.pdf';
      return res.blob().then(function (blob) { return { blob: blob, name: name }; });
    })
    .then(function (file) {
      const blob = file && file.blob;
      if (blob && shareData === data) sharePdfFile = new File([blob], file.name, { type: 'application/pdf' });
    })
    .catch(function () {});
}

function openWhatsApp(label, path) {
  const text = 'Daily Progress Report (' + label + '), link valid for 7 days: ' + window.location.origin + path;
  window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank');
}

document.getElementById('sharePdfBtn').addEventListener('click', function () {
  if (!shareData) return;
  const files = sharePdfFile ? [sharePdfFile] : null;
  if (files && navigator.canShare && navigator.canShare({ files: files })) {
    navigator.share({ files: files, title: 'Daily Progress Report' }).catch(function (err) {
      if (err.name !== 'AbortError') openWhatsApp('PDF', shareData.pdfShareUrl);
    });
  } else {
    openWhatsApp('PDF', shareData.pdfShareUrl);
  }
});

document.getElementById('shareExcelBtn').addEventListener('click', function () {
  if (shareData) openWhatsApp('Excel', shareData.excelShareUrl);
});

// Turns an older spelling ("Cu.m", "LTR", "Rm") into the current option ("Cum", "Ltr", "Rmt")
function matchOption(saved, options) {
  const key = function (v) { const k = v.toLowerCase().replace(/[.\s]/g, ''); return k === 'rm' ? 'rmt' : k; };
  return options.find(function (o) { return key(o) === key(saved); }) || saved;
}

async function generateReport() {
  const res = await fetch('/api/session/' + sessionId + '/generate', { method: 'POST', credentials: 'include' });
  const data = await res.json();
  if (!res.ok) { addMsg('Error generating report: ' + data.error, 'system'); return; }
  showMainView('result');
  document.getElementById('excelLink').href = data.excelUrl;
  document.getElementById('pdfLink').href = data.pdfUrl;
  prepareShare(data);
  loadRecents();
}

generateBtn.addEventListener('click', function () {
  if (generateBtn.disabled) return;
  generateReport();
});

document.getElementById('restartBtn').addEventListener('click', goToNew);

form.addEventListener('submit', function (e) { e.preventDefault(); });

// ============================================================
// PWA service worker registration
// ============================================================
if ('serviceWorker' in navigator) {
  window.addEventListener('load', function () {
    navigator.serviceWorker.register('/service-worker.js').catch(function () {});
  });
}

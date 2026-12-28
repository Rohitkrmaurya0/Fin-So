// ============================================================
// CHAMUNDAI BUILDING — V4
// Clean URLs (No #) • Font Size Control • Custom Confirm Modal
// Direct Month Dropdowns • Editable Presets & Categories
// Auto Fund Distribution • Automated Gmail + PDF Attachment
// ============================================================

let sb = null;
let _homeChart = null;
let _fyBarChart = null;
let _fyCatChart = null;
let currentProfile = null;
let googleProviderToken = null;
let state = {
  settings: { building_name: 'FinSo', logo_url: '', monthly_rate: 1500, opening_balance: 0 },
  residents: [],
  payments: [],
  expenses: [],
  staff: [],
  staffPayments: [],
  funds: [],
  fundContribs: [],
  loginLogs: [],
  auditLogs: [],
  allowedUsers: []
};

const VALID_VIEWS = ['home', 'maintenance', 'expenses', 'staff', 'funds', 'fund-detail', 'reports', 'mail', 'residents', 'analysis', 'activity', 'users', 'settings'];

let ui = {
  view: 'home',
  maintWing: 'ALL',
  resWing: 'ALL',
  auditTab: 'entries',
  expandedExpId: null,
  staffSubTab: 'workers',
  activeFundId: null,
  selectedEmailRecipients: new Set()
};

const DEFAULT_CATEGORIES = ['Regular', 'Irregular'];
const DEFAULT_PRESETS = [
  { id: 'p_light', title: 'Electricity Bill', category: 'Regular', amount: 0, mode: 'UPI', note: 'Common area electricity' },
  { id: 'p_tanker', title: 'Water Tanker', category: 'Regular', amount: 1200, mode: 'UPI', note: 'Water tanker delivery' },
  { id: 'p_motor', title: 'Motor / Pump Repair', category: 'Irregular', amount: 500, mode: 'Cash', note: 'Plumbing / pump work' }
];

// -------------------- FONT SIZE CONTROL --------------------
function initFontSize() {
  const saved = Number(localStorage.getItem('chamundai_font_px')) || 16;
  applyFontSize(saved);
}
function applyFontSize(px) {
  const clamped = Math.max(14, Math.min(20, px));
  document.documentElement.style.fontSize = clamped + 'px';
  localStorage.setItem('chamundai_font_px', String(clamped));
  const lbl = document.getElementById('fontSizeLabel');
  if (lbl) lbl.textContent = clamped + 'px';
}
function changeFontSize(delta) {
  const cur = Number(localStorage.getItem('chamundai_font_px')) || 16;
  applyFontSize(cur + delta);
}

// -------------------- CUSTOM CONFIRM DIALOG --------------------
function askConfirm(message, title = 'Confirm', confirmText = 'Confirm', danger = false) {
  return new Promise((resolve) => {
    const overlay = document.getElementById('confirmOverlay');
    document.getElementById('confirmTitle').textContent = title;
    document.getElementById('confirmMessage').textContent = message;
    const okBtn = document.getElementById('confirmOkBtn');
    const cancelBtn = document.getElementById('confirmCancelBtn');
    okBtn.textContent = confirmText;
    okBtn.className = danger
      ? 'h-10 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-bold'
      : 'h-10 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-sm font-bold';

    const cleanup = (val) => {
      overlay.classList.add('hidden');
      okBtn.onclick = null;
      cancelBtn.onclick = null;
      resolve(val);
    };
    okBtn.onclick = () => cleanup(true);
    cancelBtn.onclick = () => cleanup(false);
    overlay.classList.remove('hidden');
  });
}

// -------------------- PRESETS & CATEGORIES --------------------
function getCategories() {
  return ['Regular', 'Irregular'];
}
function saveCategories(list) {
  localStorage.setItem('chamundai_exp_cats', JSON.stringify(list));
}
function getPresets() {
  try {
    const saved = JSON.parse(localStorage.getItem('chamundai_exp_presets') || 'null');
    return Array.isArray(saved) && saved.length ? saved : DEFAULT_PRESETS;
  } catch { return DEFAULT_PRESETS; }
}
function savePresets(list) {
  localStorage.setItem('chamundai_exp_presets', JSON.stringify(list));
}

// -------------------- HELPERS --------------------
const pad2 = (n) => String(n).padStart(2, '0');
const SOCIETY_ADDRESS = 'Jai Mata Di Complex, Kasheli, Kalher, Bhiwandi - 421302';

function fundContribMonthKey(c) {
  const iso = c?.paid_at || c?.created_at;
  if (iso && String(iso).length >= 7) return String(iso).slice(0, 7);
  return currentMonthKey();
}

function amountInWordsINR(num) {
  const n = Math.round(Number(num) || 0);
  if (n === 0) return 'Rupees Zero Only';
  const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
    'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const twoDigits = (x) => x < 20 ? ones[x] : (tens[Math.floor(x / 10)] + (x % 10 ? ' ' + ones[x % 10] : ''));
  const threeDigits = (x) => {
    const h = Math.floor(x / 100), r = x % 100;
    return (h ? ones[h] + ' Hundred' + (r ? ' ' : '') : '') + (r ? twoDigits(r) : '');
  };
  let rem = n, parts = [];
  const cr = Math.floor(rem / 10000000); rem %= 10000000;
  const lk = Math.floor(rem / 100000); rem %= 100000;
  const th = Math.floor(rem / 1000); rem %= 1000;
  if (cr) parts.push(twoDigits(cr) + ' Crore');
  if (lk) parts.push(twoDigits(lk) + ' Lakh');
  if (th) parts.push(twoDigits(th) + ' Thousand');
  if (rem) parts.push(threeDigits(rem));
  return 'Rupees ' + parts.join(' ') + ' Only';
}

const fmtINR = (n) => '₹' + Math.round(Number(n) || 0).toLocaleString('en-IN');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m]));

function currentMonthKey() {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
}
function prevMonthKey(mk) {
  const [y, m] = mk.split('-').map(Number);
  const d = new Date(y, m - 2, 1);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
}
function monthLabel(mk) {
  const [y, m] = mk.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
}
function fmtShortDT(iso) {
  if (!iso) return '-';
  return new Date(iso).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: true });
}
function fmtDate(iso) {
  if (!iso) return '-';
  return new Date(iso).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: '2-digit' });
}
function nowLocalInput() {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth()+1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}
const canEdit = () => currentProfile && (currentProfile.role === 'admin' || currentProfile.role === 'editor');
const isAdmin = () => currentProfile && currentProfile.role === 'admin';
const canSendReports = () => currentProfile && (currentProfile.role === 'admin' || Boolean(currentProfile.can_send_reports));

function toggleSection(bodyId, chevId) {
  const body = document.getElementById(bodyId);
  const chev = document.getElementById(chevId);
  if (!body) return;
  const hidden = body.classList.toggle('hidden');
  if (chev) chev.textContent = hidden ? 'Show ▾' : 'Hide ▴';
}

function applyBranding() {
  const name = (state.settings.building_name || 'FinSo').trim();
  const logo = (state.settings.logo_url || '').trim() || '/favicon.svg';
  document.title = name;
  ['bootBrandName', 'loginBrandTitle', 'headerBrandTitle'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.textContent = name;
  });
  ['loginBrandIcon', 'headerBrandIcon'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.innerHTML = `<img src="${esc(logo)}" alt="" class="w-full h-full object-cover">`;
  });
  const prev = document.getElementById('brandLogoPreview');
  if (prev) prev.src = logo;
}

function handleLogoUpload(ev) {
  const file = ev.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      const size = 128;
      const canvas = document.createElement('canvas');
      canvas.width = size; canvas.height = size;
      const ctx = canvas.getContext('2d');
      const minSide = Math.min(img.width, img.height);
      const sx = (img.width - minSide) / 2;
      const sy = (img.height - minSide) / 2;
      ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
      const dataUrl = canvas.toDataURL('image/png');
      document.getElementById('setBrandLogo').value = dataUrl;
      document.getElementById('brandLogoPreview').src = dataUrl;
      showToast('Logo ready — click Save');
    };
    img.src = reader.result;
  };
  reader.readAsDataURL(file);
}

function resetBrandLogo() {
  document.getElementById('setBrandLogo').value = '';
  document.getElementById('brandLogoPreview').src = '/favicon.svg';
  showToast('Default logo selected — click Save');
}

function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.remove('opacity-0', 'translate-y-2');
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => el.classList.add('opacity-0', 'translate-y-2'), 2400);
}

function sortResidents(list) {
  return [...list].sort((a, b) => {
    const w = String(a.wing).localeCompare(String(b.wing));
    return w !== 0 ? w : String(a.room).localeCompare(String(b.room), 'en', { numeric: true });
  });
}

function getLast12MonthKeys() {
  const now = new Date();
  const keys = [];
  for (let i = 0; i < 12; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    keys.push(`${d.getFullYear()}-${pad2(d.getMonth() + 1)}`);
  }
  return keys;
}

function getAvailableReportMonths() {
  const last12 = getLast12MonthKeys();
  const dataMonths = new Set();
  state.payments.forEach(p => { if (p.month_key) dataMonths.add(p.month_key); });
  state.expenses.forEach(e => { if (e.month_key) dataMonths.add(e.month_key); });
  state.staffPayments.forEach(s => { if (s.month_key) dataMonths.add(s.month_key); });

  const available = last12.filter(k => dataMonths.has(k));
  return available.length ? available : [currentMonthKey()];
}

function getAvailableMonthsFor(source) {
  const last12 = getLast12MonthKeys();
  const curMk = currentMonthKey();
  const dataMonths = new Set([curMk]);

  if (source === 'maint') {
    state.payments.forEach(p => { if (p.month_key) dataMonths.add(p.month_key); });
  } else if (source === 'exp') {
    state.expenses.forEach(e => { if (e.month_key) dataMonths.add(e.month_key); });
  } else {
    state.payments.forEach(p => { if (p.month_key) dataMonths.add(p.month_key); });
    state.expenses.forEach(e => { if (e.month_key) dataMonths.add(e.month_key); });
    state.staffPayments.forEach(s => { if (s.month_key) dataMonths.add(s.month_key); });
    state.fundContribs.forEach(c => { dataMonths.add(fundContribMonthKey(c)); });
  }

  return last12.filter(k => dataMonths.has(k));
}

function populateMonthSelects() {
  const curMk = currentMonthKey();
  const maintMonths = getAvailableMonthsFor('maint');
  const expMonths = getAvailableMonthsFor('exp');
  const reportMonths = getAvailableMonthsFor('all');

  const fillSel = (id, list) => {
    const el = document.getElementById(id);
    if (!el) return;
    const prev = el.value;
    el.innerHTML = list.map(k => `<option value="${k}">${monthLabel(k)}</option>`).join('');
    el.value = list.includes(prev) ? prev : (list.includes(curMk) ? curMk : list[0]);
  };

  fillSel('maintMonthPicker', maintMonths);
  fillSel('expMonthPicker', expMonths);
  ['repMonthPicker', 'mailMonthPicker', 'anMonthPicker'].forEach(id => fillSel(id, reportMonths));
}

// -------------------- CLEAN URL ROUTING (NO #) --------------------
function getViewFromUrl() {
  const parts = window.location.pathname.replace(/^\/+|\/+$/g, '').split('/').filter(Boolean);
  const seg = (parts[0] || '').toLowerCase();
  if (seg === 'staff' && parts[1]) {
    setTimeout(() => openStaffDetail(parts[1], 6), 120);
    return 'staff';
  }
  if (seg === 'funds' && parts[1]) {
    ui.activeFundId = parts[1];
    return 'fund-detail';
  }
  return VALID_VIEWS.includes(seg) ? seg : 'home';
}

function navigate(view, push = true) {
  if (!VALID_VIEWS.includes(view)) view = 'home';
  if (view === 'users' && !isAdmin()) view = 'home';
  ui.view = view;

  if (push && (window.location.pathname !== '/' + view || window.location.hash)) {
    window.history.pushState({ view }, '', '/' + view);
  }

  document.querySelectorAll('main > section').forEach(s => s.classList.add('hidden'));
  const sec = document.getElementById('view-' + view);
  if (sec) sec.classList.remove('hidden');

  document.querySelectorAll('.bnav-btn').forEach(btn => {
    const act = btn.dataset.nav === view;
    btn.classList.toggle('text-emerald-800', act);
    btn.classList.toggle('font-bold', act);
    btn.classList.toggle('text-slate-500', !act);
  });

  document.querySelectorAll('.dnav-btn').forEach(btn => {
    const act = btn.dataset.dnav === view;
    btn.className = act
      ? 'dnav-btn px-3 py-1.5 rounded-lg bg-white/20 text-white'
      : 'dnav-btn px-3 py-1.5 rounded-lg text-emerald-100 hover:bg-white/10';
  });

  renderCurrentView();
}

window.addEventListener('popstate', () => {
  if (currentProfile) navigate(getViewFromUrl(), false);
});

// -------------------- BOOT & AUTH --------------------
window.addEventListener('DOMContentLoaded', () => {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  initApp();
});

async function initApp() {
  initFontSize();
  const cfg = window.APP_CONFIG || {};
  sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);

  sb.auth.onAuthStateChange(async (event, session) => {
    if (session?.provider_token) {
      googleProviderToken = session.provider_token;
      sessionStorage.setItem('chamundai_gmail_token', session.provider_token);
    }
    if (event === 'SIGNED_IN' && session && !currentProfile) {
      await handleSignedIn(session.user);
    }
  });

  const { data: { session } } = await sb.auth.getSession();
  if (!session) {
    document.getElementById('bootScreen').classList.add('hidden');
    document.getElementById('loginScreen').classList.remove('hidden');
    return;
  }
  if (session.provider_token) {
    googleProviderToken = session.provider_token;
    sessionStorage.setItem('chamundai_gmail_token', session.provider_token);
  } else {
    googleProviderToken = sessionStorage.getItem('chamundai_gmail_token') || null;
  }
  await handleSignedIn(session.user);
}

async function signInWithGoogle() {
  if (!sb) return;
  const { error } = await sb.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: window.location.origin }
  });
  if (error) showToast(error.message);
}

async function signOut() {
  sessionStorage.removeItem('chamundai_login_logged');
  sessionStorage.removeItem('chamundai_gmail_token');
  if (sb) await sb.auth.signOut();
  window.location.href = '/';
}

async function handleSignedIn(user) {
  const email = (user.email || '').toLowerCase();
  const fullName = user.user_metadata?.full_name || email.split('@')[0];
  const avatar = user.user_metadata?.avatar_url || '';

  const { data: row } = await sb.from('allowed_users').select('*').ilike('email', email).maybeSingle();
  if (!row) {
    const { error: reqErr } = await sb.from('allowed_users').insert({
      email,
      full_name: fullName,
      role: 'viewer',
      active: false
    });
    if (reqErr) console.warn('Pending request insert error:', reqErr.message);
  }

  if (!row || !row.active) {
    document.getElementById('bootScreen').classList.add('hidden');
    document.getElementById('blockedEmail').textContent = email;
    document.getElementById('blockedScreen').classList.remove('hidden');
    return;
  }

  currentProfile = { email, full_name: row.full_name || fullName, role: row.role, avatar, can_send_reports: Boolean(row.can_send_reports) };
  ui.selectedEmailRecipients.add(email);

  if (!sessionStorage.getItem('chamundai_login_logged')) {
    await sb.from('login_logs').insert({
      user_email: email,
      user_name: currentProfile.full_name,
      avatar_url: avatar,
      device_info: navigator.userAgent.slice(0, 100)
    });
    // Auto-delete login logs older than 30 days (audit_logs are never deleted)
    const cutoff30 = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
    await sb.from('login_logs').delete().lt('logged_in_at', cutoff30);
    sessionStorage.setItem('chamundai_login_logged', '1');
  }

  const initials = currentProfile.full_name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
  document.getElementById('headerUserName').textContent = currentProfile.full_name.split(' ')[0];
  document.getElementById('drawerName').textContent = currentProfile.full_name;
  document.getElementById('drawerEmail').textContent = email;
  document.getElementById('drawerRole').textContent = currentProfile.role;

  if (avatar) {
    ['userAvatar', 'drawerAvatar'].forEach(id => {
      const el = document.getElementById(id);
      el.src = avatar;
      el.classList.remove('hidden');
    });
    document.getElementById('userInitials').classList.add('hidden');
    document.getElementById('drawerInitials').classList.add('hidden');
  } else {
    document.getElementById('userInitials').textContent = initials;
    document.getElementById('drawerInitials').textContent = initials;
  }

  if (isAdmin()) {
    document.getElementById('sideUsersBtn').classList.remove('hidden');
    document.getElementById('auditUserFilter').classList.remove('hidden');
    document.getElementById('auditTitle').textContent = 'All Activity';
  } else {
    document.getElementById('auditTitle').textContent = 'My Activity';
  }

  if (isAdmin()) document.getElementById('brandingSettingsCard').classList.remove('hidden');
  if (!canEdit()) {
    document.querySelectorAll('.edit-only').forEach(el => el.classList.add('hidden'));
  }

  populateMonthSelects();

  const fySel = document.getElementById('fySelect');
  const nowY = new Date().getFullYear();
  const curFy = (new Date().getMonth() + 1) >= 4 ? nowY : nowY - 1;
  fySel.innerHTML = [curFy, curFy - 1]
    .map(y => `<option value="${y}">FY ${y}-${String(y + 1).slice(-2)}</option>`)
    .join('');
  fySel.value = String(curFy);

  await loadData();

  document.getElementById('bootScreen').classList.add('hidden');
  document.getElementById('appShell').classList.remove('hidden');
  navigate(getViewFromUrl(), true);
}

async function loadData() {
  const [
    setRes, resRes, payRes, expRes, staffRes, spRes, fundRes, fcRes, logRes, audRes, usrRes
  ] = await Promise.all([
    sb.from('society_settings').select('*').eq('id', 1).maybeSingle(),
    sb.from('residents').select('*'),
    sb.from('maintenance_payments').select('*'),
    sb.from('expenses').select('*').order('expense_date', { ascending: false }).order('created_at', { ascending: false }),
    sb.from('staff').select('*').order('created_at', { ascending: true }),
    sb.from('staff_payments').select('*').order('paid_at', { ascending: false }),
    sb.from('special_funds').select('*').order('created_at', { ascending: false }),
    sb.from('fund_contributions').select('*').order('paid_at', { ascending: false }),
    sb.from('login_logs').select('*').gte('logged_in_at', new Date(Date.now() - 30*24*60*60*1000).toISOString()).order('logged_in_at', { ascending: false }).limit(150),
    sb.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(200),
    sb.from('allowed_users').select('*').order('created_at', { ascending: false })
  ]);

  if (setRes.data) state.settings = { ...state.settings, ...setRes.data };
  applyBranding();
  state.residents = sortResidents(resRes.data || []);
  state.payments = payRes.data || [];
  state.expenses = expRes.data || [];
  state.staff = staffRes.data || [];
  state.staffPayments = spRes.data || [];
  state.funds = fundRes.data || [];
  state.fundContribs = fcRes.data || [];
  state.loginLogs = logRes.data || [];
  state.auditLogs = audRes.data || [];
  state.allowedUsers = usrRes.data || [];
  populateMonthSelects();

  if (isAdmin()) {
    const pendingCnt = state.allowedUsers.filter(u => !u.active).length;
    document.getElementById('menuReqDot').classList.toggle('hidden', pendingCnt === 0);
    const badge = document.getElementById('sideReqBadge');
    badge.textContent = pendingCnt;
    badge.classList.toggle('hidden', pendingCnt === 0);

    const uSel = document.getElementById('auditUserFilter');
    const prev = uSel.value || 'ALL';
    const actors = [...new Set(state.auditLogs.map(a => a.actor_email))].sort();
    uSel.innerHTML = `<option value="ALL">All Users</option>` + actors.map(em => {
      const name = state.auditLogs.find(a => a.actor_email === em)?.actor_name || em;
      return `<option value="${esc(em)}">${esc(name)}</option>`;
    }).join('');
    uSel.value = prev;
  }

  renderCurrentView();
}

async function logAudit(module, action, summary, amount = null) {
  if (!canEdit()) return;
  await sb.from('audit_logs').insert({
    module, action, summary, amount,
    actor_name: currentProfile.full_name,
    actor_email: currentProfile.email
  });
}

function renderCurrentView() {
  const map = {
    home: renderHome,
    maintenance: renderMaintenance,
    expenses: renderExpenses,
    staff: renderStaff,
    funds: renderFunds,
    'fund-detail': renderFundDetailPage,
    reports: renderReportsPage,
    mail: renderMailPage,
    residents: renderSettingsResidents,
    analysis: renderAnalysis,
    activity: renderAudit,
    users: renderUsers,
    settings: renderSettings
  };
  if (map[ui.view]) map[ui.view]();
}

function openProfileDrawer() { document.getElementById('profileOverlay').classList.remove('hidden'); }
function closeProfileDrawer() { document.getElementById('profileOverlay').classList.add('hidden'); }
function navFromDrawer(v) { closeProfileDrawer(); navigate(v); }
function openModal(html) {
  document.getElementById('modalCard').innerHTML = html;
  document.getElementById('modalOverlay').classList.remove('hidden');
}
function closeModal() { document.getElementById('modalOverlay').classList.add('hidden'); }

// -------------------- HOME --------------------
function renderHome() {
  const opening = Number(state.settings.opening_balance) || 0;
  const rate = Number(state.settings.monthly_rate) || 1500;
  const totalIn = opening
    + state.payments.reduce((a, p) => a + Number(p.amount || 0), 0)
    + state.fundContribs.reduce((a, c) => a + Number(c.amount || 0), 0);
  const totalOut = state.expenses.reduce((a, e) => a + Number(e.amount || 0), 0)
    + state.staffPayments.reduce((a, s) => a + Number(s.amount || 0), 0);

  document.getElementById('todayDateBadge').textContent = fmtDate(new Date().toISOString());
  document.getElementById('totalBalanceVal').textContent = fmtINR(totalIn - totalOut);
  document.getElementById('balanceBreakdown').innerHTML = `<span>In: ${fmtINR(totalIn)}</span><span>Out: ${fmtINR(totalOut)}</span>`;

  const curMk = currentMonthKey();
  const activeRes = state.residents.filter(r => !r.is_cut);
  const curPays = state.payments.filter(p => p.month_key === curMk);
  const paidIds = new Set(curPays.map(p => p.resident_id));
  const curCol = curPays.reduce((a, p) => a + Number(p.amount || 0), 0);
  const pendingCnt = activeRes.filter(r => !paidIds.has(r.id)).length;
  const curExp = state.expenses.filter(e => e.month_key === curMk).reduce((a, e) => a + Number(e.amount || 0), 0)
    + state.staffPayments.filter(s => s.month_key === curMk).reduce((a, s) => a + Number(s.amount || 0), 0);
  const pct = activeRes.length ? Math.round(((activeRes.length - pendingCnt) / activeRes.length) * 100) : 0;

  document.getElementById('curMonthLabel').textContent = monthLabel(curMk);
  document.getElementById('curMaintFlats').textContent = `${activeRes.length - pendingCnt}/${activeRes.length} Paid`;
  document.getElementById('curMaintBar').style.width = `${pct}%`;
  const curFundIn = state.fundContribs
    .filter(c => fundContribMonthKey(c) === curMk)
    .reduce((a, c) => a + Number(c.amount || 0), 0);

  document.getElementById('curMaintCol').textContent = fmtINR(curCol);
  const cfEl = document.getElementById('curFundCol');
  if (cfEl) cfEl.textContent = fmtINR(curFundIn);
  document.getElementById('curMaintPen').textContent = fmtINR(pendingCnt * rate);
  document.getElementById('curMonthExp').textContent = fmtINR(curExp);

  // 6-Month Cashflow Chart on Home (Includes Maintenance + Special Funds in Green)
  const last6 = getLast12MonthKeys().slice(0, 6).reverse();
  const labels6 = last6.map(m => monthLabel(m).split(' ')[0]);
  const maintIn6 = last6.map(m => state.payments.filter(p => p.month_key === m).reduce((a, p) => a + Number(p.amount || 0), 0));
  const fundIn6 = last6.map(m => state.fundContribs.filter(c => fundContribMonthKey(c) === m).reduce((a, c) => a + Number(c.amount || 0), 0));
  const out6 = last6.map(m =>
    state.expenses.filter(e => e.month_key === m).reduce((a, e) => a + Number(e.amount || 0), 0)
    + state.staffPayments.filter(s => s.month_key === m).reduce((a, s) => a + Number(s.amount || 0), 0)
  );
  const hCanvas = document.getElementById('homeCashflowChart');
  if (hCanvas && window.Chart) {
    if (_homeChart) _homeChart.destroy();
    _homeChart = new Chart(hCanvas, {
      type: 'bar',
      data: {
        labels: labels6,
        datasets: [
          { label: 'Maint. In', data: maintIn6, backgroundColor: '#059669', borderRadius: 5, maxBarThickness: 22, stack: 'inflow' },
          { label: 'Funds In', data: fundIn6, backgroundColor: '#22c55e', borderRadius: 5, maxBarThickness: 22, stack: 'inflow' },
          { label: 'Out', data: out6, backgroundColor: '#e11d48', borderRadius: 5, maxBarThickness: 22, stack: 'outflow' }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { position: 'top', align: 'end', labels: { boxWidth: 10, font: { size: 11 } } } },
        scales: {
          x: { grid: { display: false } },
          y: { beginAtZero: true, grid: { color: '#f1f5f9' }, ticks: { font: { size: 10 } } }
        }
      }
    });
  }

  const activeFunds = state.funds.filter(f => f.status === 'active').slice(0, 4);
  const fBox = document.getElementById('homeFundsPreview');
  if (!activeFunds.length) {
    fBox.innerHTML = `<div class="col-span-full text-xs text-slate-400 py-1.5">No active special funds.</div>`;
  } else {
    fBox.innerHTML = activeFunds.map(f => {
      const contribs = state.fundContribs.filter(c => c.fund_id === f.id);
      const col = contribs.reduce((a, c) => a + Number(c.amount || 0), 0);
      const fpct = f.target_amount > 0 ? Math.min(100, Math.round((col / f.target_amount) * 100)) : 0;
      return `
        <div onclick="openFundPage('${f.id}')" class="p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer hover:border-emerald-300 transition">
          <div class="flex justify-between text-xs font-bold">
            <span class="text-slate-900 truncate">${esc(f.title)}</span>
            <span class="text-emerald-700">${contribs.length} Paid</span>
          </div>
          <div class="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden my-1.5">
            <div class="h-full bg-emerald-700 rounded-full" style="width:${fpct}%"></div>
          </div>
          <div class="flex justify-between text-xs font-bold">
            <span class="text-emerald-800">${fmtINR(col)}</span>
            <span class="text-slate-400">Target ${fmtINR(f.target_amount)}</span>
          </div>
        </div>`;
    }).join('');
  }
}

// -------------------- MAINTENANCE --------------------
function setMaintWing(w) {
  ui.maintWing = w;
  document.querySelectorAll('.mw-chip').forEach(btn => {
    const act = btn.dataset.wing === w;
    btn.className = act ? 'mw-chip px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-900 text-white' : 'mw-chip px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-100 text-slate-700';
  });
  renderMaintenance();
}

function toggleMaintSearch() {
  const w = document.getElementById('maintSearchWrap');
  w.classList.toggle('hidden');
  if (!w.classList.contains('hidden')) document.getElementById('maintSearch').focus();
}

function renderMaintenance() {
  const mk = document.getElementById('maintMonthPicker').value || currentMonthKey();
  const q = (document.getElementById('maintSearch')?.value || '').trim().toLowerCase();
  const st = document.getElementById('maintStatusFilter').value;
  const rate = Number(state.settings.monthly_rate) || 1500;

  const payMap = {};
  state.payments.filter(p => p.month_key === mk).forEach(p => { payMap[p.resident_id] = p; });

  const activeAll = state.residents.filter(r => !r.is_cut);
  const wingA = activeAll.filter(r => r.wing === 'A');
  const wingB = activeAll.filter(r => r.wing === 'B');
  const paidA = wingA.filter(r => payMap[r.id]).length;
  const paidB = wingB.filter(r => payMap[r.id]).length;
  const totalPaid = paidA + paidB;

  const dash = document.getElementById('maintWingDashboard');
  if (dash) {
    dash.innerHTML = `
      <div onclick="setMaintWing('ALL')" class="bg-white rounded-2xl p-2.5 border border-slate-200/80 shadow-sm cursor-pointer">
        <div class="text-[11px] font-bold text-slate-500">Total</div>
        <div class="font-black text-sm text-emerald-800 mt-0.5">${totalPaid}/${activeAll.length} <span class="text-[10px] font-medium text-slate-400">Paid</span></div>
      </div>
      <div onclick="setMaintWing('A')" class="bg-white rounded-2xl p-2.5 border border-slate-200/80 shadow-sm cursor-pointer">
        <div class="text-[11px] font-bold text-emerald-700">Wing A</div>
        <div class="font-black text-sm text-slate-900 mt-0.5">${paidA}/${wingA.length} <span class="text-[10px] font-medium text-slate-400">Paid</span></div>
      </div>
      <div onclick="setMaintWing('B')" class="bg-white rounded-2xl p-2.5 border border-slate-200/80 shadow-sm cursor-pointer">
        <div class="text-[11px] font-bold text-amber-700">Wing B</div>
        <div class="font-black text-sm text-slate-900 mt-0.5">${paidB}/${wingB.length} <span class="text-[10px] font-medium text-slate-400">Paid</span></div>
      </div>`;
  }

  const list = activeAll.filter(r => {
    if (ui.maintWing !== 'ALL' && r.wing !== ui.maintWing) return false;
    const p = payMap[r.id];
    if (st === 'PAID' && !p) return false;
    if (st === 'PENDING' && p) return false;
    if (q && !`${r.wing}-${r.room} ${r.name} ${p?.utr_number || ''} ${p?.note || ''}`.toLowerCase().includes(q)) return false;
    return true;
  });

  const wrap = document.getElementById('maintTableWrap');
  if (!list.length) {
    wrap.innerHTML = `<div class="p-6 text-center text-sm text-slate-400">No flats found.</div>`;
    return;
  }

  wrap.innerHTML = `
    <table class="w-full text-left text-sm">
      <thead class="bg-slate-900 text-white text-xs">
        <tr>
          <th class="px-3 py-2.5">Flat</th>
          <th class="px-3 py-2.5">Resident</th>
          <th class="px-3 py-2.5 text-right">Status</th>
        </tr>
      </thead>
      <tbody class="divide-y divide-slate-100">
        ${list.map(r => {
          const p = payMap[r.id];
          return `
            <tr onclick="openMaintModal('${r.id}','${mk}')" class="${p ? 'bg-emerald-50/40' : 'hover:bg-slate-50'} cursor-pointer">
              <td class="px-3 py-2.5 font-bold whitespace-nowrap">
                <span class="px-1.5 py-0.5 rounded text-xs ${r.wing === 'A' ? 'bg-emerald-100 text-emerald-900' : 'bg-amber-100 text-amber-900'}">${esc(r.wing)}-${esc(r.room)}</span>
              </td>
              <td class="px-3 py-2.5 text-xs font-medium text-slate-800">${esc(r.name)}</td>
              <td class="px-3 py-2.5 text-right whitespace-nowrap">
                ${p
                  ? `<span class="text-xs font-bold text-emerald-700">Paid</span>`
                  : `<span class="text-xs font-bold text-red-600">Due</span>`}
              </td>
            </tr>`;
        }).join('')}
      </tbody>
    </table>`;
}

function openMaintModal(resId, mk) {
  const r = state.residents.find(x => x.id === resId);
  if (!r) return;
  const ex = state.payments.find(p => p.resident_id === resId && p.month_key === mk);
  const rate = Number(state.settings.monthly_rate) || 1500;

  // Overall flat history & balance across tracked months
  const resPays = state.payments
    .filter(p => p.resident_id === resId)
    .sort((a, b) => String(b.paid_at || '').localeCompare(String(a.paid_at || '')));
  const lastPay = resPays[0];
  const trackedMonths = getAvailableReportMonths();
  const paidMonthsSet = new Set(resPays.map(p => p.month_key));
  const unpaidMonths = trackedMonths.filter(m => !paidMonthsSet.has(m));
  const totalDueAmt = unpaidMonths.length * rate;
  const balanceCardHtml = `
    <div class="mt-2.5 p-2.5 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-2 gap-2 text-xs">
      <div>
        <div class="text-[11px] text-slate-500">Last Payment</div>
        <div class="font-bold text-slate-900 mt-0.5">${lastPay ? `${fmtINR(lastPay.amount)} (${fmtDate(lastPay.paid_at)})` : 'None'}</div>
      </div>
      <div class="text-right">
        <div class="text-[11px] text-slate-500">Overall Due</div>
        <div class="font-bold mt-0.5 ${totalDueAmt > 0 ? 'text-red-600' : 'text-emerald-700'}">${totalDueAmt > 0 ? `${fmtINR(totalDueAmt)} (${unpaidMonths.length} mo)` : 'All Clear ✓'}</div>
      </div>
    </div>`;

  if (!canEdit()) {
    openModal(`
      <div class="text-xs font-bold text-emerald-700">${esc(r.wing)}-${esc(r.room)} • ${monthLabel(mk)}</div>
      <h3 class="font-bold text-lg mt-0.5">${esc(r.name)}</h3>${balanceCardHtml}
      <div class="mt-3 text-sm space-y-1 text-slate-700">
        ${ex ? `<div><strong>Paid:</strong> ${fmtINR(ex.amount)} (${esc(ex.payment_mode)})</div>
                ${ex.utr_number ? `<div><strong>UTR:</strong> ${esc(ex.utr_number)}</div>` : ''}
                <div><strong>Time:</strong> ${fmtShortDT(ex.paid_at)}</div>
                <div><strong>By:</strong> ${esc(ex.created_by_name)}</div>
                ${ex.note ? `<div><strong>Note:</strong> ${esc(ex.note)}</div>` : ''}`
             : `<div class="text-red-600 font-bold">Pending (${fmtINR(rate)})</div>`}
      </div>
      ${ex ? `<button onclick="downloadReceiptPdf('${r.id}','${mk}')" class="mt-4 w-full h-10 rounded-xl bg-emerald-800 text-white text-sm font-bold">Download Receipt PDF</button>` : ''}
      <button onclick="closeModal()" class="mt-2 w-full h-10 rounded-xl bg-slate-900 text-white text-sm font-bold">Close</button>
    `);
    return;
  }

  openModal(`
    <div class="text-xs font-bold text-emerald-700">${esc(r.wing)}-${esc(r.room)} • ${monthLabel(mk)}</div>
    <h3 class="font-bold text-lg text-slate-900">${esc(r.name)}</h3>${balanceCardHtml}
    <div class="space-y-2.5 mt-3 text-sm">
      <div class="grid grid-cols-2 gap-2">
        <div><label class="text-xs text-slate-500">Amount (₹)</label><input id="mAmt" type="number" value="${ex ? ex.amount : rate}" class="w-full h-10 px-2.5 rounded-lg border border-slate-200 font-bold mt-0.5"></div>
        <div><label class="text-xs text-slate-500">Mode</label><select id="mMode" class="w-full h-10 px-2 rounded-lg border border-slate-200 font-bold bg-white mt-0.5">
          <option value="UPI" ${ex?.payment_mode === 'UPI' ? 'selected' : ''}>UPI</option>
          <option value="Bank" ${ex?.payment_mode === 'Bank' ? 'selected' : ''}>Bank</option>
          <option value="Cash" ${ex?.payment_mode === 'Cash' ? 'selected' : ''}>Cash</option>
        </select></div>
      </div>
      <div><label class="text-xs text-slate-500">UTR / Ref</label><input id="mUtr" type="text" value="${esc(ex?.utr_number || '')}" placeholder="Transaction ID" class="w-full h-10 px-2.5 rounded-lg border border-slate-200 mt-0.5"></div>
      <div><label class="text-xs text-slate-500">Date &amp; Time</label><input id="mPaidAt" type="datetime-local" value="${ex ? ex.paid_at.slice(0, 16) : nowLocalInput()}" class="w-full h-10 px-2.5 rounded-lg border border-slate-200 mt-0.5"></div>
      <div><label class="text-xs text-slate-500">Note</label><input id="mNote" type="text" value="${esc(ex?.note || '')}" placeholder="Optional" class="w-full h-10 px-2.5 rounded-lg border border-slate-200 mt-0.5"></div>
    </div>
    <div class="grid grid-cols-2 gap-2 mt-4">
      <button onclick="closeModal()" class="h-10 rounded-xl bg-slate-100 text-slate-700 text-sm font-bold">Cancel</button>
      <button onclick="saveMaintPayment('${r.id}','${mk}',${ex ? `'${ex.id}'` : 'null'})" class="h-10 rounded-xl bg-emerald-800 text-white text-sm font-bold">Save Paid</button>
    </div>
    ${ex ? `
    <div class="grid grid-cols-2 gap-2 mt-2 pt-2 border-t border-slate-100">
      <button onclick="downloadReceiptPdf('${r.id}','${mk}')" class="h-9 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold">Receipt PDF</button>
      <button onclick="mailReceiptPdf('${r.id}','${mk}')" class="h-9 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold">Mail Receipt</button>
    </div>` : ''}
    
  `);
}

async function saveMaintPayment(resId, mk, exId) {
  const r = state.residents.find(x => x.id === resId);
  const amount = Number(document.getElementById('mAmt').value) || 0;
  const payment_mode = document.getElementById('mMode').value;
  const utr_number = document.getElementById('mUtr').value.trim();
  const paid_at = new Date(document.getElementById('mPaidAt').value || Date.now()).toISOString();
  const note = document.getElementById('mNote').value.trim();
  if (!(await askConfirm(`Save ${fmtINR(amount)} maintenance for ${r.wing}-${r.room} (${r.name})?`, 'Save Payment', 'Save'))) return;

  const payload = {
    resident_id: resId, month_key: mk, amount, payment_mode, utr_number, paid_at, note,
    created_by_name: currentProfile.full_name, created_by_email: currentProfile.email
  };
  const { error } = exId
    ? await sb.from('maintenance_payments').update(payload).eq('id', exId)
    : await sb.from('maintenance_payments').insert(payload);

  if (error) { showToast(error.message); return; }
  await logAudit('Maintenance', exId ? 'UPDATE' : 'ADD', `${r.wing}-${r.room} ${r.name} (${mk})`, amount);
  showToast('Payment saved');
  await loadData();
  openModal(`
    <div class="text-center py-1">
      <div class="w-11 h-11 mx-auto rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center font-black text-lg mb-2">✓</div>
      <h3 class="font-bold text-base text-slate-900">Maintenance Saved</h3>
      <div class="text-xs text-slate-500 mt-1">${esc(r.wing)}-${esc(r.room)} • ${esc(r.name)} (${fmtINR(amount)})</div>
      <div class="grid grid-cols-2 gap-2 mt-4">
        <button onclick="downloadReceiptPdf('${r.id}','${mk}')" class="h-10 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-bold">Receipt PDF</button>
        <button onclick="mailReceiptPdf('${r.id}','${mk}')" class="h-10 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold">Mail Receipt</button>
      </div>
      <button onclick="closeModal()" class="mt-2 w-full h-9 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold">Done</button>
    </div>
  `);
}

async function deleteMaintPayment(payId, flat, mk) {
  if (!(await askConfirm(`Revert ${flat} (${mk}) back to Pending?`, 'Mark Pending', 'Revert', true))) return;
  const { error } = await sb.from('maintenance_payments').delete().eq('id', payId);
  if (error) { showToast(error.message); return; }
  await logAudit('Maintenance', 'DELETE', `Reverted ${flat} (${mk})`, null);
  closeModal();
  showToast('Marked Pending');
  await loadData();
}

// -------------------- EXPENSES (EDITABLE PRESETS + CATEGORIES) --------------------
let _holdTimer = null;
let _didLongPress = false;

function onPresetTouchStart(id) {
  _didLongPress = false;
  clearTimeout(_holdTimer);
  _holdTimer = setTimeout(() => {
    _didLongPress = true;
    if (canEdit()) openPresetModal(id);
  }, 550);
}
function onPresetTouchEnd() {
  clearTimeout(_holdTimer);
}
function onPresetClick(id) {
  if (_didLongPress) { _didLongPress = false; return; }
  openExpenseModal(id);
}

function normalizeExpType(cat) {
  const c = String(cat || '').toLowerCase();
  if (c === 'regular' || c.includes('light') || c.includes('tanker') || c.includes('water')) return 'Regular';
  return 'Irregular';
}

function renderExpenseCategoryFilter() {}

function renderPresetButtons() {
  const presets = getPresets();
  const pbw = document.getElementById('presetButtonsWrap'); if (pbw) pbw.innerHTML = presets.map(p => `
    <button
      onclick="onPresetClick('${esc(p.id)}')"
      oncontextmenu="event.preventDefault(); if(canEdit()) openPresetModal('${esc(p.id)}');"
      ontouchstart="onPresetTouchStart('${esc(p.id)}')"
      ontouchend="onPresetTouchEnd()"
      ontouchmove="onPresetTouchEnd()"
      class="whitespace-nowrap shrink-0 px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-900 text-xs font-bold transition select-none">
      ⚡ ${esc(p.title)}${p.amount ? ` (${fmtINR(p.amount)})` : ''}
    </button>
  `).join('');
}

function openCategoryManager() {
  const cats = getCategories();
  openModal(`
    <h3 class="font-bold text-lg">Manage Categories</h3>
    <div class="flex gap-2 mt-3">
      <input id="newCatInput" type="text" placeholder="e.g. Lift AMC, Gardening" class="flex-1 h-10 px-3 rounded-lg border border-slate-200 text-sm">
      <button onclick="addCustomCategory()" class="px-4 h-10 rounded-xl bg-emerald-800 text-white text-sm font-bold">Add</button>
    </div>
    <div class="mt-4 space-y-1.5 max-h-56 overflow-y-auto">
      ${cats.map(c => `
        <div class="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 text-sm">
          <span class="font-medium">${esc(c)}</span>
          <span class="text-xs text-slate-400">Locked</span>
        </div>`).join('')}
    </div>
    <button onclick="closeModal()" class="mt-4 w-full h-10 rounded-xl bg-slate-900 text-white text-sm font-bold">Done</button>
  `);
}

function addCustomCategory() {
  const val = document.getElementById('newCatInput').value.trim();
  if (!val) return;
  const cats = getCategories();
  if (!cats.includes(val)) {
    cats.push(val);
    saveCategories(cats);
    renderExpenseCategoryFilter();
    showToast('Category added');
  }
  openCategoryManager();
}

function removeCustomCategory(name) {
  const cats = getCategories().filter(c => c !== name);
  saveCategories(cats.length ? cats : DEFAULT_CATEGORIES);
  renderExpenseCategoryFilter();
  openCategoryManager();
}

function openPresetModal(editId) {
  const p = editId ? getPresets().find(x => x.id === editId) : null;
  const cats = getCategories();
  openModal(`
    <h3 class="font-bold text-lg">${p ? 'Edit Preset' : 'New Expense Preset'}</h3>
    <div class="space-y-2.5 mt-3 text-sm">
      <div><label class="text-xs text-slate-500">Preset Title</label><input id="prTitle" type="text" value="${esc(p?.title || '')}" placeholder="e.g. Water Tanker / Light Bill" class="w-full h-10 px-2.5 rounded-lg border border-slate-200 mt-0.5"></div>
      <div class="grid grid-cols-2 gap-2">
        <div><label class="text-xs text-slate-500">Type</label><select id="prCat" class="w-full h-10 px-2 rounded-lg border border-slate-200 font-bold bg-white mt-0.5">
          ${cats.map(c => `<option value="${esc(c)}" ${p?.category === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}
        </select></div>
        <div><label class="text-xs text-slate-500">Default Amount (₹)</label><input id="prAmt" type="number" value="${p?.amount || 0}" class="w-full h-10 px-2.5 rounded-lg border border-slate-200 font-bold mt-0.5"></div>
      </div>
      <div><label class="text-xs text-slate-500">Default Mode</label><select id="prMode" class="w-full h-10 px-2 rounded-lg border border-slate-200 bg-white mt-0.5">
        <option value="UPI" ${p?.mode === 'UPI' ? 'selected' : ''}>UPI</option>
        <option value="Bank" ${p?.mode === 'Bank' ? 'selected' : ''}>Bank</option>
        <option value="Cash" ${p?.mode === 'Cash' ? 'selected' : ''}>Cash</option>
      </select></div>
      <div><label class="text-xs text-slate-500">Default Note</label><input id="prNote" type="text" value="${esc(p?.note || '')}" placeholder="Optional" class="w-full h-10 px-2.5 rounded-lg border border-slate-200 mt-0.5"></div>
    </div>
    <div class="grid grid-cols-2 gap-2 mt-4">
      <button onclick="closeModal()" class="h-10 rounded-xl bg-slate-100 text-slate-700 text-sm font-bold">Cancel</button>
      <button onclick="savePresetItem(${p ? `'${esc(p.id)}'` : 'null'})" class="h-10 rounded-xl bg-emerald-800 text-white text-sm font-bold">Save</button>
    </div>
    
  `);
}

function savePresetItem(editId) {
  const title = document.getElementById('prTitle').value.trim();
  const category = document.getElementById('prCat').value;
  const amount = Number(document.getElementById('prAmt').value) || 0;
  const mode = document.getElementById('prMode').value;
  const note = document.getElementById('prNote').value.trim();
  if (!title) { showToast('Enter title'); return; }

  const list = getPresets();
  if (editId) {
    const idx = list.findIndex(x => x.id === editId);
    if (idx !== -1) list[idx] = { id: editId, title, category, amount, mode, note };
  } else {
    list.push({ id: 'p_' + Date.now(), title, category, amount, mode, note });
  }
  savePresets(list);
  renderPresetButtons();
  closeModal();
  showToast('Preset saved');
}

async function deletePresetItem(id) {
  if (!(await askConfirm('Delete this preset?', 'Delete Preset', 'Delete', true))) return;
  const list = getPresets().filter(p => p.id !== id);
  savePresets(list.length ? list : DEFAULT_PRESETS);
  renderPresetButtons();
  closeModal();
  showToast('Preset deleted');
}

function toggleExpExpand(id) {
  ui.expandedExpId = ui.expandedExpId === id ? null : id;
  renderExpenses();
}

function renderExpenses() {
  renderPresetButtons();
  renderExpenseCategoryFilter();
  const mk = document.getElementById('expMonthPicker').value || currentMonthKey();
  const cat = document.getElementById('expCatFilter').value;
  const q = (document.getElementById('expSearch').value || '').trim().toLowerCase();

  const list = state.expenses.filter(e =>
    e.month_key === mk &&
    (cat === 'ALL' || normalizeExpType(e.category) === cat) &&
    (!q || `${e.title} ${e.note} ${e.ref_number}`.toLowerCase().includes(q))
  );

  const total = list.reduce((a, e) => a + Number(e.amount || 0), 0);
  const tankers = list.filter(e => e.category === 'Water Tanker').reduce((a, e) => a + Number(e.tanker_qty || 1), 0);
  document.getElementById('expMonthTotal').textContent = `${monthLabel(mk)} • Total: ${fmtINR(total)}` + (tankers ? ` • ${tankers} Tankers` : '');

  const wrap = document.getElementById('expTableWrap');
  if (!list.length) {
    wrap.innerHTML = `<div class="p-6 text-center text-sm text-slate-400">No expenses logged for ${monthLabel(mk)}.</div>`;
    return;
  }

  wrap.innerHTML = `
    <table class="w-full text-left text-sm">
      <thead class="bg-slate-900 text-white text-xs">
        <tr>
          <th class="px-3 py-2.5">Date</th>
          <th class="px-3 py-2.5">Expense</th>
          <th class="px-3 py-2.5 hidden sm:table-cell">Type</th>
          <th class="px-3 py-2.5 text-right">Amount</th>
        </tr>
      </thead>
      <tbody class="divide-y divide-slate-100">
        ${list.map(e => {
          const isOpen = ui.expandedExpId === e.id;
          return `
            <tr onclick="toggleExpExpand('${e.id}')" class="hover:bg-slate-50 cursor-pointer">
              <td class="px-3 py-2.5 text-xs text-slate-500 whitespace-nowrap">${fmtDate(e.expense_date)}</td>
              <td class="px-3 py-2.5 font-bold text-slate-900">${esc(e.title)}</td>
              <td class="px-3 py-2.5 hidden sm:table-cell">
                <span class="px-2 py-0.5 rounded-full text-xs font-bold ${normalizeExpType(e.category) === 'Regular' ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-800'}">${normalizeExpType(e.category)}</span>
              </td>
              <td class="px-3 py-2.5 text-right font-bold text-red-600 whitespace-nowrap">-${fmtINR(e.amount)}</td>
            </tr>
            ${isOpen ? `
              <tr class="bg-slate-50">
                <td colspan="4" class="px-3 py-2.5 text-xs text-slate-600">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <div class="space-y-0.5">
                      <div><strong>Category:</strong> ${esc(e.category)} • <strong>Mode:</strong> ${esc(e.payment_mode)}${e.ref_number ? ' • <strong>Ref:</strong> ' + esc(e.ref_number) : ''}</div>
                      ${e.note ? `<div><strong>Note:</strong> ${esc(e.note)}</div>` : ''}
                      <div class="text-[11px] text-slate-400">Entered by ${esc(e.created_by_name)} • ${fmtShortDT(e.created_at)}</div>
                    </div>
                    
                  </div>
                </td>
              </tr>` : ''}`;
        }).join('')}
      </tbody>
    </table>`;
}

function openExpenseModal(presetId) {
  if (!canEdit()) return;
  const p = presetId ? getPresets().find(x => x.id === presetId) : null;
  const cats = getCategories();
  const today = new Date().toISOString().slice(0, 10);

  openModal(`
    <h3 class="font-bold text-lg">${p ? esc(p.title) : 'Add Expense'}</h3>
    <div class="space-y-2.5 mt-3 text-sm">
      <div class="grid grid-cols-2 gap-2">
        <div><label class="text-xs text-slate-500">Date</label><input id="eDate" type="date" value="${today}" class="w-full h-10 px-2.5 rounded-lg border border-slate-200 mt-0.5"></div>
        <div><label class="text-xs text-slate-500">Type</label><select id="eCat" class="w-full h-10 px-2 rounded-lg border border-slate-200 font-bold bg-white mt-0.5">
          ${cats.map(c => `<option value="${esc(c)}" ${p?.category === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}
        </select></div>
      </div>
      <div><label class="text-xs text-slate-500">Title</label><input id="eTitle" type="text" value="${esc(p?.title || '')}" placeholder="Expense description" class="w-full h-10 px-2.5 rounded-lg border border-slate-200 mt-0.5"></div>
      <div class="grid grid-cols-2 gap-2">
        <div><label class="text-xs text-slate-500">Amount (₹)</label><input id="eAmt" type="number" value="${p?.amount || ''}" placeholder="0" class="w-full h-10 px-2.5 rounded-lg border border-slate-200 font-bold mt-0.5"></div>
        <div><label class="text-xs text-slate-500">Mode</label><select id="eMode" class="w-full h-10 px-2 rounded-lg border border-slate-200 bg-white mt-0.5">
          <option value="UPI" ${p?.mode === 'UPI' ? 'selected' : ''}>UPI</option>
          <option value="Bank" ${p?.mode === 'Bank' ? 'selected' : ''}>Bank</option>
          <option value="Cash" ${p?.mode === 'Cash' ? 'selected' : ''}>Cash</option>
        </select></div>
      </div>
      <div><label class="text-xs text-slate-500">Bill / Ref No.</label><input id="eRef" type="text" placeholder="Optional" class="w-full h-10 px-2.5 rounded-lg border border-slate-200 mt-0.5"></div>
      <div><label class="text-xs text-slate-500">Note</label><input id="eNote" type="text" value="${esc(p?.note || '')}" placeholder="Optional" class="w-full h-10 px-2.5 rounded-lg border border-slate-200 mt-0.5"></div>
    </div>
    <div class="grid grid-cols-2 gap-2 mt-4">
      <button onclick="closeModal()" class="h-10 rounded-xl bg-slate-100 text-slate-700 text-sm font-bold">Cancel</button>
      <button onclick="saveExpense()" class="h-10 rounded-xl bg-emerald-800 text-white text-sm font-bold">Save</button>
    </div>
  `);
}

async function saveExpense() {
  const expense_date = document.getElementById('eDate').value;
  const month_key = expense_date.slice(0, 7);
  const category = document.getElementById('eCat').value;
  const amount = Number(document.getElementById('eAmt').value) || 0;
  const title = document.getElementById('eTitle').value.trim() || category;
  const payment_mode = document.getElementById('eMode').value;
  const ref_number = document.getElementById('eRef').value.trim();
  const note = document.getElementById('eNote').value.trim();
  if (!amount) { showToast('Enter amount'); return; }
  if (!(await askConfirm(`Save ${title} for ${fmtINR(amount)}?`, 'Save Expense', 'Save'))) return;

  const { error } = await sb.from('expenses').insert({
    expense_date, month_key, category, title, amount,
    tanker_qty: category === 'Water Tanker' ? 1 : null,
    tanker_rate: category === 'Water Tanker' ? amount : null,
    payment_mode, ref_number, note,
    created_by_name: currentProfile.full_name, created_by_email: currentProfile.email
  });
  if (error) { showToast(error.message); return; }
  await logAudit(category === 'Water Tanker' ? 'Tanker' : 'Expense', 'ADD', title, amount);
  closeModal();
  showToast('Expense saved');
  await loadData();
}

async function deleteExpense(id, title) {
  if (!(await askConfirm(`Delete "${title}"?`, 'Delete Expense', 'Delete', true))) return;
  const { error } = await sb.from('expenses').delete().eq('id', id);
  if (error) { showToast(error.message); return; }
  await logAudit('Expense', 'DELETE', title, null);
  showToast('Deleted');
  await loadData();
}

// -------------------- STAFF & CONTACTS --------------------
function getContacts() {
  try {
    const saved = JSON.parse(localStorage.getItem('chamundai_contacts') || 'null');
    return Array.isArray(saved) ? saved : [];
  } catch { return []; }
}
function saveContacts(list) {
  localStorage.setItem('chamundai_contacts', JSON.stringify(list));
}

function setStaffSubTab(tab) {
  ui.staffSubTab = tab;
  document.getElementById('btnStaffWorkers').className = tab === 'workers' ? 'px-3 py-1.5 rounded-lg bg-emerald-800 text-white' : 'px-3 py-1.5 rounded-lg text-slate-600';
  document.getElementById('btnStaffContacts').className = tab === 'contacts' ? 'px-3 py-1.5 rounded-lg bg-emerald-800 text-white' : 'px-3 py-1.5 rounded-lg text-slate-600';
  const addBtn = document.getElementById('btnAddStaffOrContact');
  if (addBtn) addBtn.onclick = tab === 'workers' ? () => openAddStaffModal() : () => openAddContactModal();
  renderStaff();
}

function renderStaff() {
  const box = document.getElementById('staffList');
  if (ui.staffSubTab === 'contacts') {
    const contacts = getContacts();
    if (!contacts.length) {
      box.innerHTML = `<div class="col-span-full bg-white rounded-2xl p-6 text-center text-sm text-slate-400 border border-slate-200">No society contacts added yet.</div>`;
      return;
    }
    box.innerHTML = contacts.map(c => {
      const initials = c.name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
      return `
        <div onclick="${canEdit() ? `openAddContactModal('${esc(c.id)}')` : ''}" class="bg-white rounded-2xl p-3.5 border border-slate-200/80 shadow-sm flex items-center justify-between gap-2.5 cursor-pointer">
          <div class="flex items-center gap-3 min-w-0">
            <div class="w-10 h-10 rounded-full bg-slate-100 text-slate-800 font-bold text-xs flex items-center justify-center shrink-0">${esc(initials)}</div>
            <div class="min-w-0">
              <div class="font-bold text-sm text-slate-900 truncate">${esc(c.name)}</div>
              <div class="text-xs text-slate-500">${esc(c.role)}</div>
              ${c.phone ? `<div class="text-[11px] text-slate-400">${esc(c.phone)}</div>` : ''}
            </div>
          </div>
          ${c.phone ? `<a href="tel:${esc(c.phone)}" onclick="event.stopPropagation()" aria-label="Call" class="w-10 h-10 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
            <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z"/></svg>
          </a>` : ''}
        </div>`;
    }).join('');
    return;
  }

  if (!state.staff.length) {
    box.innerHTML = `<div class="col-span-full bg-white rounded-2xl p-6 text-center text-sm text-slate-400 border border-slate-200">No staff added.</div>`;
    return;
  }

  box.innerHTML = state.staff.map(st => {
    const last = state.staffPayments.find(p => p.staff_id === st.id);
    const initials = st.name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
    return `
      <div onclick="openStaffDetail('${st.id}', 6)" class="bg-white rounded-2xl p-3.5 border border-slate-200/80 shadow-sm flex items-center justify-between gap-2.5 cursor-pointer hover:border-emerald-300 transition">
        <div class="flex items-center gap-3 min-w-0">
          ${st.photo_url
            ? `<img src="${esc(st.photo_url)}" class="w-10 h-10 rounded-full object-cover border border-slate-200 shrink-0">`
            : `<div class="w-10 h-10 rounded-full bg-emerald-100 text-emerald-900 font-bold text-xs flex items-center justify-center shrink-0">${esc(initials)}</div>`}
          <div class="min-w-0">
            <div class="font-bold text-sm text-slate-900 truncate">${esc(st.name)}</div>
            <div class="text-xs text-slate-500">${esc(st.role)}</div>
            <div class="text-[11px] text-slate-400 mt-0.5">${last ? `Last: ${fmtINR(last.amount)} (${fmtDate(last.paid_at)})` : 'No salary paid yet'}</div>
          </div>
        </div>
        <div class="flex items-center gap-2 shrink-0">
          <div class="text-right">
            <div class="font-bold text-sm text-slate-900">${fmtINR(st.current_salary)}</div>
            <div class="text-[11px] text-slate-400">/mo</div>
          </div>
          ${st.phone ? `<a href="tel:${esc(st.phone)}" onclick="event.stopPropagation()" aria-label="Call ${esc(st.name)}" class="w-9 h-9 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z"/></svg>
          </a>` : ''}
        </div>
      </div>`;
  }).join('');
}

function openAddContactModal(editId = null) {
  if (!canEdit()) return;
  const c = editId ? getContacts().find(x => x.id === editId) : null;
  openModal(`
    <h3 class="font-bold text-lg">${c ? 'Edit Contact' : 'Add Contact'}</h3>
    <div class="space-y-2.5 mt-3 text-sm">
      <div><label class="text-xs text-slate-500">Name</label><input id="ctName" type="text" value="${esc(c?.name || '')}" placeholder="e.g. Secretary / Electrician" class="w-full h-10 px-3 rounded-xl border border-slate-200 mt-0.5"></div>
      <div><label class="text-xs text-slate-500">Role / Label</label><input id="ctRole" type="text" value="${esc(c?.role || '')}" placeholder="Committee / Plumber / Tanker" class="w-full h-10 px-3 rounded-xl border border-slate-200 mt-0.5"></div>
      <div><label class="text-xs text-slate-500">Phone</label><input id="ctPhone" type="tel" value="${esc(c?.phone || '')}" placeholder="10-digit mobile" class="w-full h-10 px-3 rounded-xl border border-slate-200 mt-0.5"></div>
    </div>
    <div class="grid grid-cols-2 gap-2 mt-4">
      <button onclick="closeModal()" class="h-10 rounded-xl bg-slate-100 text-slate-700 text-sm font-bold">Cancel</button>
      <button onclick="saveContactItem(${c ? `'${esc(c.id)}'` : 'null'})" class="h-10 rounded-xl bg-emerald-800 text-white text-sm font-bold">Save</button>
    </div>
  `);
}

function saveContactItem(editId) {
  const name = document.getElementById('ctName').value.trim();
  const role = document.getElementById('ctRole').value.trim() || 'Member';
  const phone = document.getElementById('ctPhone').value.trim();
  if (!name) { showToast('Name required'); return; }
  const list = getContacts();
  if (editId) {
    const idx = list.findIndex(x => x.id === editId);
    if (idx !== -1) list[idx] = { id: editId, name, role, phone };
  } else {
    list.push({ id: 'ct_' + Date.now(), name, role, phone });
  }
  saveContacts(list);
  closeModal();
  showToast('Contact saved');
  renderStaff();
}

function openAddStaffModal(editId = null) {
  const st = editId ? state.staff.find(x => x.id === editId) : null;
  openModal(`
    <h3 class="font-bold text-lg">${st ? 'Edit Staff' : 'Add Staff'}</h3>
    <div class="space-y-2.5 mt-3 text-sm">
      <div><label class="text-xs text-slate-500">Name</label><input id="stName" type="text" value="${esc(st?.name || '')}" class="w-full h-10 px-2.5 rounded-lg border border-slate-200 mt-0.5"></div>
      <div class="grid grid-cols-2 gap-2">
        <div><label class="text-xs text-slate-500">Role</label><input id="stRole" type="text" value="${esc(st?.role || 'Security Guard')}" class="w-full h-10 px-2.5 rounded-lg border border-slate-200 mt-0.5"></div>
        <div><label class="text-xs text-slate-500">Salary (₹)</label><input id="stSal" type="number" value="${st?.current_salary || ''}" class="w-full h-10 px-2.5 rounded-lg border border-slate-200 font-bold mt-0.5"></div>
      </div>
      <div><label class="text-xs text-slate-500">Phone</label><input id="stPhone" type="text" value="${esc(st?.phone || '')}" class="w-full h-10 px-2.5 rounded-lg border border-slate-200 mt-0.5"></div>
      <div><label class="text-xs text-slate-500">Photo URL</label><input id="stPhoto" type="url" value="${esc(st?.photo_url || '')}" placeholder="Optional" class="w-full h-10 px-2.5 rounded-lg border border-slate-200 mt-0.5"></div>
    </div>
    <div class="grid grid-cols-2 gap-2 mt-4">
      <button onclick="closeModal()" class="h-10 rounded-xl bg-slate-100 text-slate-700 text-sm font-bold">Cancel</button>
      <button onclick="saveStaff(${st ? `'${st.id}'` : 'null'})" class="h-10 rounded-xl bg-emerald-800 text-white text-sm font-bold">Save</button>
    </div>
  `);
}

async function saveStaff(editId) {
  const payload = {
    name: document.getElementById('stName').value.trim(),
    role: document.getElementById('stRole').value.trim(),
    current_salary: Number(document.getElementById('stSal').value) || 0,
    phone: document.getElementById('stPhone').value.trim(),
    photo_url: document.getElementById('stPhoto').value.trim(),
    created_by_name: currentProfile.full_name, created_by_email: currentProfile.email
  };
  if (!payload.name) { showToast('Name required'); return; }
  const { error } = editId ? await sb.from('staff').update(payload).eq('id', editId) : await sb.from('staff').insert(payload);
  if (error) { showToast(error.message); return; }
  await logAudit('Staff', editId ? 'UPDATE' : 'ADD', `${payload.name} (${payload.role})`, payload.current_salary);
  closeModal();
  showToast('Saved');
  await loadData();
}

function openStaffDetail(staffId, limit = 6, yearFilter = 'ALL') {
  if (window.location.pathname !== '/staff/' + staffId) window.history.replaceState({}, '', '/staff/' + staffId);
  const st = state.staff.find(x => x.id === staffId);
  if (!st) return;
  const allPays = state.staffPayments.filter(p => p.staff_id === staffId);
  const years = [...new Set(allPays.map(p => p.month_key.slice(0, 4)))];
  const filtered = yearFilter === 'ALL' ? allPays : allPays.filter(p => p.month_key.startsWith(yearFilter));
  const shown = filtered.slice(0, limit);

  openModal(`
    <div class="flex items-center justify-between">
      <div>
        <div class="text-xs font-bold text-emerald-700">${esc(st.role)}</div>
        <h3 class="font-bold text-lg">${esc(st.name)}</h3>
        <div class="text-xs text-slate-500">${fmtINR(st.current_salary)}/mo${st.phone ? ' • ' + esc(st.phone) : ''}</div>
      </div>
      ${canEdit() ? `<button onclick="openAddStaffModal('${st.id}')" class="px-3 py-1 rounded-lg bg-slate-100 text-xs font-bold">Edit</button>` : ''}
    </div>
    ${canEdit() ? `<button onclick="openPaySalaryModal('${st.id}')" class="mt-3 w-full h-10 rounded-xl bg-emerald-800 text-white text-sm font-bold">+ Pay Salary</button>` : ''}
    <div class="mt-3">
      <div class="flex items-center justify-between mb-1.5">
        <span class="text-xs font-bold text-slate-400 uppercase">History (${filtered.length})</span>
        ${years.length > 1 ? `
          <select onchange="openStaffDetail('${st.id}', 6, this.value)" class="h-7 px-2 rounded-lg border border-slate-200 text-xs font-bold bg-white">
            <option value="ALL" ${yearFilter === 'ALL' ? 'selected' : ''}>All Years</option>
            ${years.map(y => `<option value="${y}" ${yearFilter === y ? 'selected' : ''}>${y}</option>`).join('')}
          </select>` : ''}
      </div>
      <div class="space-y-1.5 max-h-56 overflow-y-auto">
        ${shown.length ? shown.map(p => `
          <div class="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs">
            <div class="flex justify-between font-bold"><span>${monthLabel(p.month_key)}</span><span class="text-emerald-700">${fmtINR(p.amount)}</span></div>
            <div class="text-[11px] text-slate-500">${esc(p.payment_mode)}${p.ref_number ? ' • ' + esc(p.ref_number) : ''} • ${fmtShortDT(p.paid_at)} • ${esc(p.created_by_name.split(' ')[0])}</div>
          </div>`).join('') : `<div class="text-xs text-slate-400 text-center py-3">No payments yet.</div>`}
      </div>
      ${filtered.length > limit ? `<button onclick="openStaffDetail('${st.id}', ${limit + 12}, '${yearFilter}')" class="mt-2 w-full h-8 rounded-lg bg-slate-100 text-slate-700 text-xs font-bold">Load More</button>` : ''}
    </div>
    <button onclick="closeModal()" class="mt-3 w-full h-10 rounded-xl bg-slate-900 text-white text-sm font-bold">Close</button>
  `);
}

function openPaySalaryModal(staffId) {
  const st = state.staff.find(x => x.id === staffId);
  const now = new Date();
  const monthOpts = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const k = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
    return `<option value="${k}">${monthLabel(k)}</option>`;
  }).join('');

  openModal(`
    <h3 class="font-bold text-lg">Pay ${esc(st.name)}</h3>
    <div class="space-y-2.5 mt-3 text-sm">
      <div class="grid grid-cols-2 gap-2">
        <div><label class="text-xs text-slate-500">Month</label><select id="spMonth" class="w-full h-10 px-2 rounded-lg border border-slate-200 font-bold bg-white mt-0.5">${monthOpts}</select></div>
        <div><label class="text-xs text-slate-500">Amount (₹)</label><input id="spAmt" type="number" value="${st.current_salary}" class="w-full h-10 px-2.5 rounded-lg border border-slate-200 font-bold mt-0.5"></div>
      </div>
      <div class="grid grid-cols-2 gap-2">
        <div><label class="text-xs text-slate-500">Mode</label><select id="spMode" class="w-full h-10 px-2 rounded-lg border border-slate-200 bg-white mt-0.5"><option value="UPI">UPI</option><option value="Cash">Cash</option><option value="Bank">Bank</option></select></div>
        <div><label class="text-xs text-slate-500">Ref</label><input id="spRef" type="text" placeholder="Optional" class="w-full h-10 px-2.5 rounded-lg border border-slate-200 mt-0.5"></div>
      </div>
      <div><label class="text-xs text-slate-500">Note</label><input id="spNote" type="text" placeholder="Optional" class="w-full h-10 px-2.5 rounded-lg border border-slate-200 mt-0.5"></div>
    </div>
    <div class="grid grid-cols-2 gap-2 mt-4">
      <button onclick="openStaffDetail('${st.id}', 6)" class="h-10 rounded-xl bg-slate-100 text-slate-700 text-sm font-bold">Back</button>
      <button onclick="saveStaffPayment('${st.id}')" class="h-10 rounded-xl bg-emerald-800 text-white text-sm font-bold">Confirm</button>
    </div>
  `);
}

async function saveStaffPayment(staffId) {
  const st = state.staff.find(x => x.id === staffId);
  const month_key = document.getElementById('spMonth').value;
  const amount = Number(document.getElementById('spAmt').value) || 0;
  const payment_mode = document.getElementById('spMode').value;
  const ref_number = document.getElementById('spRef').value.trim();
  const note = document.getElementById('spNote').value.trim();
  if (!amount) return;
  if (!(await askConfirm(`Pay ${fmtINR(amount)} salary to ${st.name} for ${monthLabel(month_key)}?`, 'Pay Salary', 'Pay'))) return;

  const { error } = await sb.from('staff_payments').insert({
    staff_id: staffId, month_key, amount, payment_mode, ref_number, note,
    paid_at: new Date().toISOString(),
    created_by_name: currentProfile.full_name, created_by_email: currentProfile.email
  });
  if (error) { showToast(error.message); return; }
  await logAudit('Staff', 'ADD', `Salary ${st.name} (${month_key})`, amount);
  closeModal();
  showToast('Salary saved');
  await loadData();
}

// -------------------- SPECIAL FUNDS (AUTO FLAT DISTRIBUTION) --------------------
function renderFunds() {
  const box = document.getElementById('fundsList');
  if (!state.funds.length) {
    box.innerHTML = `<div class="col-span-full bg-white rounded-xl p-5 text-center text-sm text-slate-400 border border-slate-200">No special funds yet.</div>`;
    return;
  }

  box.innerHTML = state.funds.map(f => {
    const contribs = state.fundContribs.filter(c => c.fund_id === f.id);
    const col = contribs.reduce((a, c) => a + Number(c.amount || 0), 0);
    const pct = f.target_amount > 0 ? Math.min(100, Math.round((col / f.target_amount) * 100)) : 0;
    return `
      <div onclick="openFundPage('${f.id}')" class="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm cursor-pointer hover:border-emerald-300 transition">
        <div class="flex items-center justify-between">
          <div class="font-bold text-base text-slate-900">${esc(f.title)}</div>
          <span class="text-xs font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700">${contribs.length} Paid</span>
        </div>
        ${f.description ? `<div class="text-xs text-slate-500 mt-0.5">${esc(f.description)}</div>` : ''}
        <div class="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden my-2.5">
          <div class="h-full bg-emerald-700 rounded-full" style="width:${pct}%"></div>
        </div>
        <div class="flex justify-between text-xs font-bold">
          <span class="text-emerald-800">${fmtINR(col)}</span>
          <span class="text-slate-400">Target ${fmtINR(f.target_amount)} (${fmtINR(f.per_flat_amount)}/flat)</span>
        </div>
      </div>`;
  }).join('');
}

function openCreateFundModal() {
  const activeCount = Math.max(1, state.residents.filter(r => !r.is_cut).length);
  const defTarget = 24000;
  const defPerFlat = Math.ceil(defTarget / activeCount);

  openModal(`
    <h3 class="font-bold text-lg">New Special Fund</h3>
    <div class="space-y-2.5 mt-3 text-sm">
      <div><label class="text-xs text-slate-500">Title</label><input id="fTitle" type="text" placeholder="Main Gate / Boring Work" class="w-full h-10 px-2.5 rounded-lg border border-slate-200 mt-0.5"></div>
      <div class="grid grid-cols-2 gap-2">
        <div>
          <label class="text-xs text-slate-500">Target Amount (₹)</label>
          <input id="fTarget" type="number" value="${defTarget}" oninput="syncFundFromTarget(${activeCount})" class="w-full h-10 px-2.5 rounded-lg border border-slate-200 font-bold mt-0.5">
        </div>
        <div>
          <label class="text-xs text-slate-500">Per Flat (Auto)</label>
          <input id="fPerFlat" type="number" value="${defPerFlat}" oninput="syncFundFromPerFlat(${activeCount})" class="w-full h-10 px-2.5 rounded-lg border border-slate-200 font-bold bg-emerald-50 mt-0.5">
        </div>
      </div>
      <div id="fSplitInfo" class="text-xs text-emerald-800 font-medium bg-emerald-50 px-3 py-1.5 rounded-lg">
        Auto-split across ${activeCount} active flats = ${fmtINR(defPerFlat)} / flat
      </div>
      <div><label class="text-xs text-slate-500">Note</label><input id="fDesc" type="text" placeholder="Optional" class="w-full h-10 px-2.5 rounded-lg border border-slate-200 mt-0.5"></div>
    </div>
    <div class="grid grid-cols-2 gap-2 mt-4">
      <button onclick="closeModal()" class="h-10 rounded-xl bg-slate-100 text-slate-700 text-sm font-bold">Cancel</button>
      <button onclick="saveNewFund()" class="h-10 rounded-xl bg-emerald-800 text-white text-sm font-bold">Create</button>
    </div>
  `);
}

function syncFundFromTarget(cnt) {
  const t = Number(document.getElementById('fTarget').value) || 0;
  const pf = Math.ceil(t / cnt);
  document.getElementById('fPerFlat').value = pf;
  document.getElementById('fSplitInfo').textContent = `Auto-split across ${cnt} active flats = ${fmtINR(pf)} / flat`;
}

function syncFundFromPerFlat(cnt) {
  const pf = Number(document.getElementById('fPerFlat').value) || 0;
  const t = pf * cnt;
  document.getElementById('fTarget').value = t;
  document.getElementById('fSplitInfo').textContent = `${cnt} active flats × ${fmtINR(pf)} = ${fmtINR(t)}`;
}

async function saveNewFund() {
  const title = document.getElementById('fTitle').value.trim();
  const target_amount = Number(document.getElementById('fTarget').value) || 0;
  const per_flat_amount = Number(document.getElementById('fPerFlat').value) || 0;
  const description = document.getElementById('fDesc').value.trim();
  if (!title) { showToast('Enter title'); return; }
  const { error } = await sb.from('special_funds').insert({
    title, target_amount, per_flat_amount, description,
    created_by_name: currentProfile.full_name, created_by_email: currentProfile.email
  });
  if (error) { showToast(error.message); return; }
  await logAudit('Fund', 'ADD', `Fund: ${title}`, target_amount);
  closeModal();
  showToast('Fund created');
  await loadData();
}



function openEditFundModal(fundId) {
  if (!canEdit()) return;
  const f = state.funds.find(x => x.id === fundId);
  if (!f) return;
  const activeCount = Math.max(1, state.residents.filter(r => !r.is_cut).length);

  openModal(`
    <h3 class="font-bold text-lg">Edit Fund</h3>
    <div class="space-y-2.5 mt-3 text-sm">
      <div><label class="text-xs text-slate-500">Title</label><input id="efTitle" type="text" value="${esc(f.title)}" class="w-full h-10 px-3 rounded-xl border border-slate-200 mt-0.5"></div>
      <div class="grid grid-cols-2 gap-2">
        <div>
          <label class="text-xs text-slate-500">Target (₹)</label>
          <input id="efTarget" type="number" value="${f.target_amount}" oninput="syncEditFundTarget(${activeCount})" class="w-full h-10 px-3 rounded-xl border border-slate-200 font-bold mt-0.5">
        </div>
        <div>
          <label class="text-xs text-slate-500">Per Flat (₹)</label>
          <input id="efPerFlat" type="number" value="${f.per_flat_amount}" oninput="syncEditFundPerFlat(${activeCount})" class="w-full h-10 px-3 rounded-xl border border-slate-200 font-bold bg-emerald-50 mt-0.5">
        </div>
      </div>
      <div>
        <label class="text-xs text-slate-500">Status</label>
        <select id="efStatus" class="w-full h-10 px-2.5 rounded-xl border border-slate-200 font-bold bg-white mt-0.5">
          <option value="active" ${f.status === 'active' ? 'selected' : ''}>Active</option>
          <option value="closed" ${f.status === 'closed' ? 'selected' : ''}>Closed</option>
        </select>
      </div>
      <div><label class="text-xs text-slate-500">Note / Description</label><input id="efDesc" type="text" value="${esc(f.description || '')}" class="w-full h-10 px-3 rounded-xl border border-slate-200 mt-0.5"></div>
    </div>
    <div class="grid grid-cols-2 gap-2 mt-4">
      <button onclick="closeModal()" class="h-10 rounded-xl bg-slate-100 text-slate-700 text-sm font-bold">Cancel</button>
      <button onclick="saveEditedFund('${f.id}')" class="h-10 rounded-xl bg-emerald-800 text-white text-sm font-bold">Save</button>
    </div>
  `);
}

function syncEditFundTarget(cnt) {
  const t = Number(document.getElementById('efTarget').value) || 0;
  document.getElementById('efPerFlat').value = Math.ceil(t / cnt);
}
function syncEditFundPerFlat(cnt) {
  const pf = Number(document.getElementById('efPerFlat').value) || 0;
  document.getElementById('efTarget').value = pf * cnt;
}

async function saveEditedFund(fundId) {
  const title = document.getElementById('efTitle').value.trim();
  const target_amount = Number(document.getElementById('efTarget').value) || 0;
  const per_flat_amount = Number(document.getElementById('efPerFlat').value) || 0;
  const status = document.getElementById('efStatus').value;
  const description = document.getElementById('efDesc').value.trim();
  if (!title) { showToast('Enter title'); return; }
  if (!(await askConfirm(`Update "${title}"?`, 'Update Fund', 'Save'))) return;

  const { error } = await sb.from('special_funds').update({
    title, target_amount, per_flat_amount, status, description
  }).eq('id', fundId);
  if (error) { showToast(error.message); return; }
  await logAudit('Fund', 'UPDATE', `Updated fund: ${title}`, target_amount);
  closeModal();
  showToast('Fund updated');
  await loadData();
}

function openFundPage(fundId) {
  ui.activeFundId = fundId;
  window.history.pushState({ view: 'fund-detail', fundId }, '', '/funds/' + fundId);
  navigate('fund-detail', false);
}

function renderFundDetailPage() {
  const f = state.funds.find(x => x.id === ui.activeFundId);
  const hdr = document.getElementById('fundDetailHeader');
  const listWrap = document.getElementById('fundDetailList');
  if (!f) {
    hdr.innerHTML = `<div class="text-sm text-slate-500">Fund not found.</div>`;
    listWrap.innerHTML = '';
    return;
  }

  const cMap = {};
  state.fundContribs.filter(c => c.fund_id === f.id).forEach(c => { cMap[c.resident_id] = c; });
  const activeRes = state.residents.filter(r => !r.is_cut);
  const paidCount = activeRes.filter(r => cMap[r.id]).length;
  const col = state.fundContribs.filter(c => c.fund_id === f.id).reduce((a, c) => a + Number(c.amount || 0), 0);
  const pct = f.target_amount > 0 ? Math.min(100, Math.round((col / f.target_amount) * 100)) : 0;

  hdr.innerHTML = `
    <div class="flex items-center justify-between gap-2">
      <div>
        <div class="font-bold text-lg text-slate-900">${esc(f.title)}</div>
        ${f.description ? `<div class="text-xs text-slate-500 mt-0.5">${esc(f.description)}</div>` : ''}
      </div>
      <span class="text-xs font-bold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 shrink-0">${paidCount}/${activeRes.length} Paid</span>
    </div>
    <div class="w-full h-2 bg-slate-100 rounded-full overflow-hidden my-3">
      <div class="h-full bg-emerald-700 rounded-full" style="width:${pct}%"></div>
    </div>
    <div class="flex justify-between text-xs font-bold">
      <span class="text-emerald-800">Collected: ${fmtINR(col)}</span>
      <span class="text-slate-500">Target: ${fmtINR(f.target_amount)} (${fmtINR(f.per_flat_amount)}/flat)</span>
    </div>`;

  listWrap.innerHTML = `
    <table class="w-full text-left text-sm">
      <thead class="bg-slate-900 text-white text-xs">
        <tr>
          <th class="px-3 py-2.5">Flat</th>
          <th class="px-3 py-2.5">Resident</th>
          <th class="px-3 py-2.5">Note</th>
          <th class="px-3 py-2.5 text-right">Status</th>
        </tr>
      </thead>
      <tbody class="divide-y divide-slate-100">
        ${activeRes.map(r => {
          const c = cMap[r.id];
          return `
            <tr onclick="${canEdit() ? `openFundContribModal('${f.id}','${r.id}',${f.per_flat_amount})` : ''}" class="${c ? 'bg-emerald-50/40' : 'hover:bg-slate-50'} cursor-pointer">
              <td class="px-3 py-2.5 font-bold whitespace-nowrap"><span class="px-1.5 py-0.5 rounded text-xs ${r.wing === 'A' ? 'bg-emerald-100 text-emerald-900' : 'bg-amber-100 text-amber-900'}">${esc(r.wing)}-${esc(r.room)}</span></td>
              <td class="px-3 py-2.5 text-xs font-medium text-slate-800">${esc(r.name)}</td>
              <td class="px-3 py-2.5 text-xs font-medium text-slate-600">${c && c.note ? esc(c.note) : '<span class="text-slate-300">-</span>'}</td>
              <td class="px-3 py-2.5 text-right whitespace-nowrap text-xs font-bold ${c ? 'text-emerald-700' : 'text-red-600'}">${c ? fmtINR(c.amount) + ' ✓' : 'Due'}</td>
            </tr>`;
        }).join('')}
      </tbody>
    </table>`;
}

function exportFundReport(fundId, format) {
  const f = state.funds.find(x => x.id === fundId);
  if (!f) return;
  const bName = (state.settings.building_name || 'Chamundai Building').trim();
  const cMap = {};
  state.fundContribs.filter(c => c.fund_id === f.id).forEach(c => { cMap[c.resident_id] = c; });
  const activeRes = state.residents.filter(r => !r.is_cut);
  const paidCnt = activeRes.filter(r => cMap[r.id]).length;
  const col = state.fundContribs.filter(c => c.fund_id === f.id).reduce((a, c) => a + Number(c.amount || 0), 0);
  const dueAmt = Math.max(0, Number(f.target_amount || 0) - col);
  const todayStr = fmtDate(new Date().toISOString());

  if (format === 'IMG') {
    const canvas = document.createElement('canvas');
    canvas.width = 1240; canvas.height = 1754;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, 1240, 1754);

    // Header banner
    ctx.fillStyle = '#065f46'; ctx.fillRect(0, 0, 1240, 160);
    ctx.fillStyle = '#a7f3d0'; ctx.textAlign = 'center';
    ctx.font = '700 18px Roboto, Arial, sans-serif';
    ctx.fillText(`${bName.toUpperCase()}  •  ${todayStr}`, 620, 46);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 36px Roboto, Arial, sans-serif';
    ctx.fillText(f.title, 620, 94);
    ctx.font = '700 20px Roboto, Arial, sans-serif';
    ctx.fillText(`Paid: ${paidCnt}/${activeRes.length} Flats   |   Collected: Rs. ${col.toLocaleString('en-IN')}   |   Due: Rs. ${dueAmt.toLocaleString('en-IN')}`, 620, 134);

    const rowH = Math.max(24, Math.min(31, Math.floor(1500 / Math.max(activeRes.length + 1, 1))));
    let y = 188;
    ctx.fillStyle = '#0f172a'; ctx.fillRect(46, y, 1148, 38);
    ctx.fillStyle = '#ffffff'; ctx.font = '700 17px Roboto, Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Flat', 64, y + 25);
    ctx.fillText('Resident', 175, y + 25);
    ctx.fillText('Note', 670, y + 25);
    ctx.textAlign = 'right';
    ctx.fillText('Status', 1176, y + 25);
    y += 38;

    activeRes.forEach((r, idx) => {
      const c = cMap[r.id];
      ctx.fillStyle = c ? '#ecfdf5' : (idx % 2 ? '#f8fafc' : '#ffffff');
      ctx.fillRect(46, y, 1148, rowH);
      ctx.strokeStyle = '#e2e8f0'; ctx.strokeRect(46, y, 1148, rowH);
      ctx.fillStyle = '#0f172a'; ctx.font = '700 15px Roboto, Arial, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`${r.wing}-${r.room}`, 64, y + rowH * 0.66);
      ctx.font = '500 15px Roboto, Arial, sans-serif';
      ctx.fillText(r.name.slice(0, 34), 175, y + rowH * 0.66);
      ctx.fillStyle = '#475569';
      ctx.fillText((c?.note || '-').slice(0, 26), 670, y + rowH * 0.66);
      ctx.textAlign = 'right';
      ctx.font = '700 15px Roboto, Arial, sans-serif';
      ctx.fillStyle = c ? '#047857' : '#dc2626';
      ctx.fillText(c ? `PAID Rs.${c.amount}` : `DUE Rs.${f.per_flat_amount}`, 1176, y + rowH * 0.66);
      y += rowH;
    });

    canvas.toBlob(blob => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `${f.title.replace(/\s+/g, '_')}.png`;
      a.click();
      showToast('Fund image downloaded');
    }, 'image/png');
    return;
  }

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  doc.setFillColor(6, 95, 70); doc.rect(0, 0, 210, 28, 'F');
  doc.setTextColor(209, 250, 229); doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5);
  doc.text(`${bName.toUpperCase()}  •  ${todayStr}`, 105, 8, { align: 'center' });
  doc.setTextColor(255, 255, 255); doc.setFontSize(14);
  doc.text(f.title, 105, 16, { align: 'center' });
  doc.setFontSize(9);
  doc.text(`Paid: ${paidCnt}/${activeRes.length} Flats  |  Collected: Rs. ${col.toLocaleString('en-IN')}  |  Due: Rs. ${dueAmt.toLocaleString('en-IN')}`, 105, 23, { align: 'center' });

  doc.autoTable({
    startY: 33,
    head: [['#', 'Flat', 'Resident', 'Note', 'Status']],
    body: activeRes.map((r, i) => {
      const c = cMap[r.id];
      return [i + 1, `${r.wing}-${r.room}`, r.name, c?.note || '-', c ? `PAID Rs.${c.amount}` : `DUE Rs.${f.per_flat_amount}`];
    }),
    theme: 'grid',
    headStyles: { fillColor: [15, 23, 42], fontSize: 8.5 },
    styles: { fontSize: 8.2, cellPadding: 2.2 },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 4) {
        data.cell.styles.fontStyle = 'bold';
        data.cell.styles.textColor = String(data.cell.raw).startsWith('PAID') ? [4, 120, 87] : [220, 38, 38];
      }
    }
  });
  doc.save(`${f.title.replace(/\s+/g, '_')}.pdf`);
  showToast('Fund PDF downloaded');
}

function exportExpenseReport(format, customMk = null) {
  const mk = customMk || document.getElementById('expMonthPicker')?.value || currentMonthKey();
  const list = state.expenses.filter(e => e.month_key === mk);
  const total = list.reduce((a, e) => a + Number(e.amount || 0), 0);
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  doc.setFillColor(15, 23, 42); doc.rect(0, 0, 210, 24, 'F');
  doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'bold'); doc.setFontSize(14);
  doc.text(`Expenses — ${monthLabel(mk)}`, 105, 10, { align: 'center' });
  doc.setFontSize(9);
  doc.text(`Total Expenses: Rs. ${total.toLocaleString('en-IN')} (${list.length} entries)`, 105, 18, { align: 'center' });
  doc.autoTable({
    startY: 30,
    head: [['#', 'Date', 'Expense', 'Type', 'Mode', 'Amount']],
    body: list.map((e, i) => [i + 1, fmtDate(e.expense_date), e.title, normalizeExpType(e.category), e.payment_mode, `Rs.${e.amount}`]),
    theme: 'grid',
    headStyles: { fillColor: [15, 23, 42], fontSize: 9 },
    styles: { fontSize: 8.5, cellPadding: 2.5 }
  });
  doc.save(`Expenses_${mk}.pdf`);
  showToast('Expense PDF downloaded');
}

function openFundDetail(fundId) {
  const f = state.funds.find(x => x.id === fundId);
  if (!f) return;
  const cMap = {};
  state.fundContribs.filter(c => c.fund_id === fundId).forEach(c => { cMap[c.resident_id] = c; });
  const activeRes = state.residents.filter(r => !r.is_cut);

  openModal(`
    <h3 class="font-bold text-lg">${esc(f.title)}</h3>
    <div class="text-xs text-slate-500 mb-2.5">Per Flat: ${fmtINR(f.per_flat_amount)}</div>
    <div class="space-y-1.5 max-h-80 overflow-y-auto">
      ${activeRes.map(r => {
        const c = cMap[r.id];
        return `
          <div onclick="${canEdit() ? `openFundContribModal('${f.id}','${r.id}',${f.per_flat_amount})` : ''}" class="p-2.5 rounded-xl border ${c ? 'bg-emerald-50 border-emerald-200' : 'bg-white border-slate-200'} flex items-center justify-between text-xs cursor-pointer">
            <div><span class="font-bold">${esc(r.wing)}-${esc(r.room)}</span> ${esc(r.name)}</div>
            <span class="font-bold ${c ? 'text-emerald-700' : 'text-red-600'}">${c ? fmtINR(c.amount) + ' ✓' : 'Pending'}</span>
          </div>`;
      }).join('')}
    </div>
    <button onclick="closeModal()" class="mt-3 w-full h-10 rounded-xl bg-slate-900 text-white text-sm font-bold">Close</button>
  `);
}

async function openFundContribModal(fundId, resId, defAmt) {
  const f = state.funds.find(x => x.id === fundId);
  const r = state.residents.find(x => x.id === resId);
  const ex = state.fundContribs.find(c => c.fund_id === fundId && c.resident_id === resId);

  openModal(`
    <div class="text-xs font-bold text-emerald-700">${esc(f.title)}</div>
    <h3 class="font-bold text-lg text-slate-900">${esc(r.wing)}-${esc(r.room)} • ${esc(r.name)}</h3>
    <div class="space-y-2.5 mt-3 text-sm">
      <div>
        <label class="text-xs text-slate-500">Amount (₹)</label>
        <input id="fcAmt" type="number" value="${ex ? ex.amount : defAmt}" class="w-full h-10 px-3 rounded-xl border border-slate-200 font-bold mt-0.5">
      </div>
      <div>
        <label class="text-xs text-slate-500">Note</label>
        <input id="fcNote" type="text" value="${esc(ex?.note || '')}" placeholder="Optional note" class="w-full h-10 px-3 rounded-xl border border-slate-200 mt-0.5">
      </div>
      <div>
        <label class="text-xs text-slate-500">UTR / Ref (Optional)</label>
        <input id="fcUtr" type="text" value="${esc(ex?.utr_number || '')}" placeholder="Transaction ID" class="w-full h-10 px-3 rounded-xl border border-slate-200 mt-0.5">
      </div>
    </div>
    <div class="grid grid-cols-2 gap-2 mt-4">
      <button onclick="closeModal()" class="h-10 rounded-xl bg-slate-100 text-slate-700 text-sm font-bold">Cancel</button>
      ${ex
        ? `<button onclick="updateFundContrib('${ex.id}','${fundId}','${esc(r.wing)}-${esc(r.room)}','${esc(f.title)}')" class="h-10 rounded-xl bg-emerald-800 text-white text-sm font-bold">Update</button>`
        : `<button onclick="saveFundContrib('${fundId}','${resId}')" class="h-10 rounded-xl bg-emerald-800 text-white text-sm font-bold">Save Paid</button>`}
    </div>
  `);
}


async function updateFundContrib(contribId, fundId, flatLabel, fundTitle) {
  const amount = Number(document.getElementById('fcAmt').value) || 0;
  const note = (document.getElementById('fcNote')?.value || '').trim();
  const utr_number = document.getElementById('fcUtr').value.trim();
  if (!amount) return;
  if (!(await askConfirm(`Update ${flatLabel} in ${fundTitle} to ${fmtINR(amount)}?`, 'Update', 'Update'))) return;
  const { error } = await sb.from('fund_contributions').update({ amount, note, utr_number }).eq('id', contribId);
  if (error) { showToast(error.message); return; }
  await logAudit('Fund', 'UPDATE', `${fundTitle}: ${flatLabel}`, amount);
  closeModal();
  showToast('Updated');
  await loadData();
}

async function saveFundContrib(fundId, resId) {
  const f = state.funds.find(x => x.id === fundId);
  const r = state.residents.find(x => x.id === resId);
  const amount = Number(document.getElementById('fcAmt').value) || 0;
  const note = (document.getElementById('fcNote')?.value || '').trim();
  const utr_number = document.getElementById('fcUtr').value.trim();
  if (!amount) return;
  if (!(await askConfirm(`Mark ${r.wing}-${r.room} (${r.name}) paid ${fmtINR(amount)}?`, 'Save Payment', 'Save'))) return;

  const { error } = await sb.from('fund_contributions').insert({
    fund_id: fundId, resident_id: resId, amount, payment_mode: 'UPI', utr_number, note,
    paid_at: new Date().toISOString(),
    created_by_name: currentProfile.full_name, created_by_email: currentProfile.email
  });
  if (error) { showToast(error.message); return; }
  await logAudit('Fund', 'ADD', `${f.title}: ${r.wing}-${r.room}`, amount);
  closeModal();
  showToast('Saved');
  await loadData();
}

// -------------------- REPORTS & AUTOMATED GMAIL + PDF --------------------
function getAllEmailPool() {
  const pool = new Map();
  pool.set(currentProfile.email, `${currentProfile.full_name} (Me)`);
  state.allowedUsers.filter(u => u.active).forEach(u => {
    if (!pool.has(u.email.toLowerCase())) pool.set(u.email.toLowerCase(), u.full_name || u.email);
  });
  state.residents.filter(r => r.email).forEach(r => {
    if (!pool.has(r.email.toLowerCase())) pool.set(r.email.toLowerCase(), `${r.wing}-${r.room} ${r.name}`);
  });
  getExtraBccList().forEach(em => {
    if (!pool.has(em.toLowerCase())) pool.set(em.toLowerCase(), em);
  });
  return pool;
}

let _recipientsAutoInit = false;

function renderReceiptResidentDropdown() {
  const sel = document.getElementById('repReceiptResident');
  if (!sel) return;
  const mk = document.getElementById('repMonthPicker')?.value || currentMonthKey();
  const paidIds = new Set(state.payments.filter(p => p.month_key === mk).map(p => p.resident_id));
  const paidList = state.residents.filter(r => !r.is_cut && paidIds.has(r.id));
  if (!paidList.length) {
    sel.innerHTML = `<option value="">No paid flats in ${monthLabel(mk)}</option>`;
  } else {
    sel.innerHTML = paidList.map(r => `<option value="${r.id}">${esc(r.wing)}-${esc(r.room)} • ${esc(r.name)}${r.email ? '' : ' (no email)'}</option>`).join('');
  }
}

function downloadSelectedReceipt() {
  const resId = document.getElementById('repReceiptResident')?.value;
  const mk = document.getElementById('repMonthPicker')?.value || currentMonthKey();
  if (!resId) { showToast('No paid resident selected'); return; }
  downloadReceiptPdf(resId, mk);
}

function mailSelectedReceipt() {
  const resId = document.getElementById('repReceiptResident')?.value;
  const mk = document.getElementById('repMonthPicker')?.value || currentMonthKey();
  if (!resId) { showToast('No paid resident selected'); return; }
  mailReceiptPdf(resId, mk);
}

function renderReportsPage() {
  renderReceiptResidentDropdown();
  const box = document.getElementById('reportFundsList');
  if (!box) return;
  if (!state.funds.length) {
    box.innerHTML = `<div class="py-2 text-xs text-slate-400">No special funds yet.</div>`;
    return;
  }
  box.innerHTML = state.funds.map(f => {
    const col = state.fundContribs.filter(c => c.fund_id === f.id).reduce((a, c) => a + Number(c.amount || 0), 0);
    return `
      <div class="flex items-center justify-between py-2.5 gap-2">
        <div onclick="openFundPage('${f.id}')" class="cursor-pointer min-w-0">
          <div class="font-bold text-slate-900 truncate">${esc(f.title)}</div>
          <div class="text-[11px] text-emerald-700 font-medium">${fmtINR(col)} / ${fmtINR(f.target_amount)}</div>
        </div>
        <div class="flex gap-1.5 shrink-0">
          <button onclick="exportFundReport('${f.id}','PDF')" class="px-3 py-1.5 rounded-xl bg-emerald-800 text-white text-xs font-bold">PDF</button>
          <button onclick="exportFundReport('${f.id}','IMG')" class="px-3 py-1.5 rounded-xl bg-slate-100 text-slate-800 text-xs font-bold">Image</button>
        </div>
      </div>`;
  }).join('');
}

function renderMailPage() {
  const toInput = document.getElementById('emailToField');
  if (toInput && !toInput.value) {
    toInput.value = localStorage.getItem('chamundai_society_to_email') || currentProfile.email;
  }

  const pool = getAllEmailPool();
  if (!_recipientsAutoInit) {
    ui.selectedEmailRecipients.clear();
    for (const em of pool.keys()) ui.selectedEmailRecipients.add(em);
    _recipientsAutoInit = true;
  }

  const bccLbl = document.getElementById('bccCountLabel');
  if (bccLbl) bccLbl.textContent = `${ui.selectedEmailRecipients.size} selected`;

  document.getElementById('emailRecipientChips').innerHTML = [...pool.entries()].map(([em, label]) => {
    const sel = ui.selectedEmailRecipients.has(em);
    return `
      <button onclick="toggleRecipient('${esc(em)}')" class="px-2.5 py-1 rounded-full text-xs font-bold border transition ${sel ? 'bg-emerald-800 text-white border-emerald-800' : 'bg-white text-slate-700 border-slate-200'}">
        ${sel ? '✓ ' : ''}${esc(label)}
      </button>`;
  }).join('');
  refreshEmailDraft();
}

function selectAllRecipients(all) {
  ui.selectedEmailRecipients.clear();
  if (all) {
    for (const em of getAllEmailPool().keys()) ui.selectedEmailRecipients.add(em);
  }
  renderMailPage();
}

function toggleRecipient(em) {
  if (ui.selectedEmailRecipients.has(em)) ui.selectedEmailRecipients.delete(em);
  else ui.selectedEmailRecipients.add(em);
  renderMailPage();
}

function refreshEmailDraft() {
  renderReceiptResidentDropdown();
  const mk = (ui.view === 'mail' ? document.getElementById('mailMonthPicker')?.value : document.getElementById('repMonthPicker')?.value) || currentMonthKey();
  const rate = Number(state.settings.monthly_rate) || 1500;
  const activeRes = state.residents.filter(r => !r.is_cut);
  const pays = state.payments.filter(p => p.month_key === mk);
  const maintIn = pays.reduce((a, p) => a + Number(p.amount || 0), 0);
  const expOut = state.expenses.filter(e => e.month_key === mk).reduce((a, e) => a + Number(e.amount || 0), 0)
    + state.staffPayments.filter(s => s.month_key === mk).reduce((a, s) => a + Number(s.amount || 0), 0);

  document.getElementById('emailSubject').value = `Chamundai Building — Monthly Report (${monthLabel(mk)})`;
  document.getElementById('emailBody').value =
`Dear Resident,

Monthly financial summary for Chamundai Building (${monthLabel(mk)}):

• Maintenance Collected: ${fmtINR(maintIn)} (${pays.length}/${activeRes.length} Flats Paid)
• Special Funds Received: ${fmtINR(state.fundContribs.filter(c => fundContribMonthKey(c) === mk).reduce((a, c) => a + Number(c.amount || 0), 0))}
• Pending Maintenance: ${fmtINR((activeRes.length - pays.length) * rate)}
• Total Expenses & Salaries: ${fmtINR(expOut)}
• Month Net: ${fmtINR(maintIn + state.fundContribs.filter(c => fundContribMonthKey(c) === mk).reduce((a, c) => a + Number(c.amount || 0), 0) - expOut)}

Detailed PDF report is attached.

Regards,
Chamundai Building Society Committee`;
}

function toBase64Url(str) {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function getExtraBccList() {
  try {
    const s = JSON.parse(localStorage.getItem('chamundai_extra_bcc') || '[]');
    return Array.isArray(s) ? s : [];
  } catch { return []; }
}

function addExtraBccEmail() {
  const inp = document.getElementById('extraBccInput');
  const em = (inp?.value || '').trim().toLowerCase();
  if (!em || !em.includes('@')) { showToast('Enter a valid email'); return; }
  const extras = getExtraBccList();
  if (!extras.includes(em)) {
    extras.push(em);
    localStorage.setItem('chamundai_extra_bcc', JSON.stringify(extras));
  }
  ui.selectedEmailRecipients.add(em);
  inp.value = '';
  renderMailPage();
  showToast('Email added to BCC');
}

function getEffectiveBccList() {
  const toEmail = (document.getElementById('emailToField')?.value || '').trim().toLowerCase();
  const allSel = [...ui.selectedEmailRecipients].map(e => e.trim()).filter(Boolean);
  // Only filter out toEmail if there are other recipients; otherwise keep it so BCC isn't blank
  const filtered = allSel.filter(e => e.toLowerCase() !== toEmail);
  return filtered.length ? filtered : allSel;
}

async function copyBccEmails() {
  const list = getEffectiveBccList();
  if (!list.length) { showToast('No BCC emails selected'); return; }
  try {
    await navigator.clipboard.writeText(list.join(', '));
    showToast(`Copied ${list.length} BCC email(s)`);
  } catch {
    showToast(list.join(', '));
  }
}

async function openGmailWithPdf() {
  const toEmail = (document.getElementById('emailToField')?.value || currentProfile.email).trim();
  if (toEmail) localStorage.setItem('chamundai_society_to_email', toEmail);

  const bccList = getEffectiveBccList();
  const bccStr = bccList.join(',');
  const mk = (ui.view === 'mail' ? document.getElementById('mailMonthPicker')?.value : document.getElementById('repMonthPicker')?.value) || currentMonthKey();
  const { doc, filename } = buildPdfDoc('TOTAL', mk);
  const subjectText = document.getElementById('emailSubject').value.trim();
  const bodyText = document.getElementById('emailBody').value.trim();

  // 1. Direct PDF download (Modern Emerald)
  doc.save(filename);

  // 2. Auto-copy BCC list as backup in case mobile Gmail strips BCC
  if (bccStr && navigator.clipboard) {
    navigator.clipboard.writeText(bccList.join(', ')).catch(() => {});
  }

  await logAudit('Settings', 'ADD', `Mail + PDF (${mk}) to ${bccList.length} BCC`, null);
  showToast(bccList.length ? 'PDF downloaded & BCC copied — attach PDF in Gmail' : 'PDF downloaded — attach in Gmail');

  const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

  // 3. Open Gmail with To, BCC, Subject & Body
  if (isMobile) {
    const params = [];
    if (bccStr) params.push(`bcc=${encodeURIComponent(bccStr)}`);
    params.push(`subject=${encodeURIComponent(subjectText)}`);
    params.push(`body=${encodeURIComponent(bodyText)}`);
    window.location.href = `mailto:${encodeURIComponent(toEmail)}?${params.join('&')}`;
  } else {
    const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(toEmail)}&bcc=${encodeURIComponent(bccStr)}&su=${encodeURIComponent(subjectText)}&body=${encodeURIComponent(bodyText)}`;
    window.open(gmailUrl, '_blank', 'noopener');
  }
}

// -------------------- ANALYSIS --------------------
function renderAnalysis() {
  const mk = document.getElementById('anMonthPicker').value || currentMonthKey();
  const mMaint = state.payments.filter(p => p.month_key === mk).reduce((a, p) => a + Number(p.amount || 0), 0);
  const mFund = state.fundContribs.filter(c => fundContribMonthKey(c) === mk).reduce((a, c) => a + Number(c.amount || 0), 0);
  const mIn = mMaint + mFund;
  const mReg = state.expenses.filter(e => e.month_key === mk && normalizeExpType(e.category) === 'Regular').reduce((a, e) => a + Number(e.amount || 0), 0);
  const mIrreg = state.expenses.filter(e => e.month_key === mk && normalizeExpType(e.category) === 'Irregular').reduce((a, e) => a + Number(e.amount || 0), 0);
  const mSal = state.staffPayments.filter(s => s.month_key === mk).reduce((a, s) => a + Number(s.amount || 0), 0);
  const mNet = mIn - (mReg + mIrreg + mSal);

  document.getElementById('anMonthBox').innerHTML = `
    <div class="p-2.5 rounded-xl bg-emerald-50"><div class="text-xs text-slate-500">Maintenance</div><div class="font-bold text-base text-emerald-800">${fmtINR(mMaint)}</div></div>
    <div class="p-2.5 rounded-xl bg-green-50"><div class="text-xs text-slate-500">Special Funds</div><div class="font-bold text-base text-green-700">${fmtINR(mFund)}</div></div>
    <div class="p-2.5 rounded-xl bg-amber-50"><div class="text-xs text-slate-500">Staff Salary</div><div class="font-bold text-base text-amber-800">${fmtINR(mSal)}</div></div>
    <div class="p-2.5 rounded-xl bg-slate-100"><div class="text-xs text-slate-500">Expenses</div><div class="font-bold text-base text-red-700">${fmtINR(mReg + mIrreg)}</div></div>
    <div class="col-span-2 p-2.5 rounded-xl bg-slate-900 text-white flex justify-between font-bold">
      <span>Net</span><span>${mNet >= 0 ? '+' : ''}${fmtINR(mNet)}</span>
    </div>`;

  const fyStart = Number(document.getElementById('fySelect').value);
  const months = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(fyStart, 3 + i, 1);
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
  });

  let fyIn = 0, fyOut = 0;
  const rows = months.map(m => {
    const incMaint = state.payments.filter(p => p.month_key === m).reduce((a, p) => a + Number(p.amount || 0), 0);
    const incFund = state.fundContribs.filter(c => fundContribMonthKey(c) === m).reduce((a, c) => a + Number(c.amount || 0), 0);
    const inc = incMaint + incFund;
    const out = state.expenses.filter(e => e.month_key === m).reduce((a, e) => a + Number(e.amount || 0), 0)
      + state.staffPayments.filter(s => s.month_key === m).reduce((a, s) => a + Number(s.amount || 0), 0);
    fyIn += inc; fyOut += out;
    if (!inc && !out) return '';
    return `<tr class="border-b border-slate-100"><td class="py-1.5 font-medium">${monthLabel(m)}</td><td class="py-1.5 text-right text-emerald-700 font-bold">${fmtINR(inc)}</td><td class="py-1.5 text-right text-red-600 font-bold">${fmtINR(out)}</td><td class="py-1.5 text-right font-bold">${fmtINR(inc - out)}</td></tr>`;
  }).join('');

  document.getElementById('fySummaryBox').innerHTML = `
    <div class="p-3 rounded-2xl bg-white border border-slate-200/80 shadow-sm"><div class="text-xs text-slate-500">FY In</div><div class="font-bold text-base text-emerald-800 mt-0.5">${fmtINR(fyIn)}</div></div>
    <div class="p-3 rounded-2xl bg-white border border-slate-200/80 shadow-sm"><div class="text-xs text-slate-500">FY Out</div><div class="font-bold text-base text-red-600 mt-0.5">${fmtINR(fyOut)}</div></div>
    <div class="p-3 rounded-2xl bg-white border border-slate-200/80 shadow-sm"><div class="text-xs text-slate-500">FY Net</div><div class="font-bold text-base text-slate-900 mt-0.5">${fmtINR(fyIn - fyOut)}</div></div>`;

  document.getElementById('fyTableWrap').innerHTML = rows
    ? `<table class="w-full text-xs mt-1"><thead class="text-slate-400 border-b"><tr><th class="text-left py-1.5">Month</th><th class="text-right">In</th><th class="text-right">Out</th><th class="text-right">Net</th></tr></thead><tbody>${rows}</tbody></table>`
    : `<div class="text-xs text-slate-400 text-center py-4">No data in this FY.</div>`;

  // Render FY Bar Chart
  const fyBarCanvas = document.getElementById('fyBarChart');
  if (fyBarCanvas && window.Chart) {
    if (_fyBarChart) _fyBarChart.destroy();
    _fyBarChart = new Chart(fyBarCanvas, {
      type: 'bar',
      data: {
        labels: months.map(m => monthLabel(m).split(' ')[0]),
        datasets: [
          { label: 'Maint. In', data: months.map(m => state.payments.filter(p => p.month_key === m).reduce((a, p) => a + Number(p.amount || 0), 0)), backgroundColor: '#059669', borderRadius: 5, stack: 'inflow' },
          { label: 'Funds In', data: months.map(m => state.fundContribs.filter(c => fundContribMonthKey(c) === m).reduce((a, c) => a + Number(c.amount || 0), 0)), backgroundColor: '#22c55e', borderRadius: 5, stack: 'inflow' },
          { label: 'Out', data: months.map(m => state.expenses.filter(e => e.month_key === m).reduce((a, e) => a + Number(e.amount || 0), 0) + state.staffPayments.filter(s => s.month_key === m).reduce((a, s) => a + Number(s.amount || 0), 0)), backgroundColor: '#e11d48', borderRadius: 5, stack: 'outflow' }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { position: 'top', align: 'end', labels: { boxWidth: 10, font: { size: 11 } } } },
        scales: { x: { grid: { display: false } }, y: { beginAtZero: true, grid: { color: '#f1f5f9' }, ticks: { font: { size: 10 } } } }
      }
    });
  }

  // Render FY Expense Category Split Doughnut Chart
  const catTotals = {};
  const fySet = new Set(months);
  state.expenses.filter(e => fySet.has(e.month_key)).forEach(e => {
    const k = normalizeExpType(e.category) + ' Exp.'; catTotals[k] = (catTotals[k] || 0) + Number(e.amount || 0);
  });
  const fySalTotal = state.staffPayments.filter(s => fySet.has(s.month_key)).reduce((a, s) => a + Number(s.amount || 0), 0);
  if (fySalTotal > 0) catTotals['Staff Salary'] = fySalTotal;

  const catCanvas = document.getElementById('fyCatChart');
  if (catCanvas && window.Chart) {
    if (_fyCatChart) _fyCatChart.destroy();
    const cLabels = Object.keys(catTotals);
    const cVals = Object.values(catTotals);
    _fyCatChart = new Chart(catCanvas, {
      type: 'doughnut',
      data: {
        labels: cLabels.length ? cLabels : ['No Expenses'],
        datasets: [{
          data: cVals.length ? cVals : [1],
          backgroundColor: cVals.length ? ['#059669', '#0284c7', '#d97706', '#e11d48', '#6366f1', '#64748b'] : ['#e2e8f0'],
          borderWidth: 0
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '64%',
        plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 11 } } } }
      }
    });
  }
}

// -------------------- ACTIVITY --------------------
function setAuditTab(tab) {
  ui.auditTab = tab;
  document.getElementById('btnAuditEntries').className = tab === 'entries' ? 'px-3 py-1.5 bg-slate-900 text-white' : 'px-3 py-1.5 bg-white text-slate-700';
  document.getElementById('btnAuditLogins').className = tab === 'logins' ? 'px-3 py-1.5 bg-slate-900 text-white' : 'px-3 py-1.5 bg-white text-slate-700';
  document.getElementById('auditModFilter').classList.toggle('hidden', tab === 'logins');
  renderAudit();
}

function renderAudit() {
  const box = document.getElementById('auditList');
  const mod = document.getElementById('auditModFilter').value;
  const userF = isAdmin() ? document.getElementById('auditUserFilter').value : currentProfile.email;
  const q = (document.getElementById('auditSearch').value || '').trim().toLowerCase();

  if (ui.auditTab === 'logins') {
    const list = state.loginLogs.filter(l =>
      (userF === 'ALL' || l.user_email.toLowerCase() === userF.toLowerCase()) &&
      (!q || `${l.user_name} ${l.user_email}`.toLowerCase().includes(q))
    );
    box.innerHTML = list.length ? list.map(l => `
      <div class="bg-white rounded-xl px-3 py-2.5 border border-slate-200 flex items-center justify-between text-xs">
        <div class="min-w-0">
          <div class="font-bold text-slate-900 truncate">${esc(l.user_name)}</div>
          <div class="text-[11px] text-slate-400 truncate">${esc(l.user_email)}</div>
        </div>
        <div class="text-[11px] font-bold text-emerald-700 shrink-0">${fmtShortDT(l.logged_in_at)}</div>
      </div>`).join('') : `<div class="bg-white rounded-xl p-5 text-center text-sm text-slate-400">No logins.</div>`;
    return;
  }

  const list = state.auditLogs.filter(a =>
    (mod === 'ALL' || a.module === mod) &&
    (userF === 'ALL' || a.actor_email.toLowerCase() === userF.toLowerCase()) &&
    (!q || `${a.module} ${a.action} ${a.summary} ${a.actor_name}`.toLowerCase().includes(q))
  );

  box.innerHTML = list.length ? list.map(a => `
    <div class="bg-white rounded-xl px-3 py-2.5 border border-slate-200 flex items-center justify-between gap-2 text-xs">
      <div class="min-w-0">
        <div class="font-bold text-slate-900 truncate">
          <span class="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 mr-1">${esc(a.module)}</span>${esc(a.summary)}
        </div>
        <div class="text-[11px] text-slate-400 mt-0.5">${esc(a.actor_name)} • ${esc(a.action)} • ${fmtShortDT(a.created_at)}</div>
      </div>
      ${a.amount ? `<div class="font-bold text-xs text-slate-800 shrink-0">${fmtINR(a.amount)}</div>` : ''}
    </div>`).join('') : `<div class="bg-white rounded-xl p-5 text-center text-sm text-slate-400">No activity.</div>`;
}

// -------------------- USERS --------------------
function renderUsers() {
  const pending = state.allowedUsers.filter(u => !u.active);
  const active = state.allowedUsers.filter(u => u.active);

  document.getElementById('pendingRequestsWrap').classList.toggle('hidden', pending.length === 0);
  document.getElementById('pendingRequestsList').innerHTML = pending.map(u => `
    <div class="bg-white rounded-xl p-3 border border-amber-200 text-xs space-y-2">
      <div><div class="font-bold text-slate-900 text-sm">${esc(u.full_name || u.email)}</div><div class="text-xs text-slate-500">${esc(u.email)}</div></div>
      <div class="grid grid-cols-3 gap-1.5">
        <button onclick="approveUser('${u.id}','${esc(u.email)}','editor')" class="h-8 rounded-lg bg-emerald-800 text-white text-xs font-bold">Allow Editor</button>
        <button onclick="approveUser('${u.id}','${esc(u.email)}','viewer')" class="h-8 rounded-lg bg-slate-800 text-white text-xs font-bold">Allow Viewer</button>
        <button onclick="removeAllowedUser('${u.id}','${esc(u.email)}')" class="h-8 rounded-lg bg-red-50 text-red-600 text-xs font-bold">Reject</button>
      </div>
    </div>`).join('');

  const superAdmin = [...state.allowedUsers]
    .filter(u => u.role === 'admin')
    .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)))[0];

  document.getElementById('usersList').innerHTML = active.map(u => {
    const isPrimary = superAdmin && u.id === superAdmin.id;
    return `
    <div
      oncontextmenu="event.preventDefault(); openEditUserModal('${u.id}');"
      ontouchstart="onUserTouchStart('${u.id}')"
      ontouchend="onUserTouchEnd()"
      ontouchmove="onUserTouchEnd()"
      class="bg-white rounded-xl px-3 py-2.5 border border-slate-200 flex items-center justify-between gap-2 text-xs select-none">
      <div class="min-w-0">
        <div class="font-bold text-slate-900 text-sm truncate">${u.role === 'admin' ? '★ ' : ''}${esc(u.full_name || u.email)}</div>
        <div class="text-xs text-slate-500 truncate">${esc(u.email)}</div>
      </div>
      <div class="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
        <span class="px-2 py-0.5 rounded-full text-[11px] font-bold uppercase bg-emerald-50 text-emerald-800">${esc(u.role === 'editor' ? 'member' : u.role)}</span>
        ${u.role !== 'admin' ? `<button onclick="toggleMailPerm('${u.id}','${esc(u.email)}',${!u.can_send_reports})" class="px-2 py-0.5 rounded-lg text-[11px] font-bold ${u.can_send_reports ? 'bg-emerald-800 text-white' : 'bg-slate-100 text-slate-600'}">Mail: ${u.can_send_reports ? 'ON' : 'OFF'}</button>` : ''}
        <button onclick="openEditUserModal('${u.id}')" class="px-2 py-0.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-[11px]">Edit</button>
        ${!isPrimary && u.email.toLowerCase() !== currentProfile.email ? `<button onclick="removeAllowedUser('${u.id}','${esc(u.email)}')" class="text-red-600 font-bold text-xs pl-0.5">Remove</button>` : ''}
      </div>
    </div>`;
  }).join('');
}

let _userHoldTimer = null;
function onUserTouchStart(id) {
  clearTimeout(_userHoldTimer);
  _userHoldTimer = setTimeout(() => {
    if (isAdmin()) openEditUserModal(id);
  }, 500);
}
function onUserTouchEnd() {
  clearTimeout(_userHoldTimer);
}

function openEditUserModal(id) {
  if (!isAdmin()) return;
  const u = state.allowedUsers.find(x => x.id === id);
  if (!u) return;
  const superAdmin = [...state.allowedUsers]
    .filter(x => x.role === 'admin')
    .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)))[0];
  const isPrimary = superAdmin && u.id === superAdmin.id;

  openModal(`
    <div class="text-xs font-bold text-emerald-700">${isPrimary ? '★ Primary Admin' : 'User Access'}</div>
    <h3 class="font-bold text-lg text-slate-900 mt-0.5">Edit User</h3>
    <div class="text-xs text-slate-500 mb-3 break-all">${esc(u.email)}</div>
    <div class="space-y-2.5 text-sm">
      <div>
        <label class="text-xs text-slate-500">Full Name</label>
        <input id="euName" type="text" value="${esc(u.full_name || '')}" class="w-full h-10 px-3 rounded-xl border border-slate-200 mt-0.5">
      </div>
      <div>
        <label class="text-xs text-slate-500">Role</label>
        ${isPrimary
          ? `<input type="text" value="Admin (Locked)" disabled class="w-full h-10 px-3 rounded-xl border border-slate-200 bg-slate-100 text-slate-500 font-bold mt-0.5">`
          : `<select id="euRole" class="w-full h-10 px-2.5 rounded-xl border border-slate-200 font-bold bg-white mt-0.5">
              <option value="editor" ${u.role === 'editor' ? 'selected' : ''}>Member (Edit)</option>
              <option value="viewer" ${u.role === 'viewer' ? 'selected' : ''}>Viewer (Read Only)</option>
            </select>`}
      </div>
      ${!isPrimary ? `
      <label class="flex items-center gap-2 pt-1 text-sm font-medium text-slate-800">
        <input id="euMail" type="checkbox" ${u.can_send_reports ? 'checked' : ''} class="w-4 h-4 accent-emerald-800"> Allow Report Mail
      </label>` : ''}
    </div>
    <div class="grid grid-cols-2 gap-2 mt-5">
      <button onclick="closeModal()" class="h-10 rounded-xl bg-slate-100 text-slate-700 text-sm font-bold">Cancel</button>
      <button onclick="saveEditedUser('${u.id}', ${isPrimary})" class="h-10 rounded-xl bg-emerald-800 text-white text-sm font-bold">Save</button>
    </div>
  `);
}

async function saveEditedUser(id, isPrimary) {
  if (!isAdmin()) return;
  const u = state.allowedUsers.find(x => x.id === id);
  if (!u) return;
  const full_name = document.getElementById('euName').value.trim() || u.full_name || u.email.split('@')[0];
  const payload = { full_name };
  if (!isPrimary) {
    payload.role = document.getElementById('euRole').value;
    payload.can_send_reports = document.getElementById('euMail').checked;
  }

  if (!(await askConfirm(`Update details for ${u.email}?`, 'Update User', 'Save'))) return;

  let { error } = await sb.from('allowed_users').update(payload).eq('id', id);
  if (error && String(error.message || '').includes('can_send_reports')) {
    delete payload.can_send_reports;
    const retry = await sb.from('allowed_users').update(payload).eq('id', id);
    error = retry.error;
    if (!error) showToast('Updated (run SQL to enable Mail toggle)');
  }
  if (error) { showToast(error.message); return; }
  await logAudit('Access', 'UPDATE', `Updated user ${u.email} (${payload.role || u.role})`, null);
  closeModal();
  showToast('User updated');
  await loadData();
}

async function approveUser(id, email, role) {
  if (!isAdmin()) return;
  const { error } = await sb.from('allowed_users').update({ active: true, role, added_by_email: currentProfile.email }).eq('id', id);
  if (error) { showToast(error.message); return; }
  await logAudit('Access', 'UPDATE', `Approved ${email} (${role})`, null);
  showToast('Approved');
  await loadData();
}

async function toggleMailPerm(id, email, allow) {
  if (!isAdmin()) return;
  const { error } = await sb.from('allowed_users').update({ can_send_reports: allow }).eq('id', id);
  if (error) {
    if (String(error.message || '').includes('can_send_reports')) {
      showToast('Run the SQL query to add can_send_reports column first');
    } else {
      showToast(error.message);
    }
    return;
  }
  await logAudit('Access', 'UPDATE', `Mail permission ${allow ? 'ON' : 'OFF'} for ${email}`, null);
  showToast(allow ? 'Mail access enabled' : 'Mail access disabled');
  await loadData();
}

async function addAllowedUser() {
  if (!isAdmin()) return;
  const email = document.getElementById('newUserEmail').value.trim().toLowerCase();
  const full_name = document.getElementById('newUserName').value.trim();
  const role = document.getElementById('newUserRole').value;
  if (!email) return;
  const { error } = await sb.from('allowed_users').upsert({
    email, full_name: full_name || email.split('@')[0], role, active: true, added_by_email: currentProfile.email
  }, { onConflict: 'email' });
  if (error) { showToast(error.message); return; }
  await logAudit('Access', 'ADD', `Added ${email} (${role})`, null);
  document.getElementById('newUserEmail').value = '';
  document.getElementById('newUserName').value = '';
  showToast('Access granted');
  await loadData();
}

async function removeAllowedUser(id, email) {
  if (!isAdmin()) return;
  const target = state.allowedUsers.find(u => u.id === id);
  const superAdmin = [...state.allowedUsers].filter(u => u.role === 'admin').sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)))[0];
  if (target && superAdmin && target.id === superAdmin.id) {
    showToast('Primary Admin cannot be removed');
    return;
  }
  if (!(await askConfirm(`Remove access for ${email}?`, 'Remove', 'Remove', true))) return;
  await sb.from('allowed_users').delete().eq('id', id);
  await logAudit('Access', 'DELETE', `Removed ${email}`, null);
  showToast('Removed');
  await loadData();
}

// -------------------- SETTINGS --------------------

async function saveBrandingSettings() {
  if (!isAdmin()) return;
  const building_name = (document.getElementById('setBrandName').value || 'FinSo').trim();
  const logo_url = (document.getElementById('setBrandLogo').value || '').trim();
  const { error } = await sb.from('society_settings').update({
    building_name, logo_url,
    updated_by_name: currentProfile.full_name, updated_by_email: currentProfile.email, updated_at: new Date().toISOString()
  }).eq('id', 1);
  if (error) { showToast(error.message); return; }
  await logAudit('Settings', 'UPDATE', `App: ${building_name}`, null);
  showToast('Saved');
  await loadData();
}

function renderSettings() {
  const bn = document.getElementById('setBrandName'); if (bn) bn.value = state.settings.building_name || 'FinSo';
  const bl = document.getElementById('setBrandLogo'); if (bl) bl.value = state.settings.logo_url || '';
  document.getElementById('setOpeningBal').value = state.settings.opening_balance || 0;
  document.getElementById('setMonthlyRate').value = state.settings.monthly_rate || 1500;
  renderPresetButtons();
}

async function saveSocietySettings() {
  if (!canEdit()) return;
  const opening_balance = Number(document.getElementById('setOpeningBal').value) || 0;
  const monthly_rate = Number(document.getElementById('setMonthlyRate').value) || 1500;
  const { error } = await sb.from('society_settings').update({
    opening_balance, monthly_rate,
    updated_by_name: currentProfile.full_name, updated_by_email: currentProfile.email, updated_at: new Date().toISOString()
  }).eq('id', 1);
  if (error) { showToast(error.message); return; }
  await logAudit('Settings', 'UPDATE', `Opening ₹${opening_balance}, Rate ₹${monthly_rate}`, null);
  showToast('Saved');
  await loadData();
}

function setResWing(w) {
  ui.resWing = w;
  document.querySelectorAll('.rw-chip').forEach(btn => {
    const act = btn.dataset.rwing === w;
    btn.className = act ? 'rw-chip px-3 py-1 rounded-xl text-xs font-bold bg-slate-900 text-white' : 'rw-chip px-3 py-1 rounded-xl text-xs font-bold bg-slate-100 text-slate-700';
  });
  renderSettingsResidents();
}

function renderSettingsResidents() {
  const q = (document.getElementById('resEmailSearch')?.value || '').trim().toLowerCase();
  const list = state.residents.filter(r =>
    (ui.resWing === 'ALL' || r.wing === ui.resWing) &&
    (!q || `${r.wing}-${r.room} ${r.name} ${r.email}`.toLowerCase().includes(q))
  );
  document.getElementById('settingsResList').innerHTML = list.map(r => `
    <div onclick="${canEdit() ? `openEditResident('${r.id}')` : ''}" class="px-3 py-2 rounded-xl border border-slate-200 flex items-center justify-between text-xs cursor-pointer ${r.is_cut ? 'opacity-50 line-through' : ''}">
      <div class="min-w-0">
        <div class="font-bold text-slate-900 text-sm">${esc(r.wing)}-${esc(r.room)} • ${esc(r.name)}</div>
        ${r.email ? `<div class="text-xs text-slate-500 truncate">${esc(r.email)}</div>` : ''}
      </div>
      <span class="text-xs font-bold text-emerald-700 shrink-0">Edit</span>
    </div>`).join('');
}

function openEditResident(id) {
  const r = state.residents.find(x => x.id === id);
  openModal(`
    <div class="text-xs font-bold text-emerald-700">${esc(r.wing)}-${esc(r.room)}</div>
    <h3 class="font-bold text-lg">Edit Resident</h3>
    <div class="space-y-2.5 mt-3 text-sm">
      <div><label class="text-xs text-slate-500">Name</label><input id="erName" type="text" value="${esc(r.name)}" class="w-full h-10 px-2.5 rounded-lg border border-slate-200 mt-0.5"></div>
      <div><label class="text-xs text-slate-500">Email</label><input id="erEmail" type="email" value="${esc(r.email)}" class="w-full h-10 px-2.5 rounded-lg border border-slate-200 mt-0.5"></div>
      <div><label class="text-xs text-slate-500">Phone</label><input id="erPhone" type="text" value="${esc(r.phone)}" class="w-full h-10 px-2.5 rounded-lg border border-slate-200 mt-0.5"></div>
      <label class="flex items-center gap-2 pt-1 font-medium text-red-700 text-sm">
        <input id="erCut" type="checkbox" ${r.is_cut ? 'checked' : ''} class="w-4 h-4"> Exclude / Cut Flat
      </label>
    </div>
    <div class="grid grid-cols-2 gap-2 mt-4">
      <button onclick="closeModal()" class="h-10 rounded-xl bg-slate-100 text-slate-700 text-sm font-bold">Cancel</button>
      <button onclick="saveResident('${r.id}')" class="h-10 rounded-xl bg-emerald-800 text-white text-sm font-bold">Save</button>
    </div>
  `);
}

async function saveResident(id) {
  const name = document.getElementById('erName').value.trim();
  const email = document.getElementById('erEmail').value.trim();
  const phone = document.getElementById('erPhone').value.trim();
  const is_cut = document.getElementById('erCut').checked;
  const { error } = await sb.from('residents').update({ name, email, phone, is_cut }).eq('id', id);
  if (error) { showToast(error.message); return; }
  await logAudit('Settings', 'UPDATE', `Resident: ${name}`, null);
  closeModal();
  showToast('Updated');
  await loadData();
}

// -------------------- PDF & A4 IMAGE EXPORT --------------------
function buildPdfDoc(type, mk) {
  const bName = (state.settings.building_name || 'Chamundai Building').trim();
  const rate = Number(state.settings.monthly_rate) || 1500;
  const activeRes = state.residents.filter(r => !r.is_cut);
  const payMap = {};
  state.payments.filter(p => p.month_key === mk).forEach(p => { payMap[p.resident_id] = p; });

  const paidRows = activeRes.filter(r => payMap[r.id]);
  const pendingRows = activeRes.filter(r => !payMap[r.id]);
  const colAmt = paidRows.reduce((a, r) => a + Number(payMap[r.id].amount || 0), 0);
  const penAmt = pendingRows.length * rate;
  const fundIn = state.fundContribs.filter(c => fundContribMonthKey(c) === mk).reduce((a, c) => a + Number(c.amount || 0), 0);
  const mExps = state.expenses.filter(e => e.month_key === mk);
  const mSals = state.staffPayments.filter(s => s.month_key === mk);
  const expOut = mExps.reduce((a, e) => a + Number(e.amount || 0), 0) + mSals.reduce((a, s) => a + Number(s.amount || 0), 0);
  const netAmt = colAmt + fundIn - expOut;

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  // Modern Emerald Top Header Banner
  const isRed = type === 'PENDING';
  doc.setFillColor(isRed ? 185 : 6, isRed ? 28 : 95, isRed ? 28 : 70);
  doc.rect(0, 0, 210, 32, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(bName.toUpperCase(), 14, 13);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(209, 250, 229);
  doc.text(SOCIETY_ADDRESS, 14, 19.5);
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  const repTitle = type === 'PAID' ? 'PAID FLATS REPORT' : (type === 'PENDING' ? 'DUE FLATS REPORT' : 'MONTHLY FINANCIAL REPORT');
  doc.text(repTitle, 196, 13, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(`${monthLabel(mk)}  |  Date: ${fmtDate(new Date().toISOString())}`, 196, 19.5, { align: 'right' });

  // Summary KPI Cards Row
  const cards = [
    { lbl: 'MAINTENANCE IN', val: `Rs. ${colAmt.toLocaleString('en-IN')}`, sub: `${paidRows.length}/${activeRes.length} Paid`, bg: [236, 253, 245], tc: [6, 95, 70] },
    { lbl: 'SPECIAL FUNDS IN', val: `Rs. ${fundIn.toLocaleString('en-IN')}`, sub: 'Fund Collection', bg: [240, 253, 244], tc: [21, 128, 61] },
    { lbl: 'EXPENSES & SALARY', val: `Rs. ${expOut.toLocaleString('en-IN')}`, sub: `${mExps.length + mSals.length} Entries`, bg: [254, 242, 242], tc: [185, 28, 28] },
    { lbl: 'NET CASHFLOW', val: `${netAmt >= 0 ? '+' : ''}Rs. ${netAmt.toLocaleString('en-IN')}`, sub: `Due: Rs. ${penAmt.toLocaleString('en-IN')}`, bg: [241, 245, 249], tc: [15, 23, 42] }
  ];
  cards.forEach((c, idx) => {
    const x = 14 + idx * 46;
    doc.setFillColor(...c.bg);
    doc.roundedRect(x, 37, 43, 18, 2, 2, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(100, 116, 139);
    doc.text(c.lbl, x + 3, 42);
    doc.setFontSize(9.5);
    doc.setTextColor(...c.tc);
    doc.text(c.val, x + 3, 48);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(100, 116, 139);
    doc.text(c.sub, x + 3, 52.8);
  });

  // Flat-wise Maintenance Table
  const targetRows = type === 'PAID' ? paidRows : (type === 'PENDING' ? pendingRows : [...paidRows, ...pendingRows]);
  doc.autoTable({
    startY: 60,
    head: [['#', 'Flat', 'Resident Name', 'Date', 'Mode / UTR', 'Status']],
    body: targetRows.map((r, i) => {
      const p = payMap[r.id];
      return [
        i + 1,
        `${r.wing}-${r.room}`,
        r.name,
        p ? fmtDate(p.paid_at) : '-',
        p ? (p.utr_number ? `${p.payment_mode} (${p.utr_number})` : p.payment_mode) : '-',
        p ? `PAID Rs.${p.amount}` : `DUE Rs.${rate}`
      ];
    }),
    theme: 'grid',
    headStyles: { fillColor: isRed ? [185, 28, 28] : [6, 95, 70], fontSize: 8.2, textColor: [255, 255, 255] },
    styles: { fontSize: 8, cellPadding: 2.2, lineColor: [226, 232, 240] },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 5) {
        data.cell.styles.fontStyle = 'bold';
        data.cell.styles.textColor = String(data.cell.raw).startsWith('PAID') ? [4, 120, 87] : [220, 38, 38];
      }
    }
  });

  // For Complete Monthly Report, also include Monthly Expenses & Salaries summary
  if (type === 'TOTAL' && (mExps.length || mSals.length)) {
    const expRows = [
      ...mExps.map(e => [fmtDate(e.expense_date), e.title, normalizeExpType(e.category), e.payment_mode, `Rs. ${Number(e.amount).toLocaleString('en-IN')}`]),
      ...mSals.map(s => {
        const st = state.staff.find(x => x.id === s.staff_id);
        return [fmtDate(s.paid_at), `Salary: ${st ? st.name : 'Staff'}`, 'Staff Salary', s.payment_mode, `Rs. ${Number(s.amount).toLocaleString('en-IN')}`];
      })
    ];
    let nextY = (doc.lastAutoTable?.finalY || 120) + 10;
    if (nextY > 250) { doc.addPage(); nextY = 20; }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(6, 95, 70);
    doc.text(`Expenses & Staff Salaries — ${monthLabel(mk)}`, 14, nextY);
    doc.autoTable({
      startY: nextY + 3,
      head: [['Date', 'Particulars', 'Type', 'Mode', 'Amount']],
      body: expRows,
      theme: 'grid',
      headStyles: { fillColor: [15, 23, 42], fontSize: 8.2 },
      styles: { fontSize: 8, cellPadding: 2.2 }
    });
  }

  // Clean Footer on all pages (No Powered By)
  const pageCount = doc.internal.getNumberOfPages();
  for (let p = 1; p <= pageCount; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(148, 163, 184);
    doc.text('This is a computer-generated report. No signature required.', 14, 290);
    doc.text(`Page ${p} of ${pageCount}`, 196, 290, { align: 'right' });
  }

  return { doc, filename: `Chamundai_${type}_${mk}.pdf` };
}

function buildReceiptPdf(resId, mk) {
  const r = state.residents.find(x => x.id === resId);
  const p = state.payments.find(x => x.resident_id === resId && x.month_key === mk);
  if (!r || !p) return null;

  const bName = (state.settings.building_name || 'Chamundai Building').trim();
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  // Modern Emerald Header Banner
  doc.setFillColor(6, 95, 70);
  doc.rect(0, 0, 210, 36, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text(bName.toUpperCase(), 14, 15);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(209, 250, 229);
  doc.text(SOCIETY_ADDRESS, 14, 22);

  // Payment Receipt Pill on Right
  doc.setFillColor(16, 185, 129);
  doc.roundedRect(148, 10, 48, 12, 3, 3, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('PAYMENT RECEIPT', 172, 17.5, { align: 'center' });

  // Resident & Payment Info Box (NO Bill Number)
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(14, 44, 182, 34, 3, 3, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text('RECEIVED WITH THANKS FROM', 20, 51);
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text(r.name, 20, 58);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(6, 95, 70);
  doc.text(`Flat: ${r.wing}-${r.room}`, 20, 66);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text(`For Month: ${monthLabel(mk)}`, 20, 72.5);

  // Right side payment metadata
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(`Payment Date: ${fmtShortDT(p.paid_at)}`, 190, 52, { align: 'right' });
  doc.text(`Payment Mode: ${p.payment_mode}`, 190, 59, { align: 'right' });
  if (p.utr_number) {
    doc.text(`UTR / Ref: ${p.utr_number}`, 190, 66, { align: 'right' });
  }
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(4, 120, 87);
  doc.text('STATUS: PAID', 190, 73, { align: 'right' });

  // Particulars Table
  const amtNum = Number(p.amount) || 0;
  doc.autoTable({
    startY: 86,
    head: [['Particulars', 'Amount (INR)']],
    body: [
      [`Monthly Maintenance Charges (${monthLabel(mk)})`, `Rs. ${amtNum.toLocaleString('en-IN')}.00`],
      ...(p.note ? [[`Note: ${p.note}`, '-']] : [])
    ],
    foot: [['Total Amount Received', `Rs. ${amtNum.toLocaleString('en-IN')}.00`]],
    theme: 'grid',
    headStyles: { fillColor: [6, 95, 70], fontSize: 9.5, textColor: [255, 255, 255] },
    footStyles: { fillColor: [236, 253, 245], textColor: [6, 95, 70], fontStyle: 'bold', fontSize: 10 },
    styles: { fontSize: 9.5, cellPadding: 4, lineColor: [226, 232, 240] },
    columnStyles: { 1: { halign: 'right', fontStyle: 'bold' } }
  });

  const afterY = (doc.lastAutoTable?.finalY || 130) + 8;

  // Amount in Words Box
  doc.setFillColor(236, 253, 245);
  doc.roundedRect(14, afterY, 182, 14, 2.5, 2.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(6, 95, 70);
  doc.text('Amount in Words:', 19, afterY + 8.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(15, 23, 42);
  doc.text(amountInWordsINR(amtNum), 50, afterY + 8.5);

  // Subtle Notes & Signature Line
  const noteY = afterY + 24;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text('1. Please inform the Society Committee within 7 days in case of any discrepancy.', 14, noteY);
  doc.text('2. This is a computer-generated receipt. No physical signature is required.', 14, noteY + 5.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text(`For ${bName}`, 196, noteY + 18, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text('Society Committee', 196, noteY + 23, { align: 'right' });

  return { doc, filename: `Receipt_${r.wing}-${r.room}_${mk}.pdf`, resident: r, payment: p };
}

function downloadReceiptPdf(resId, mk) {
  const res = buildReceiptPdf(resId, mk);
  if (!res) { showToast('Payment record not found'); return; }
  res.doc.save(res.filename);
  showToast('Receipt PDF downloaded');
}

async function mailReceiptPdf(resId, mk) {
  const res = buildReceiptPdf(resId, mk);
  if (!res) { showToast('Payment record not found'); return; }
  const { doc, filename, resident, payment } = res;

  // Direct PDF download first
  doc.save(filename);

  const bName = (state.settings.building_name || 'Chamundai Building').trim();
  const toEmail = (resident.email || '').trim();
  const subjectText = `Maintenance Receipt — ${monthLabel(mk)} | Flat ${resident.wing}-${resident.room} (${bName})`;
  const bodyText =
`Dear ${resident.name},

Thank you for your maintenance payment for ${monthLabel(mk)}.

• Flat: ${resident.wing}-${resident.room}
• Amount Paid: ${fmtINR(payment.amount)}
• Payment Date: ${fmtShortDT(payment.paid_at)}
• Mode: ${payment.payment_mode}${payment.utr_number ? ' (' + payment.utr_number + ')' : ''}

Your payment receipt PDF has been downloaded — please find it attached.

Regards,
${bName} Society Committee`;

  await logAudit('Maintenance', 'ADD', `Receipt mail (${mk}) for ${resident.wing}-${resident.room}`, payment.amount);
  showToast(toEmail ? 'Receipt PDF downloaded — attach in Gmail & Send' : 'PDF downloaded (add resident email in Residents tab)');

  const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  if (isMobile) {
    window.location.href = `mailto:${encodeURIComponent(toEmail)}?subject=${encodeURIComponent(subjectText)}&body=${encodeURIComponent(bodyText)}`;
  } else {
    const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(toEmail)}&su=${encodeURIComponent(subjectText)}&body=${encodeURIComponent(bodyText)}`;
    window.open(gmailUrl, '_blank', 'noopener');
  }
}

function exportReport(type, format) {
  const mk = document.getElementById('repMonthPicker')?.value || currentMonthKey();
  if (format === 'PDF') {
    const { doc, filename } = buildPdfDoc(type, mk);
    doc.save(filename);
    showToast('PDF downloaded');
    return;
  }

  const rate = Number(state.settings.monthly_rate) || 1500;
  const activeRes = state.residents.filter(r => !r.is_cut);
  const payMap = {};
  state.payments.filter(p => p.month_key === mk).forEach(p => { payMap[p.resident_id] = p; });
  const paidRows = activeRes.filter(r => payMap[r.id]);
  const pendingRows = activeRes.filter(r => !payMap[r.id]);
  const colAmt = paidRows.reduce((a, r) => a + Number(payMap[r.id].amount || 0), 0);
  const penAmt = pendingRows.length * rate;

  const canvas = document.createElement('canvas');
  canvas.width = 1240; canvas.height = 1754;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, 1240, 1754);
  ctx.fillStyle = type === 'PENDING' ? '#b91c1c' : '#065f46';
  ctx.fillRect(0, 0, 1240, 150);
  ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center';
  ctx.font = '700 38px Roboto, Arial, sans-serif';
  ctx.fillText('Chamundai Building — Maintenance', 620, 72);
  ctx.font = '700 22px Roboto, Arial, sans-serif';
  ctx.fillText(`${type} • ${monthLabel(mk)} • Collected: Rs. ${colAmt.toLocaleString('en-IN')} | Pending: Rs. ${penAmt.toLocaleString('en-IN')}`, 620, 118);

  const rows = type === 'PAID' ? paidRows : (type === 'PENDING' ? pendingRows : [...paidRows, ...pendingRows]);
  const rowH = Math.max(24, Math.min(34, Math.floor(1520 / Math.max(rows.length + 1, 1))));
  let y = 185;
  ctx.fillStyle = '#0f172a'; ctx.fillRect(50, y, 1140, 38);
  ctx.fillStyle = '#ffffff'; ctx.font = '700 18px Roboto, Arial, sans-serif';
  ctx.textAlign = 'left'; ctx.fillText('Flat', 70, y + 25);
  ctx.fillText('Resident', 190, y + 25);
  ctx.fillText('UTR / Ref', 640, y + 25);
  ctx.textAlign = 'right'; ctx.fillText('Status', 1170, y + 25);
  y += 38;

  rows.forEach((r, idx) => {
    const p = payMap[r.id];
    ctx.fillStyle = p ? '#ecfdf5' : (idx % 2 ? '#f8fafc' : '#ffffff');
    ctx.fillRect(50, y, 1140, rowH);
    ctx.strokeStyle = '#e2e8f0'; ctx.strokeRect(50, y, 1140, rowH);
    ctx.fillStyle = '#0f172a'; ctx.font = '500 16px Roboto, Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`${r.wing}-${r.room}`, 70, y + rowH * 0.65);
    ctx.fillText(r.name.slice(0, 32), 190, y + rowH * 0.65);
    ctx.fillText(p ? (p.utr_number || p.payment_mode) : '-', 640, y + rowH * 0.65);
    ctx.textAlign = 'right';
    ctx.fillStyle = p ? '#047857' : '#dc2626';
    ctx.fillText(p ? `PAID Rs.${p.amount}` : `PENDING Rs.${rate}`, 1170, y + rowH * 0.65);
    y += rowH;
  });

  canvas.toBlob(blob => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `Chamundai_${type}_${mk}.png`;
    a.click();
    showToast('A4 Image downloaded');
  }, 'image/png');
}

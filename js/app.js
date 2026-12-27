// ============================================================
// CHAMUNDAI BUILDING — V3 (RESPONSIVE + ROUTED + PRESETS + MAIL)
// ============================================================

let sb = null;
let currentProfile = null;
let state = {
  settings: { building_name: 'Chamundai Building', monthly_rate: 1500, opening_balance: 0 },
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

const VALID_VIEWS = ['home', 'maintenance', 'expenses', 'staff', 'funds', 'reports', 'analysis', 'activity', 'users', 'settings'];

let ui = {
  view: 'home',
  maintWing: 'ALL',
  auditTab: 'entries',
  expandedExpId: null,
  selectedEmailRecipients: new Set()
};

const DEFAULT_PRESETS = [
  { id: 'p_light', title: 'Electricity Bill', category: 'Light Bill', amount: 0, mode: 'UPI', note: 'Common area electricity' },
  { id: 'p_tanker', title: 'Water Tanker (1)', category: 'Water Tanker', amount: 1200, mode: 'UPI', note: 'Alternate day water tanker', qty: 1, rate: 1200 },
  { id: 'p_motor', title: 'Motor / Pump Repair', category: 'Repair', amount: 500, mode: 'Cash', note: 'Plumbing / pump work' }
];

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

function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.remove('opacity-0', 'translate-y-2');
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => el.classList.add('opacity-0', 'translate-y-2'), 2200);
}

function sortResidents(list) {
  return [...list].sort((a, b) => {
    const w = String(a.wing).localeCompare(String(b.wing));
    return w !== 0 ? w : String(a.room).localeCompare(String(b.room), 'en', { numeric: true });
  });
}

// -------------------- URL ROUTING --------------------
function getViewFromUrl() {
  const hash = (window.location.hash || '').replace(/^#\/?/, '').split('/')[0].toLowerCase();
  if (VALID_VIEWS.includes(hash)) return hash;
  const seg = window.location.pathname.replace(/^\/+|\/+$/g, '').split('/')[0].toLowerCase();
  return VALID_VIEWS.includes(seg) ? seg : 'home';
}

function navigate(view, push = true) {
  if (!VALID_VIEWS.includes(view)) view = 'home';
  if (view === 'users' && !isAdmin()) view = 'home';
  ui.view = view;

  const targetHash = '#/' + view;
  if (push && window.location.hash !== targetHash) {
    window.history.pushState({ view }, '', targetHash);
  }

  document.querySelectorAll('main > section').forEach(s => s.classList.add('hidden'));
  const sec = document.getElementById('view-' + view);
  if (sec) sec.classList.remove('hidden');

  // Mobile bottom nav active
  document.querySelectorAll('.bnav-btn').forEach(btn => {
    const act = btn.dataset.nav === view;
    btn.classList.toggle('text-emerald-800', act);
    btn.classList.toggle('font-bold', act);
    btn.classList.toggle('text-slate-500', !act);
  });

  // Desktop top nav active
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
window.addEventListener('hashchange', () => {
  if (currentProfile) navigate(getViewFromUrl(), false);
});

// -------------------- BOOT & AUTH --------------------
window.addEventListener('DOMContentLoaded', initApp);

async function initApp() {
  const cfg = window.APP_CONFIG || {};
  sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);

  sb.auth.onAuthStateChange(async (event, session) => {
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
  if (sb) await sb.auth.signOut();
  window.location.href = '/';
}

async function handleSignedIn(user) {
  const email = (user.email || '').toLowerCase();
  const fullName = user.user_metadata?.full_name || email.split('@')[0];
  const avatar = user.user_metadata?.avatar_url || '';

  const { data: row } = await sb.from('allowed_users').select('*').ilike('email', email).maybeSingle();

  if (!row) {
    await sb.from('allowed_users').insert({ email, full_name: fullName, role: 'viewer', active: false });
  }

  if (!row || !row.active) {
    document.getElementById('bootScreen').classList.add('hidden');
    document.getElementById('blockedEmail').textContent = email;
    document.getElementById('blockedScreen').classList.remove('hidden');
    return;
  }

  currentProfile = { email, full_name: row.full_name || fullName, role: row.role, avatar };
  ui.selectedEmailRecipients.add(email);

  if (!sessionStorage.getItem('chamundai_login_logged')) {
    await sb.from('login_logs').insert({
      user_email: email,
      user_name: currentProfile.full_name,
      avatar_url: avatar,
      device_info: navigator.userAgent.slice(0, 100)
    });
    sessionStorage.setItem('chamundai_login_logged', '1');
  }

  // Profile UI (Header + Right Drawer)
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

  if (!canEdit()) {
    document.querySelectorAll('.edit-only').forEach(el => el.classList.add('hidden'));
  }

  const curMk = currentMonthKey();
  ['maintMonthPicker', 'expMonthPicker', 'anMonthPicker', 'repMonthPicker'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = curMk;
  });

  const fySel = document.getElementById('fySelect');
  const nowY = new Date().getFullYear();
  const curFy = (new Date().getMonth() + 1) >= 4 ? nowY : nowY - 1;
  fySel.innerHTML = [curFy, curFy - 1, curFy + 1]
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
    sb.from('login_logs').select('*').order('logged_in_at', { ascending: false }).limit(100),
    sb.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(200),
    sb.from('allowed_users').select('*').order('created_at', { ascending: false })
  ]);

  if (setRes.data) state.settings = setRes.data;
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
    reports: renderReportsPage,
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
  document.getElementById('curMaintCol').textContent = fmtINR(curCol);
  document.getElementById('curMaintPen').textContent = fmtINR(pendingCnt * rate);
  document.getElementById('curMonthExp').textContent = fmtINR(curExp);

  const lastMk = prevMonthKey(curMk);
  const lastIn = state.payments.filter(p => p.month_key === lastMk).reduce((a, p) => a + Number(p.amount || 0), 0);
  const lastOut = state.expenses.filter(e => e.month_key === lastMk).reduce((a, e) => a + Number(e.amount || 0), 0)
    + state.staffPayments.filter(s => s.month_key === lastMk).reduce((a, s) => a + Number(s.amount || 0), 0);
  const lastNet = lastIn - lastOut;

  document.getElementById('lastMonthLabel').textContent = monthLabel(lastMk);
  document.getElementById('lastMonthIn').textContent = fmtINR(lastIn);
  document.getElementById('lastMonthOut').textContent = fmtINR(lastOut);
  const nb = document.getElementById('lastMonthNet');
  nb.textContent = `Net: ${lastNet >= 0 ? '+' : ''}${fmtINR(lastNet)}`;
  nb.className = `text-[11px] font-bold px-2 py-0.5 rounded-full ${lastNet >= 0 ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-700'}`;

  // Active Special Funds Preview
  const activeFunds = state.funds.filter(f => f.status === 'active').slice(0, 4);
  const fBox = document.getElementById('homeFundsPreview');
  if (!activeFunds.length) {
    fBox.innerHTML = `<div class="col-span-full text-xs text-slate-400 py-2">No active special funds. Start one from Funds (e.g. Main Gate / Boring).</div>`;
  } else {
    fBox.innerHTML = activeFunds.map(f => {
      const contribs = state.fundContribs.filter(c => c.fund_id === f.id);
      const col = contribs.reduce((a, c) => a + Number(c.amount || 0), 0);
      const fpct = f.target_amount > 0 ? Math.min(100, Math.round((col / f.target_amount) * 100)) : 0;
      return `
        <div onclick="navigate('funds')" class="p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer hover:border-emerald-300 transition">
          <div class="flex justify-between text-xs font-bold">
            <span class="text-slate-900 truncate">${esc(f.title)}</span>
            <span class="text-emerald-700">${contribs.length} Paid</span>
          </div>
          <div class="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden my-1.5">
            <div class="h-full bg-emerald-700 rounded-full" style="width:${fpct}%"></div>
          </div>
          <div class="flex justify-between text-[11px] font-bold">
            <span class="text-emerald-800">${fmtINR(col)}</span>
            <span class="text-slate-400">Target ${fmtINR(f.target_amount)}</span>
          </div>
        </div>`;
    }).join('');
  }
}

// -------------------- MAINTENANCE (CLEAN TABLE ONLY) --------------------
function setMaintWing(w) {
  ui.maintWing = w;
  document.querySelectorAll('.mw-chip').forEach(btn => {
    const act = btn.dataset.wing === w;
    btn.className = act ? 'mw-chip px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-900 text-white' : 'mw-chip px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-100 text-slate-700';
  });
  renderMaintenance();
}

function renderMaintenance() {
  const mk = document.getElementById('maintMonthPicker').value || currentMonthKey();
  const q = (document.getElementById('maintSearch').value || '').trim().toLowerCase();
  const st = document.getElementById('maintStatusFilter').value;
  const rate = Number(state.settings.monthly_rate) || 1500;

  const payMap = {};
  state.payments.filter(p => p.month_key === mk).forEach(p => { payMap[p.resident_id] = p; });

  const list = state.residents.filter(r => {
    if (r.is_cut) return false;
    if (ui.maintWing !== 'ALL' && r.wing !== ui.maintWing) return false;
    const p = payMap[r.id];
    if (st === 'PAID' && !p) return false;
    if (st === 'PENDING' && p) return false;
    if (q && !`${r.wing}-${r.room} ${r.name} ${p?.utr_number || ''} ${p?.note || ''}`.toLowerCase().includes(q)) return false;
    return true;
  });

  const paidCnt = list.filter(r => payMap[r.id]).length;
  document.getElementById('maintSummaryStrip').textContent = `${monthLabel(mk)} • ${paidCnt} Paid • ${list.length - paidCnt} Pending`;

  const wrap = document.getElementById('maintTableWrap');
  if (!list.length) {
    wrap.innerHTML = `<div class="p-6 text-center text-xs text-slate-400">No flats match this filter.</div>`;
    return;
  }

  wrap.innerHTML = `
    <table class="w-full text-left text-xs">
      <thead class="bg-slate-900 text-white text-[11px]">
        <tr>
          <th class="px-3 py-2.5">Flat</th>
          <th class="px-3 py-2.5">Resident</th>
          <th class="px-3 py-2.5">Status / UTR</th>
          <th class="px-3 py-2.5 hidden sm:table-cell">Date</th>
          <th class="px-3 py-2.5 text-right">By</th>
        </tr>
      </thead>
      <tbody class="divide-y divide-slate-100">
        ${list.map(r => {
          const p = payMap[r.id];
          return `
            <tr onclick="openMaintModal('${r.id}','${mk}')" class="${p ? 'bg-emerald-50/40' : 'hover:bg-slate-50'} cursor-pointer">
              <td class="px-3 py-2.5 font-bold whitespace-nowrap">
                <span class="px-1.5 py-0.5 rounded text-[11px] ${r.wing === 'A' ? 'bg-emerald-100 text-emerald-900' : 'bg-amber-100 text-amber-900'}">${esc(r.wing)}-${esc(r.room)}</span>
              </td>
              <td class="px-3 py-2.5 font-medium text-slate-900">${esc(r.name)}</td>
              <td class="px-3 py-2.5">
                ${p
                  ? `<span class="font-bold text-emerald-700">${fmtINR(p.amount)} ✓</span><div class="text-[10px] text-slate-500">${esc(p.utr_number || p.payment_mode)}</div>`
                  : `<span class="font-bold text-red-600">Pending (${fmtINR(rate)})</span>`}
              </td>
              <td class="px-3 py-2.5 text-[11px] text-slate-500 hidden sm:table-cell">${p ? fmtShortDT(p.paid_at) : '-'}</td>
              <td class="px-3 py-2.5 text-right text-[11px] text-slate-500">${p ? esc(p.created_by_name.split(' ')[0]) : '-'}</td>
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

  if (!canEdit()) {
    openModal(`
      <div class="text-xs font-bold text-emerald-700">${esc(r.wing)}-${esc(r.room)} • ${monthLabel(mk)}</div>
      <h3 class="font-bold text-base mt-0.5">${esc(r.name)}</h3>
      <div class="mt-3 text-xs space-y-1 text-slate-700">
        ${ex ? `<div><strong>Paid:</strong> ${fmtINR(ex.amount)} (${esc(ex.payment_mode)})</div>
                ${ex.utr_number ? `<div><strong>UTR:</strong> ${esc(ex.utr_number)}</div>` : ''}
                <div><strong>Time:</strong> ${fmtShortDT(ex.paid_at)}</div>
                <div><strong>By:</strong> ${esc(ex.created_by_name)}</div>
                ${ex.note ? `<div><strong>Note:</strong> ${esc(ex.note)}</div>` : ''}`
             : `<div class="text-red-600 font-bold">Pending (${fmtINR(rate)})</div>`}
      </div>
      <button onclick="closeModal()" class="mt-4 w-full h-9 rounded-xl bg-slate-900 text-white text-xs font-bold">Close</button>
    `);
    return;
  }

  openModal(`
    <div class="text-xs font-bold text-emerald-700">${esc(r.wing)}-${esc(r.room)} • ${monthLabel(mk)}</div>
    <h3 class="font-bold text-base text-slate-900">${esc(r.name)}</h3>
    <div class="space-y-2 mt-3 text-xs">
      <div class="grid grid-cols-2 gap-2">
        <div><label class="text-slate-500">Amount (₹)</label><input id="mAmt" type="number" value="${ex ? ex.amount : rate}" class="w-full h-9 px-2.5 rounded-lg border border-slate-200 font-bold mt-0.5"></div>
        <div><label class="text-slate-500">Mode</label><select id="mMode" class="w-full h-9 px-2 rounded-lg border border-slate-200 font-bold bg-white mt-0.5">
          <option value="UPI" ${ex?.payment_mode === 'UPI' ? 'selected' : ''}>UPI</option>
          <option value="Bank" ${ex?.payment_mode === 'Bank' ? 'selected' : ''}>Bank</option>
          <option value="Cash" ${ex?.payment_mode === 'Cash' ? 'selected' : ''}>Cash</option>
        </select></div>
      </div>
      <div><label class="text-slate-500">UTR / Ref</label><input id="mUtr" type="text" value="${esc(ex?.utr_number || '')}" placeholder="Transaction ID" class="w-full h-9 px-2.5 rounded-lg border border-slate-200 mt-0.5"></div>
      <div><label class="text-slate-500">Date &amp; Time</label><input id="mPaidAt" type="datetime-local" value="${ex ? ex.paid_at.slice(0, 16) : nowLocalInput()}" class="w-full h-9 px-2.5 rounded-lg border border-slate-200 mt-0.5"></div>
      <div><label class="text-slate-500">Note</label><input id="mNote" type="text" value="${esc(ex?.note || '')}" placeholder="Optional" class="w-full h-9 px-2.5 rounded-lg border border-slate-200 mt-0.5"></div>
    </div>
    <div class="grid grid-cols-2 gap-2 mt-4">
      <button onclick="closeModal()" class="h-9 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold">Cancel</button>
      <button onclick="saveMaintPayment('${r.id}','${mk}',${ex ? `'${ex.id}'` : 'null'})" class="h-9 rounded-xl bg-emerald-800 text-white text-xs font-bold">Save Paid</button>
    </div>
    ${ex ? `<button onclick="deleteMaintPayment('${ex.id}','${esc(r.wing)}-${esc(r.room)}','${mk}')" class="mt-2 w-full h-8 rounded-xl bg-red-50 text-red-600 text-xs font-bold">Mark Pending</button>` : ''}
  `);
}

async function saveMaintPayment(resId, mk, exId) {
  const r = state.residents.find(x => x.id === resId);
  const amount = Number(document.getElementById('mAmt').value) || 0;
  const payment_mode = document.getElementById('mMode').value;
  const utr_number = document.getElementById('mUtr').value.trim();
  const paid_at = new Date(document.getElementById('mPaidAt').value || Date.now()).toISOString();
  const note = document.getElementById('mNote').value.trim();
  if (!confirm(`Save ₹${amount} for ${r.wing}-${r.room} (${r.name})?`)) return;

  const payload = {
    resident_id: resId, month_key: mk, amount, payment_mode, utr_number, paid_at, note,
    created_by_name: currentProfile.full_name, created_by_email: currentProfile.email
  };
  const { error } = exId
    ? await sb.from('maintenance_payments').update(payload).eq('id', exId)
    : await sb.from('maintenance_payments').insert(payload);

  if (error) { showToast(error.message); return; }
  await logAudit('Maintenance', exId ? 'UPDATE' : 'ADD', `${r.wing}-${r.room} ${r.name} (${mk})`, amount);
  closeModal();
  showToast('Saved');
  await loadData();
}

async function deleteMaintPayment(payId, flat, mk) {
  if (!confirm(`Revert ${flat} (${mk}) to Pending?`)) return;
  const { error } = await sb.from('maintenance_payments').delete().eq('id', payId);
  if (error) { showToast(error.message); return; }
  await logAudit('Maintenance', 'DELETE', `Reverted ${flat} (${mk})`, null);
  closeModal();
  showToast('Marked Pending');
  await loadData();
}

// -------------------- EXPENSES (PRESETS + EXPANDABLE TABLE) --------------------
function renderPresetButtons() {
  const presets = getPresets();
  document.getElementById('presetButtonsWrap').innerHTML = presets.map(p => `
    <button onclick="openExpenseModal('${esc(p.id)}')" class="px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-900 text-xs font-bold transition">
      ⚡ ${esc(p.title)}${p.amount ? ` (${fmtINR(p.amount)})` : ''}
    </button>
  `).join('');
}

function openPresetManager() {
  const presets = getPresets();
  openModal(`
    <h3 class="font-bold text-base">Save Expense Preset</h3>
    <div class="space-y-2 mt-3 text-xs">
      <div><label class="text-slate-500">Preset Title</label><input id="prTitle" type="text" placeholder="e.g. Water Tanker / Light Bill" class="w-full h-9 px-2.5 rounded-lg border border-slate-200 mt-0.5"></div>
      <div class="grid grid-cols-2 gap-2">
        <div><label class="text-slate-500">Category</label><select id="prCat" class="w-full h-9 px-2 rounded-lg border border-slate-200 font-bold bg-white mt-0.5">
          <option value="Light Bill">Light Bill</option><option value="Water Tanker">Water Tanker</option><option value="Repair">Repair</option><option value="Other">Other</option>
        </select></div>
        <div><label class="text-slate-500">Default Amount (₹)</label><input id="prAmt" type="number" value="0" class="w-full h-9 px-2.5 rounded-lg border border-slate-200 font-bold mt-0.5"></div>
      </div>
      <div><label class="text-slate-500">Default Note</label><input id="prNote" type="text" placeholder="Optional" class="w-full h-9 px-2.5 rounded-lg border border-slate-200 mt-0.5"></div>
      <button onclick="addNewPreset()" class="w-full h-9 rounded-xl bg-emerald-800 text-white font-bold">+ Save Preset</button>
    </div>
    <div class="mt-4 pt-3 border-t border-slate-100 space-y-1.5">
      <div class="text-[11px] font-bold text-slate-400 uppercase">Saved Presets</div>
      ${presets.map(p => `
        <div class="flex items-center justify-between text-xs p-2 rounded-lg bg-slate-50">
          <span class="font-bold">${esc(p.title)} (${esc(p.category)})</span>
          <button onclick="deletePreset('${esc(p.id)}')" class="text-red-600 font-bold text-[11px]">Remove</button>
        </div>`).join('')}
    </div>
    <button onclick="closeModal()" class="mt-3 w-full h-9 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold">Close</button>
  `);
}

function addNewPreset() {
  const title = document.getElementById('prTitle').value.trim();
  const category = document.getElementById('prCat').value;
  const amount = Number(document.getElementById('prAmt').value) || 0;
  const note = document.getElementById('prNote').value.trim();
  if (!title) { showToast('Enter title'); return; }
  const list = getPresets();
  list.push({ id: 'p_' + Date.now(), title, category, amount, mode: 'UPI', note });
  savePresets(list);
  renderPresetButtons();
  openPresetManager();
  showToast('Preset saved');
}

function deletePreset(id) {
  const list = getPresets().filter(p => p.id !== id);
  savePresets(list.length ? list : DEFAULT_PRESETS);
  renderPresetButtons();
  openPresetManager();
}

function toggleExpExpand(id) {
  ui.expandedExpId = ui.expandedExpId === id ? null : id;
  renderExpenses();
}

function renderExpenses() {
  renderPresetButtons();
  const mk = document.getElementById('expMonthPicker').value || currentMonthKey();
  const cat = document.getElementById('expCatFilter').value;
  const q = (document.getElementById('expSearch').value || '').trim().toLowerCase();

  const list = state.expenses.filter(e =>
    e.month_key === mk &&
    (cat === 'ALL' || e.category === cat) &&
    (!q || `${e.title} ${e.note} ${e.ref_number}`.toLowerCase().includes(q))
  );

  const total = list.reduce((a, e) => a + Number(e.amount || 0), 0);
  const tankers = list.filter(e => e.category === 'Water Tanker').reduce((a, e) => a + Number(e.tanker_qty || 1), 0);
  document.getElementById('expMonthTotal').textContent = `${monthLabel(mk)} • Total: ${fmtINR(total)}` + (tankers ? ` • ${tankers} Tankers` : '');

  const wrap = document.getElementById('expTableWrap');
  if (!list.length) {
    wrap.innerHTML = `<div class="p-6 text-center text-xs text-slate-400">No expenses logged for ${monthLabel(mk)}.</div>`;
    return;
  }

  wrap.innerHTML = `
    <table class="w-full text-left text-xs">
      <thead class="bg-slate-900 text-white text-[11px]">
        <tr>
          <th class="px-3 py-2.5">Date</th>
          <th class="px-3 py-2.5">Expense</th>
          <th class="px-3 py-2.5 hidden sm:table-cell">Category</th>
          <th class="px-3 py-2.5 text-right">Amount</th>
        </tr>
      </thead>
      <tbody class="divide-y divide-slate-100">
        ${list.map(e => {
          const isOpen = ui.expandedExpId === e.id;
          return `
            <tr onclick="toggleExpExpand('${e.id}')" class="hover:bg-slate-50 cursor-pointer">
              <td class="px-3 py-2.5 text-[11px] text-slate-500 whitespace-nowrap">${fmtDate(e.expense_date)}</td>
              <td class="px-3 py-2.5 font-bold text-slate-900">${esc(e.title)}</td>
              <td class="px-3 py-2.5 hidden sm:table-cell">
                <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">${esc(e.category)}</span>
              </td>
              <td class="px-3 py-2.5 text-right font-bold text-red-600 whitespace-nowrap">-${fmtINR(e.amount)}</td>
            </tr>
            ${isOpen ? `
              <tr class="bg-slate-50">
                <td colspan="4" class="px-3 py-2.5 text-[11px] text-slate-600">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <div class="space-y-0.5">
                      <div><strong>Category:</strong> ${esc(e.category)} • <strong>Mode:</strong> ${esc(e.payment_mode)}${e.ref_number ? ' • <strong>Ref:</strong> ' + esc(e.ref_number) : ''}</div>
                      ${e.note ? `<div><strong>Note:</strong> ${esc(e.note)}</div>` : ''}
                      <div class="text-[10px] text-slate-400">Entered by ${esc(e.created_by_name)} • ${fmtShortDT(e.created_at)}</div>
                    </div>
                    ${canEdit() ? `<button onclick="event.stopPropagation();deleteExpense('${e.id}','${esc(e.title)}')" class="px-2.5 py-1 rounded-lg bg-red-50 text-red-600 font-bold">Delete</button>` : ''}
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
  const today = new Date().toISOString().slice(0, 10);
  const isTanker = p?.category === 'Water Tanker';

  openModal(`
    <h3 class="font-bold text-base">${p ? esc(p.title) : 'Add Expense'}</h3>
    <div class="space-y-2 mt-3 text-xs">
      <div class="grid grid-cols-2 gap-2">
        <div><label class="text-slate-500">Date</label><input id="eDate" type="date" value="${today}" class="w-full h-9 px-2.5 rounded-lg border border-slate-200 mt-0.5"></div>
        <div><label class="text-slate-500">Category</label><select id="eCat" class="w-full h-9 px-2 rounded-lg border border-slate-200 font-bold bg-white mt-0.5">
          <option value="Light Bill" ${p?.category === 'Light Bill' ? 'selected' : ''}>Light Bill</option>
          <option value="Water Tanker" ${isTanker ? 'selected' : ''}>Water Tanker</option>
          <option value="Repair" ${p?.category === 'Repair' ? 'selected' : ''}>Repair</option>
          <option value="Other" ${p?.category === 'Other' ? 'selected' : ''}>Other</option>
        </select></div>
      </div>
      <div><label class="text-slate-500">Title</label><input id="eTitle" type="text" value="${esc(p?.title || '')}" placeholder="Expense description" class="w-full h-9 px-2.5 rounded-lg border border-slate-200 mt-0.5"></div>
      <div class="grid grid-cols-2 gap-2">
        <div><label class="text-slate-500">Amount (₹)</label><input id="eAmt" type="number" value="${p?.amount || ''}" placeholder="0" class="w-full h-9 px-2.5 rounded-lg border border-slate-200 font-bold mt-0.5"></div>
        <div><label class="text-slate-500">Mode</label><select id="eMode" class="w-full h-9 px-2 rounded-lg border border-slate-200 bg-white mt-0.5">
          <option value="UPI" ${p?.mode === 'UPI' ? 'selected' : ''}>UPI</option>
          <option value="Bank" ${p?.mode === 'Bank' ? 'selected' : ''}>Bank</option>
          <option value="Cash" ${p?.mode === 'Cash' ? 'selected' : ''}>Cash</option>
        </select></div>
      </div>
      <div><label class="text-slate-500">Ref / Bill No.</label><input id="eRef" type="text" placeholder="Optional" class="w-full h-9 px-2.5 rounded-lg border border-slate-200 mt-0.5"></div>
      <div><label class="text-slate-500">Note</label><input id="eNote" type="text" value="${esc(p?.note || '')}" placeholder="Optional" class="w-full h-9 px-2.5 rounded-lg border border-slate-200 mt-0.5"></div>
    </div>
    <div class="grid grid-cols-2 gap-2 mt-4">
      <button onclick="closeModal()" class="h-9 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold">Cancel</button>
      <button onclick="saveExpense()" class="h-9 rounded-xl bg-emerald-800 text-white text-xs font-bold">Save Expense</button>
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
  if (!confirm(`Save ${title} (₹${amount})?`)) return;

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
  showToast('Saved');
  await loadData();
}

async function deleteExpense(id, title) {
  if (!confirm(`Delete "${title}"?`)) return;
  const { error } = await sb.from('expenses').delete().eq('id', id);
  if (error) { showToast(error.message); return; }
  await logAudit('Expense', 'DELETE', title, null);
  showToast('Deleted');
  await loadData();
}

// -------------------- STAFF (ORGANIZED & PAGINATED HISTORY) --------------------
function renderStaff() {
  const box = document.getElementById('staffList');
  if (!state.staff.length) {
    box.innerHTML = `<div class="col-span-full bg-white rounded-xl p-5 text-center text-xs text-slate-400 border border-slate-200">No staff added.</div>`;
    return;
  }

  box.innerHTML = state.staff.map(st => {
    const last = state.staffPayments.find(p => p.staff_id === st.id);
    const initials = st.name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
    return `
      <div onclick="openStaffDetail('${st.id}', 6)" class="bg-white rounded-2xl p-3.5 border border-slate-200 shadow-sm flex items-center justify-between gap-2.5 cursor-pointer hover:border-emerald-300 transition">
        <div class="flex items-center gap-3 min-w-0">
          ${st.photo_url
            ? `<img src="${esc(st.photo_url)}" class="w-10 h-10 rounded-full object-cover border border-slate-200 shrink-0">`
            : `<div class="w-10 h-10 rounded-full bg-emerald-100 text-emerald-900 font-bold text-xs flex items-center justify-center shrink-0">${esc(initials)}</div>`}
          <div class="min-w-0">
            <div class="font-bold text-sm text-slate-900 truncate">${esc(st.name)}</div>
            <div class="text-[11px] text-slate-500">${esc(st.role)}</div>
            <div class="text-[10px] text-slate-400 mt-0.5">${last ? `Last: ${fmtINR(last.amount)} (${fmtDate(last.paid_at)})` : 'No salary paid yet'}</div>
          </div>
        </div>
        <div class="text-right shrink-0">
          <div class="font-bold text-sm text-slate-900">${fmtINR(st.current_salary)}</div>
          <div class="text-[10px] text-slate-400">/mo</div>
        </div>
      </div>`;
  }).join('');
}

function openAddStaffModal(editId = null) {
  const st = editId ? state.staff.find(x => x.id === editId) : null;
  openModal(`
    <h3 class="font-bold text-base">${st ? 'Edit Staff' : 'Add Staff'}</h3>
    <div class="space-y-2 mt-3 text-xs">
      <div><label class="text-slate-500">Name</label><input id="stName" type="text" value="${esc(st?.name || '')}" class="w-full h-9 px-2.5 rounded-lg border border-slate-200 mt-0.5"></div>
      <div class="grid grid-cols-2 gap-2">
        <div><label class="text-slate-500">Role</label><input id="stRole" type="text" value="${esc(st?.role || 'Security Guard')}" class="w-full h-9 px-2.5 rounded-lg border border-slate-200 mt-0.5"></div>
        <div><label class="text-slate-500">Salary (₹)</label><input id="stSal" type="number" value="${st?.current_salary || ''}" class="w-full h-9 px-2.5 rounded-lg border border-slate-200 font-bold mt-0.5"></div>
      </div>
      <div><label class="text-slate-500">Phone</label><input id="stPhone" type="text" value="${esc(st?.phone || '')}" class="w-full h-9 px-2.5 rounded-lg border border-slate-200 mt-0.5"></div>
      <div><label class="text-slate-500">Photo URL</label><input id="stPhoto" type="url" value="${esc(st?.photo_url || '')}" placeholder="Optional" class="w-full h-9 px-2.5 rounded-lg border border-slate-200 mt-0.5"></div>
    </div>
    <div class="grid grid-cols-2 gap-2 mt-4">
      <button onclick="closeModal()" class="h-9 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold">Cancel</button>
      <button onclick="saveStaff(${st ? `'${st.id}'` : 'null'})" class="h-9 rounded-xl bg-emerald-800 text-white text-xs font-bold">Save</button>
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
  const st = state.staff.find(x => x.id === staffId);
  if (!st) return;
  const allPays = state.staffPayments.filter(p => p.staff_id === staffId);
  const years = [...new Set(allPays.map(p => p.month_key.slice(0, 4)))];
  const filtered = yearFilter === 'ALL' ? allPays : allPays.filter(p => p.month_key.startsWith(yearFilter));
  const shown = filtered.slice(0, limit);

  openModal(`
    <div class="flex items-center justify-between">
      <div>
        <div class="text-[11px] font-bold text-emerald-700">${esc(st.role)}</div>
        <h3 class="font-bold text-base">${esc(st.name)}</h3>
        <div class="text-xs text-slate-500">${fmtINR(st.current_salary)}/mo${st.phone ? ' • ' + esc(st.phone) : ''}</div>
      </div>
      ${canEdit() ? `<button onclick="openAddStaffModal('${st.id}')" class="px-2.5 py-1 rounded-lg bg-slate-100 text-xs font-bold">Edit</button>` : ''}
    </div>
    ${canEdit() ? `<button onclick="openPaySalaryModal('${st.id}')" class="mt-3 w-full h-9 rounded-xl bg-emerald-800 text-white text-xs font-bold">+ Pay Salary</button>` : ''}
    <div class="mt-3">
      <div class="flex items-center justify-between mb-1.5">
        <span class="text-[11px] font-bold text-slate-400 uppercase">Recent History (${filtered.length})</span>
        ${years.length > 1 ? `
          <select onchange="openStaffDetail('${st.id}', 6, this.value)" class="h-7 px-2 rounded-lg border border-slate-200 text-[11px] font-bold bg-white">
            <option value="ALL" ${yearFilter === 'ALL' ? 'selected' : ''}>All Years</option>
            ${years.map(y => `<option value="${y}" ${yearFilter === y ? 'selected' : ''}>${y}</option>`).join('')}
          </select>` : ''}
      </div>
      <div class="space-y-1.5 max-h-56 overflow-y-auto">
        ${shown.length ? shown.map(p => `
          <div class="p-2 rounded-xl bg-slate-50 border border-slate-200 text-xs">
            <div class="flex justify-between font-bold"><span>${monthLabel(p.month_key)}</span><span class="text-emerald-700">${fmtINR(p.amount)}</span></div>
            <div class="text-[10px] text-slate-500">${esc(p.payment_mode)}${p.ref_number ? ' • ' + esc(p.ref_number) : ''} • ${fmtShortDT(p.paid_at)} • ${esc(p.created_by_name.split(' ')[0])}</div>
          </div>`).join('') : `<div class="text-xs text-slate-400 text-center py-3">No payments yet.</div>`}
      </div>
      ${filtered.length > limit ? `<button onclick="openStaffDetail('${st.id}', ${limit + 12}, '${yearFilter}')" class="mt-2 w-full h-8 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-bold">Load More (${filtered.length - limit} more)</button>` : ''}
    </div>
    <button onclick="closeModal()" class="mt-3 w-full h-9 rounded-xl bg-slate-900 text-white text-xs font-bold">Close</button>
  `);
}

function openPaySalaryModal(staffId) {
  const st = state.staff.find(x => x.id === staffId);
  openModal(`
    <h3 class="font-bold text-base">Pay ${esc(st.name)}</h3>
    <div class="space-y-2 mt-3 text-xs">
      <div class="grid grid-cols-2 gap-2">
        <div><label class="text-slate-500">Month</label><input id="spMonth" type="month" value="${currentMonthKey()}" class="w-full h-9 px-2 rounded-lg border border-slate-200 mt-0.5"></div>
        <div><label class="text-slate-500">Amount (₹)</label><input id="spAmt" type="number" value="${st.current_salary}" class="w-full h-9 px-2.5 rounded-lg border border-slate-200 font-bold mt-0.5"></div>
      </div>
      <div class="grid grid-cols-2 gap-2">
        <div><label class="text-slate-500">Mode</label><select id="spMode" class="w-full h-9 px-2 rounded-lg border border-slate-200 bg-white mt-0.5"><option value="UPI">UPI</option><option value="Cash">Cash</option><option value="Bank">Bank</option></select></div>
        <div><label class="text-slate-500">Ref</label><input id="spRef" type="text" placeholder="Optional" class="w-full h-9 px-2.5 rounded-lg border border-slate-200 mt-0.5"></div>
      </div>
      <div><label class="text-slate-500">Note</label><input id="spNote" type="text" placeholder="Optional" class="w-full h-9 px-2.5 rounded-lg border border-slate-200 mt-0.5"></div>
    </div>
    <div class="grid grid-cols-2 gap-2 mt-4">
      <button onclick="openStaffDetail('${st.id}', 6)" class="h-9 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold">Back</button>
      <button onclick="saveStaffPayment('${st.id}')" class="h-9 rounded-xl bg-emerald-800 text-white text-xs font-bold">Confirm</button>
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
  if (!amount || !confirm(`Pay ₹${amount} to ${st.name}?`)) return;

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

// -------------------- SPECIAL FUNDS --------------------
function renderFunds() {
  const box = document.getElementById('fundsList');
  if (!state.funds.length) {
    box.innerHTML = `<div class="col-span-full bg-white rounded-xl p-5 text-center text-xs text-slate-400 border border-slate-200">No special funds yet.</div>`;
    return;
  }

  box.innerHTML = state.funds.map(f => {
    const contribs = state.fundContribs.filter(c => c.fund_id === f.id);
    const col = contribs.reduce((a, c) => a + Number(c.amount || 0), 0);
    const pct = f.target_amount > 0 ? Math.min(100, Math.round((col / f.target_amount) * 100)) : 0;
    return `
      <div onclick="openFundDetail('${f.id}')" class="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm cursor-pointer hover:border-emerald-300 transition">
        <div class="flex items-center justify-between">
          <div class="font-bold text-sm text-slate-900">${esc(f.title)}</div>
          <span class="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700">${contribs.length} Paid</span>
        </div>
        ${f.description ? `<div class="text-xs text-slate-500 mt-0.5">${esc(f.description)}</div>` : ''}
        <div class="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden my-2.5">
          <div class="h-full bg-emerald-700 rounded-full" style="width:${pct}%"></div>
        </div>
        <div class="flex justify-between text-xs font-bold">
          <span class="text-emerald-800">${fmtINR(col)}</span>
          <span class="text-slate-400">Target ${fmtINR(f.target_amount)}</span>
        </div>
      </div>`;
  }).join('');
}

function openCreateFundModal() {
  openModal(`
    <h3 class="font-bold text-base">New Special Fund</h3>
    <div class="space-y-2 mt-3 text-xs">
      <div><label class="text-slate-500">Title</label><input id="fTitle" type="text" placeholder="Main Gate / Boring" class="w-full h-9 px-2.5 rounded-lg border border-slate-200 mt-0.5"></div>
      <div class="grid grid-cols-2 gap-2">
        <div><label class="text-slate-500">Target (₹)</label><input id="fTarget" type="number" value="24000" class="w-full h-9 px-2.5 rounded-lg border border-slate-200 font-bold mt-0.5"></div>
        <div><label class="text-slate-500">Per Flat (₹)</label><input id="fPerFlat" type="number" value="500" class="w-full h-9 px-2.5 rounded-lg border border-slate-200 font-bold mt-0.5"></div>
      </div>
      <div><label class="text-slate-500">Note</label><input id="fDesc" type="text" placeholder="Optional" class="w-full h-9 px-2.5 rounded-lg border border-slate-200 mt-0.5"></div>
    </div>
    <div class="grid grid-cols-2 gap-2 mt-4">
      <button onclick="closeModal()" class="h-9 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold">Cancel</button>
      <button onclick="saveNewFund()" class="h-9 rounded-xl bg-emerald-800 text-white text-xs font-bold">Create</button>
    </div>
  `);
}

async function saveNewFund() {
  const title = document.getElementById('fTitle').value.trim();
  const target_amount = Number(document.getElementById('fTarget').value) || 0;
  const per_flat_amount = Number(document.getElementById('fPerFlat').value) || 0;
  const description = document.getElementById('fDesc').value.trim();
  if (!title) return;
  const { error } = await sb.from('special_funds').insert({
    title, target_amount, per_flat_amount, description,
    created_by_name: currentProfile.full_name, created_by_email: currentProfile.email
  });
  if (error) { showToast(error.message); return; }
  await logAudit('Fund', 'ADD', `Fund: ${title}`, target_amount);
  closeModal();
  showToast('Created');
  await loadData();
}

function openFundDetail(fundId) {
  const f = state.funds.find(x => x.id === fundId);
  if (!f) return;
  const cMap = {};
  state.fundContribs.filter(c => c.fund_id === fundId).forEach(c => { cMap[c.resident_id] = c; });
  const activeRes = state.residents.filter(r => !r.is_cut);

  openModal(`
    <h3 class="font-bold text-base">${esc(f.title)}</h3>
    <div class="text-[11px] text-slate-500 mb-2.5">Per Flat: ${fmtINR(f.per_flat_amount)}</div>
    <div class="space-y-1.5 max-h-80 overflow-y-auto">
      ${activeRes.map(r => {
        const c = cMap[r.id];
        return `
          <div onclick="${canEdit() ? `recordFundContrib('${f.id}','${r.id}',${f.per_flat_amount})` : ''}" class="p-2 rounded-xl border ${c ? 'bg-emerald-50 border-emerald-200' : 'bg-white border-slate-200'} flex items-center justify-between text-xs cursor-pointer">
            <div><span class="font-bold">${esc(r.wing)}-${esc(r.room)}</span> ${esc(r.name)}</div>
            <span class="font-bold ${c ? 'text-emerald-700' : 'text-red-600'}">${c ? fmtINR(c.amount) + ' ✓' : 'Pending'}</span>
          </div>`;
      }).join('')}
    </div>
    <button onclick="closeModal()" class="mt-3 w-full h-9 rounded-xl bg-slate-900 text-white text-xs font-bold">Close</button>
  `);
}

async function recordFundContrib(fundId, resId, defAmt) {
  const f = state.funds.find(x => x.id === fundId);
  const r = state.residents.find(x => x.id === resId);
  const ex = state.fundContribs.find(c => c.fund_id === fundId && c.resident_id === resId);

  if (ex) {
    if (confirm(`Remove ${r.wing}-${r.room} from ${f.title}?`)) {
      await sb.from('fund_contributions').delete().eq('id', ex.id);
      await logAudit('Fund', 'DELETE', `${f.title}: ${r.wing}-${r.room}`, ex.amount);
      await loadData();
      openFundDetail(fundId);
    }
    return;
  }

  const amtStr = prompt(`Amount for ${r.wing}-${r.room} (${f.title}):`, String(defAmt));
  if (amtStr === null) return;
  const amount = Number(amtStr) || 0;
  if (!amount) return;
  const utr = prompt('UTR / Ref (optional):', '') || '';

  const { error } = await sb.from('fund_contributions').insert({
    fund_id: fundId, resident_id: resId, amount, payment_mode: 'UPI', utr_number: utr.trim(),
    paid_at: new Date().toISOString(),
    created_by_name: currentProfile.full_name, created_by_email: currentProfile.email
  });
  if (error) { showToast(error.message); return; }
  await logAudit('Fund', 'ADD', `${f.title}: ${r.wing}-${r.room}`, amount);
  showToast('Saved');
  await loadData();
  openFundDetail(fundId);
}

// -------------------- REPORTS & TEST EMAIL PAGE --------------------
function renderReportsPage() {
  const pool = new Map();
  pool.set(currentProfile.email, `${currentProfile.full_name} (Me)`);
  state.allowedUsers.filter(u => u.active).forEach(u => {
    if (!pool.has(u.email.toLowerCase())) pool.set(u.email.toLowerCase(), u.full_name || u.email);
  });
  state.residents.filter(r => r.email).forEach(r => {
    if (!pool.has(r.email.toLowerCase())) pool.set(r.email.toLowerCase(), `${r.wing}-${r.room} ${r.name}`);
  });

  const chipsWrap = document.getElementById('emailRecipientChips');
  chipsWrap.innerHTML = [...pool.entries()].map(([em, label]) => {
    const sel = ui.selectedEmailRecipients.has(em);
    return `
      <button onclick="toggleRecipient('${esc(em)}')" class="px-2.5 py-1 rounded-full text-[11px] font-bold border transition ${sel ? 'bg-emerald-800 text-white border-emerald-800' : 'bg-white text-slate-700 border-slate-200'}">
        ${sel ? '✓ ' : ''}${esc(label)}
      </button>`;
  }).join('');

  refreshEmailDraft();
}

function toggleRecipient(em) {
  if (ui.selectedEmailRecipients.has(em)) ui.selectedEmailRecipients.delete(em);
  else ui.selectedEmailRecipients.add(em);
  renderReportsPage();
}

function refreshEmailDraft() {
  const mk = document.getElementById('repMonthPicker').value || currentMonthKey();
  const rate = Number(state.settings.monthly_rate) || 1500;
  const activeRes = state.residents.filter(r => !r.is_cut);
  const pays = state.payments.filter(p => p.month_key === mk);
  const maintIn = pays.reduce((a, p) => a + Number(p.amount || 0), 0);
  const expOut = state.expenses.filter(e => e.month_key === mk).reduce((a, e) => a + Number(e.amount || 0), 0)
    + state.staffPayments.filter(s => s.month_key === mk).reduce((a, s) => a + Number(s.amount || 0), 0);

  document.getElementById('emailSubject').value = `Chamundai Building — Monthly Society Report (${monthLabel(mk)})`;
  document.getElementById('emailBody').value =
`Dear Resident,

Here is the monthly financial summary for Chamundai Building (${monthLabel(mk)}):

• Maintenance Collected: ${fmtINR(maintIn)} (${pays.length}/${activeRes.length} Flats Paid)
• Pending Maintenance: ${fmtINR((activeRes.length - pays.length) * rate)}
• Total Expenses & Salaries: ${fmtINR(expOut)}
• Month Net: ${fmtINR(maintIn - expOut)}

Detailed PDF report is attached for your reference.

Regards,
Chamundai Building Society Committee`;
}

async function sendTestEmail() {
  const recipients = [...ui.selectedEmailRecipients];
  if (!recipients.length) { showToast('Select at least 1 recipient'); return; }
  const subject = document.getElementById('emailSubject').value.trim();
  const body = document.getElementById('emailBody').value.trim();

  try {
    const { data, error } = await sb.functions.invoke('send-monthly-report', {
      body: { to: recipients, subject, text: body }
    });
    if (error) throw error;
    showToast(`Test mail sent to ${recipients.length} recipient(s)`);
  } catch (err) {
    // Fallback if Edge Function not deployed yet
    showToast('Edge Function not deployed yet — opening Mail + PDF');
    openMailClientWithPdf();
  }
}

function openMailClientWithPdf() {
  const recipients = [...ui.selectedEmailRecipients];
  const subject = encodeURIComponent(document.getElementById('emailSubject').value.trim());
  const body = encodeURIComponent(document.getElementById('emailBody').value.trim());
  exportReport('TOTAL', 'PDF');
  window.location.href = `mailto:${recipients.join(',')}?subject=${subject}&body=${body}`;
}

// -------------------- ANALYSIS --------------------
function renderAnalysis() {
  const mk = document.getElementById('anMonthPicker').value || currentMonthKey();
  const mIn = state.payments.filter(p => p.month_key === mk).reduce((a, p) => a + Number(p.amount || 0), 0);
  const mBills = state.expenses.filter(e => e.month_key === mk && e.category !== 'Water Tanker').reduce((a, e) => a + Number(e.amount || 0), 0);
  const mTanker = state.expenses.filter(e => e.month_key === mk && e.category === 'Water Tanker').reduce((a, e) => a + Number(e.amount || 0), 0);
  const mSal = state.staffPayments.filter(s => s.month_key === mk).reduce((a, s) => a + Number(s.amount || 0), 0);
  const mNet = mIn - (mBills + mTanker + mSal);

  document.getElementById('anMonthBox').innerHTML = `
    <div class="p-2.5 rounded-xl bg-emerald-50"><div class="text-slate-500">Maint.</div><div class="font-bold text-sm text-emerald-800">${fmtINR(mIn)}</div></div>
    <div class="p-2.5 rounded-xl bg-red-50"><div class="text-slate-500">Bills</div><div class="font-bold text-sm text-red-700">${fmtINR(mBills)}</div></div>
    <div class="p-2.5 rounded-xl bg-slate-100"><div class="text-slate-500">Tanker</div><div class="font-bold text-sm text-slate-800">${fmtINR(mTanker)}</div></div>
    <div class="p-2.5 rounded-xl bg-amber-50"><div class="text-slate-500">Salary</div><div class="font-bold text-sm text-amber-800">${fmtINR(mSal)}</div></div>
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
    const inc = state.payments.filter(p => p.month_key === m).reduce((a, p) => a + Number(p.amount || 0), 0);
    const out = state.expenses.filter(e => e.month_key === m).reduce((a, e) => a + Number(e.amount || 0), 0)
      + state.staffPayments.filter(s => s.month_key === m).reduce((a, s) => a + Number(s.amount || 0), 0);
    fyIn += inc; fyOut += out;
    if (!inc && !out) return '';
    return `<tr class="border-b border-slate-100"><td class="py-1.5 font-medium">${monthLabel(m)}</td><td class="py-1.5 text-right text-emerald-700 font-bold">${fmtINR(inc)}</td><td class="py-1.5 text-right text-red-600 font-bold">${fmtINR(out)}</td><td class="py-1.5 text-right font-bold">${fmtINR(inc - out)}</td></tr>`;
  }).join('');

  document.getElementById('fySummaryBox').innerHTML = `
    <div class="p-2 rounded-xl bg-emerald-50"><div class="text-[10px] text-slate-500">In</div><div class="font-bold text-emerald-800">${fmtINR(fyIn)}</div></div>
    <div class="p-2 rounded-xl bg-red-50"><div class="text-[10px] text-slate-500">Out</div><div class="font-bold text-red-700">${fmtINR(fyOut)}</div></div>
    <div class="p-2 rounded-xl bg-slate-100"><div class="text-[10px] text-slate-500">Net</div><div class="font-bold text-slate-900">${fmtINR(fyIn - fyOut)}</div></div>`;

  document.getElementById('fyTableWrap').innerHTML = rows
    ? `<table class="w-full text-xs mt-1"><thead class="text-slate-400 border-b"><tr><th class="text-left py-1">Month</th><th class="text-right">In</th><th class="text-right">Out</th><th class="text-right">Net</th></tr></thead><tbody>${rows}</tbody></table>`
    : `<div class="text-xs text-slate-400 text-center py-2">No data in this FY.</div>`;
}

// -------------------- ACTIVITY LOG --------------------
function setAuditTab(tab) {
  ui.auditTab = tab;
  document.getElementById('btnAuditEntries').className = tab === 'entries' ? 'px-3 py-1 bg-slate-900 text-white' : 'px-3 py-1 bg-white text-slate-700';
  document.getElementById('btnAuditLogins').className = tab === 'logins' ? 'px-3 py-1 bg-slate-900 text-white' : 'px-3 py-1 bg-white text-slate-700';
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
      <div class="bg-white rounded-xl px-3 py-2 border border-slate-200 flex items-center justify-between text-xs">
        <div class="min-w-0">
          <div class="font-bold text-slate-900 truncate">${esc(l.user_name)}</div>
          <div class="text-[10px] text-slate-400 truncate">${esc(l.user_email)}</div>
        </div>
        <div class="text-[10px] font-bold text-emerald-700 shrink-0">${fmtShortDT(l.logged_in_at)}</div>
      </div>`).join('') : `<div class="bg-white rounded-xl p-5 text-center text-xs text-slate-400">No logins.</div>`;
    return;
  }

  const list = state.auditLogs.filter(a =>
    (mod === 'ALL' || a.module === mod) &&
    (userF === 'ALL' || a.actor_email.toLowerCase() === userF.toLowerCase()) &&
    (!q || `${a.module} ${a.action} ${a.summary} ${a.actor_name}`.toLowerCase().includes(q))
  );

  box.innerHTML = list.length ? list.map(a => `
    <div class="bg-white rounded-xl px-3 py-2 border border-slate-200 flex items-center justify-between gap-2 text-xs">
      <div class="min-w-0">
        <div class="font-bold text-slate-900 truncate">
          <span class="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 mr-1">${esc(a.module)}</span>${esc(a.summary)}
        </div>
        <div class="text-[10px] text-slate-400 mt-0.5">${esc(a.actor_name)} • ${esc(a.action)} • ${fmtShortDT(a.created_at)}</div>
      </div>
      ${a.amount ? `<div class="font-bold text-xs text-slate-800 shrink-0">${fmtINR(a.amount)}</div>` : ''}
    </div>`).join('') : `<div class="bg-white rounded-xl p-5 text-center text-xs text-slate-400">No activity.</div>`;
}

// -------------------- USERS & APPROVALS --------------------
function renderUsers() {
  const pending = state.allowedUsers.filter(u => !u.active);
  const active = state.allowedUsers.filter(u => u.active);

  document.getElementById('pendingRequestsWrap').classList.toggle('hidden', pending.length === 0);
  document.getElementById('pendingRequestsList').innerHTML = pending.map(u => `
    <div class="bg-white rounded-xl p-2.5 border border-amber-200 text-xs space-y-2">
      <div><div class="font-bold text-slate-900">${esc(u.full_name || u.email)}</div><div class="text-[11px] text-slate-500">${esc(u.email)}</div></div>
      <div class="grid grid-cols-3 gap-1.5">
        <button onclick="approveUser('${u.id}','${esc(u.email)}','editor')" class="h-8 rounded-lg bg-emerald-800 text-white text-[11px] font-bold">Allow Editor</button>
        <button onclick="approveUser('${u.id}','${esc(u.email)}','viewer')" class="h-8 rounded-lg bg-slate-800 text-white text-[11px] font-bold">Allow Viewer</button>
        <button onclick="removeAllowedUser('${u.id}','${esc(u.email)}')" class="h-8 rounded-lg bg-red-50 text-red-600 text-[11px] font-bold">Reject</button>
      </div>
    </div>`).join('');

  document.getElementById('usersList').innerHTML = active.map(u => `
    <div class="bg-white rounded-xl px-3 py-2.5 border border-slate-200 flex items-center justify-between text-xs">
      <div class="min-w-0">
        <div class="font-bold text-slate-900 truncate">${esc(u.full_name || u.email)}</div>
        <div class="text-[10px] text-slate-500 truncate">${esc(u.email)}</div>
      </div>
      <div class="flex items-center gap-2 shrink-0">
        <span class="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-emerald-50 text-emerald-800">${esc(u.role)}</span>
        ${u.email.toLowerCase() !== currentProfile.email ? `<button onclick="removeAllowedUser('${u.id}','${esc(u.email)}')" class="text-red-600 font-bold text-[11px]">Remove</button>` : ''}
      </div>
    </div>`).join('');
}

async function approveUser(id, email, role) {
  if (!isAdmin()) return;
  const { error } = await sb.from('allowed_users').update({ active: true, role, added_by_email: currentProfile.email }).eq('id', id);
  if (error) { showToast(error.message); return; }
  await logAudit('Access', 'UPDATE', `Approved ${email} (${role})`, null);
  showToast('Approved');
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
  if (!isAdmin() || !confirm(`Remove ${email}?`)) return;
  await sb.from('allowed_users').delete().eq('id', id);
  await logAudit('Access', 'DELETE', `Removed ${email}`, null);
  showToast('Removed');
  await loadData();
}

// -------------------- SETTINGS --------------------
function renderSettings() {
  document.getElementById('setOpeningBal').value = state.settings.opening_balance || 0;
  document.getElementById('setMonthlyRate').value = state.settings.monthly_rate || 1500;
  renderSettingsResidents();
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

function renderSettingsResidents() {
  const q = (document.getElementById('resEmailSearch').value || '').trim().toLowerCase();
  const list = state.residents.filter(r => !q || `${r.wing}-${r.room} ${r.name} ${r.email}`.toLowerCase().includes(q));
  document.getElementById('settingsResList').innerHTML = list.map(r => `
    <div onclick="${canEdit() ? `openEditResident('${r.id}')` : ''}" class="px-2.5 py-2 rounded-xl border border-slate-200 flex items-center justify-between text-xs cursor-pointer ${r.is_cut ? 'opacity-50 line-through' : ''}">
      <div class="min-w-0">
        <div class="font-bold text-slate-900">${esc(r.wing)}-${esc(r.room)} • ${esc(r.name)}</div>
        ${r.email ? `<div class="text-[10px] text-slate-500 truncate">${esc(r.email)}</div>` : ''}
      </div>
      <span class="text-[10px] font-bold text-emerald-700 shrink-0">Edit</span>
    </div>`).join('');
}

function openEditResident(id) {
  const r = state.residents.find(x => x.id === id);
  openModal(`
    <div class="text-xs font-bold text-emerald-700">${esc(r.wing)}-${esc(r.room)}</div>
    <h3 class="font-bold text-base">Edit Resident</h3>
    <div class="space-y-2 mt-3 text-xs">
      <div><label class="text-slate-500">Name</label><input id="erName" type="text" value="${esc(r.name)}" class="w-full h-9 px-2.5 rounded-lg border border-slate-200 mt-0.5"></div>
      <div><label class="text-slate-500">Email</label><input id="erEmail" type="email" value="${esc(r.email)}" class="w-full h-9 px-2.5 rounded-lg border border-slate-200 mt-0.5"></div>
      <div><label class="text-slate-500">Phone</label><input id="erPhone" type="text" value="${esc(r.phone)}" class="w-full h-9 px-2.5 rounded-lg border border-slate-200 mt-0.5"></div>
      <label class="flex items-center gap-2 pt-1 font-medium text-red-700">
        <input id="erCut" type="checkbox" ${r.is_cut ? 'checked' : ''} class="w-4 h-4"> Exclude / Cut Flat
      </label>
    </div>
    <div class="grid grid-cols-2 gap-2 mt-4">
      <button onclick="closeModal()" class="h-9 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold">Cancel</button>
      <button onclick="saveResident('${r.id}')" class="h-9 rounded-xl bg-emerald-800 text-white text-xs font-bold">Save</button>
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
function exportReport(type, format) {
  const mk = document.getElementById('repMonthPicker')?.value || currentMonthKey();
  const rate = Number(state.settings.monthly_rate) || 1500;
  const activeRes = state.residents.filter(r => !r.is_cut);
  const payMap = {};
  state.payments.filter(p => p.month_key === mk).forEach(p => { payMap[p.resident_id] = p; });

  const paidRows = activeRes.filter(r => payMap[r.id]);
  const pendingRows = activeRes.filter(r => !payMap[r.id]);
  const colAmt = paidRows.reduce((a, r) => a + Number(payMap[r.id].amount || 0), 0);
  const penAmt = pendingRows.length * rate;

  if (format === 'IMG') {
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
    return;
  }

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  doc.setFillColor(type === 'PENDING' ? 185 : 6, type === 'PENDING' ? 28 : 95, type === 'PENDING' ? 28 : 70);
  doc.rect(0, 0, 210, 24, 'F');
  doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'bold'); doc.setFontSize(14);
  doc.text('Chamundai Building — Maintenance', 105, 10, { align: 'center' });
  doc.setFontSize(9);
  doc.text(`${type} • ${monthLabel(mk)} | Collected: Rs. ${colAmt.toLocaleString('en-IN')} | Pending: Rs. ${penAmt.toLocaleString('en-IN')}`, 105, 18, { align: 'center' });

  const targetRows = type === 'PAID' ? paidRows : (type === 'PENDING' ? pendingRows : [...paidRows, ...pendingRows]);
  doc.autoTable({
    startY: 30,
    head: [['#', 'Flat', 'Resident', 'UTR / Mode', 'By', 'Status']],
    body: targetRows.map((r, i) => {
      const p = payMap[r.id];
      return [i + 1, `${r.wing}-${r.room}`, r.name, p ? (p.utr_number || p.payment_mode) : '-', p ? p.created_by_name.split(' ')[0] : '-', p ? `PAID Rs.${p.amount}` : `PENDING Rs.${rate}`];
    }),
    theme: 'grid',
    headStyles: { fillColor: type === 'PENDING' ? [220, 38, 38] : [6, 95, 70], fontSize: 9 },
    styles: { fontSize: 8.5, cellPadding: 2.5 }
  });
  doc.save(`Chamundai_${type}_${mk}.pdf`);
  showToast('PDF downloaded');
}

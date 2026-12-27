// ============================================================
// CHAMUNDAI BUILDING SOCIETY MANAGER — MAIN APP (SUPABASE)
// ============================================================

let sb = null;
let currentUser = null;
let currentProfile = null; // { email, full_name, role }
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

let ui = {
  view: 'home',
  maintView: 'cards',
  maintWing: 'ALL',
  auditTab: 'entries'
};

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
  return new Date(y, m - 1, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
}

function fmtDateTime(iso) {
  if (!iso) return '-';
  const d = new Date(iso);
  return d.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true });
}

function fmtDate(iso) {
  if (!iso) return '-';
  const d = new Date(iso);
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function nowLocalInput() {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth()+1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

function canEdit() {
  return currentProfile && (currentProfile.role === 'admin' || currentProfile.role === 'editor');
}

function isAdmin() {
  return currentProfile && currentProfile.role === 'admin';
}

function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.remove('opacity-0', 'translate-y-2');
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => {
    el.classList.add('opacity-0', 'translate-y-2');
  }, 2400);
}

function sortResidents(list) {
  return [...list].sort((a, b) => {
    const w = String(a.wing).localeCompare(String(b.wing));
    if (w !== 0) return w;
    return String(a.room).localeCompare(String(b.room), 'en', { numeric: true });
  });
}

// -------------------- BOOT & GOOGLE AUTH --------------------
window.addEventListener('DOMContentLoaded', initApp);

async function initApp() {
  const cfg = window.APP_CONFIG || {};
  const isConfigured = cfg.SUPABASE_URL && !cfg.SUPABASE_URL.includes('YOUR_PROJECT_ID') && cfg.SUPABASE_ANON_KEY && !cfg.SUPABASE_ANON_KEY.includes('YOUR_SUPABASE');

  if (!isConfigured) {
    document.getElementById('bootScreen').classList.add('hidden');
    document.getElementById('loginScreen').classList.remove('hidden');
    document.getElementById('configWarning').classList.remove('hidden');
    return;
  }

  sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);

  const { data: { session } } = await sb.auth.getSession();
  if (!session) {
    document.getElementById('bootScreen').classList.add('hidden');
    document.getElementById('loginScreen').classList.remove('hidden');
    return;
  }

  await handleSignedIn(session.user);
}

async function signInWithGoogle() {
  if (!sb) {
    showToast('Please configure js/config.js first');
    return;
  }
  const { error } = await sb.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: window.location.origin + window.location.pathname }
  });
  if (error) showToast('Login failed: ' + error.message);
}

async function signOut() {
  sessionStorage.removeItem('chamundai_login_logged');
  if (sb) await sb.auth.signOut();
  window.location.reload();
}

async function handleSignedIn(user) {
  currentUser = user;
  const email = (user.email || '').toLowerCase();
  const fullName = user.user_metadata?.full_name || email.split('@')[0];
  const avatar = user.user_metadata?.avatar_url || '';

  const { data: allowed, error } = await sb
    .from('allowed_users')
    .select('*')
    .ilike('email', email)
    .eq('active', true)
    .maybeSingle();

  if (error || !allowed) {
    document.getElementById('bootScreen').classList.add('hidden');
    document.getElementById('blockedEmail').textContent = email;
    document.getElementById('blockedScreen').classList.remove('hidden');
    return;
  }

  currentProfile = {
    email,
    full_name: allowed.full_name || fullName,
    role: allowed.role,
    avatar
  };

  // Log Google login once per browser session
  if (!sessionStorage.getItem('chamundai_login_logged')) {
    await sb.from('login_logs').insert({
      user_email: email,
      user_name: currentProfile.full_name,
      avatar_url: avatar,
      device_info: navigator.userAgent.slice(0, 120)
    });
    sessionStorage.setItem('chamundai_login_logged', '1');
  }

  // Setup header & sidebar user info
  if (avatar) {
    const img = document.getElementById('userAvatar');
    img.src = avatar;
    img.classList.remove('hidden');
  }
  document.getElementById('sideUserInfo').textContent = `${currentProfile.full_name} (${email})`;
  document.getElementById('sideRoleBadge').textContent = currentProfile.role;
  if (isAdmin()) document.getElementById('sideUsersBtn').classList.remove('hidden');
  if (!canEdit()) {
    document.querySelectorAll('.edit-only').forEach(el => el.classList.add('hidden'));
  }

  // Default month pickers
  const curMk = currentMonthKey();
  document.getElementById('maintMonthPicker').value = curMk;
  document.getElementById('expMonthPicker').value = curMk;
  document.getElementById('anMonthPicker').value = curMk;

  // Populate FY select
  const fySel = document.getElementById('fySelect');
  const nowY = new Date().getFullYear();
  const curFyStart = (new Date().getMonth() + 1) >= 4 ? nowY : nowY - 1;
  fySel.innerHTML = [curFyStart, curFyStart - 1, curFyStart + 1]
    .map(y => `<option value="${y}">FY ${y}-${String(y + 1).slice(-2)}</option>`)
    .join('');
  fySel.value = String(curFyStart);

  await refreshAll(false);

  document.getElementById('bootScreen').classList.add('hidden');
  document.getElementById('appShell').classList.remove('hidden');
  showView('home');
}

async function refreshAll(notify) {
  const spin = document.getElementById('syncSpin');
  spin.classList.add('inline-block', 'animate-spin');

  try {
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
      sb.from('login_logs').select('*').order('logged_in_at', { ascending: false }).limit(80),
      sb.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(120),
      sb.from('allowed_users').select('*').order('created_at', { ascending: true })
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

    document.getElementById('headerSub').textContent =
      `Synced ${new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })}`;

    renderCurrentView();
    if (notify) showToast('Synced with Supabase');
  } catch (err) {
    showToast('Sync error: ' + err.message);
  } finally {
    spin.classList.remove('animate-spin');
  }
}

async function logAudit(module, action, summary, amount = null) {
  if (!canEdit()) return;
  await sb.from('audit_logs').insert({
    module,
    action,
    summary,
    amount,
    actor_name: currentProfile.full_name,
    actor_email: currentProfile.email
  });
}

// -------------------- NAVIGATION --------------------
function showView(name) {
  ui.view = name;
  document.querySelectorAll('main > section').forEach(s => s.classList.add('hidden'));
  const sec = document.getElementById('view-' + name);
  if (sec) sec.classList.remove('hidden');

  document.querySelectorAll('.bnav-btn').forEach(btn => {
    const active = btn.dataset.nav === name;
    btn.classList.toggle('text-emerald-700', active);
    btn.classList.toggle('font-bold', active);
    btn.classList.toggle('text-slate-500', !active);
  });

  renderCurrentView();
}

function renderCurrentView() {
  if (ui.view === 'home') renderHome();
  else if (ui.view === 'maintenance') renderMaintenance();
  else if (ui.view === 'expenses') renderExpenses();
  else if (ui.view === 'staff') renderStaff();
  else if (ui.view === 'funds') renderFunds();
  else if (ui.view === 'analysis') renderAnalysis();
  else if (ui.view === 'audit') renderAudit();
  else if (ui.view === 'users') renderUsers();
  else if (ui.view === 'settings') renderSettings();
}

function openSidebar() { document.getElementById('sidebarOverlay').classList.remove('hidden'); }
function closeSidebar() { document.getElementById('sidebarOverlay').classList.add('hidden'); }
function navFromSide(v) { closeSidebar(); showView(v); }

function openModal(html) {
  document.getElementById('modalCard').innerHTML = html;
  document.getElementById('modalOverlay').classList.remove('hidden');
}
function closeModal() {
  document.getElementById('modalOverlay').classList.add('hidden');
}

// -------------------- HOME DASHBOARD --------------------
function renderHome() {
  const opening = Number(state.settings.opening_balance) || 0;
  const rate = Number(state.settings.monthly_rate) || 1500;
  const totalMaintIn = state.payments.reduce((a, p) => a + Number(p.amount || 0), 0);
  const totalFundsIn = state.fundContribs.reduce((a, c) => a + Number(c.amount || 0), 0);
  const totalExpOut = state.expenses.reduce((a, e) => a + Number(e.amount || 0), 0);
  const totalSalOut = state.staffPayments.reduce((a, s) => a + Number(s.amount || 0), 0);

  const inflow = opening + totalMaintIn + totalFundsIn;
  const outflow = totalExpOut + totalSalOut;
  const netBalance = inflow - outflow;

  document.getElementById('todayDateBadge').textContent = 'As on ' + fmtDate(new Date().toISOString());
  document.getElementById('totalBalanceVal').textContent = fmtINR(netBalance);
  document.getElementById('balanceBreakdown').innerHTML = `<span>Total In: ${fmtINR(inflow)}</span><span>Total Out: ${fmtINR(outflow)}</span>`;

  // Current Month Maintenance
  const curMk = currentMonthKey();
  const activeRes = state.residents.filter(r => !r.is_cut);
  const curPays = state.payments.filter(p => p.month_key === curMk);
  const curPaidIds = new Set(curPays.map(p => p.resident_id));
  const curCol = curPays.reduce((a, p) => a + Number(p.amount || 0), 0);
  const curPendingCnt = activeRes.filter(r => !curPaidIds.has(r.id)).length;
  const curPenAmt = curPendingCnt * rate;
  const pct = activeRes.length ? Math.round(((activeRes.length - curPendingCnt) / activeRes.length) * 100) : 0;

  document.getElementById('curMonthLabel').textContent = monthLabel(curMk);
  document.getElementById('curMaintFlats').textContent = `${activeRes.length - curPendingCnt} / ${activeRes.length} Paid`;
  document.getElementById('curMaintBar').style.width = `${pct}%`;
  document.getElementById('curMaintCol').textContent = fmtINR(curCol);
  document.getElementById('curMaintPen').textContent = fmtINR(curPenAmt);

  // Last Month Auto-Rollover Summary
  const lastMk = prevMonthKey(curMk);
  const lastIn = state.payments.filter(p => p.month_key === lastMk).reduce((a, p) => a + Number(p.amount || 0), 0);
  const lastExp = state.expenses.filter(e => e.month_key === lastMk).reduce((a, e) => a + Number(e.amount || 0), 0)
    + state.staffPayments.filter(s => s.month_key === lastMk).reduce((a, s) => a + Number(s.amount || 0), 0);
  const lastNet = lastIn - lastExp;

  document.getElementById('lastMonthLabel').textContent = monthLabel(lastMk);
  document.getElementById('lastMonthIn').textContent = fmtINR(lastIn);
  document.getElementById('lastMonthOut').textContent = fmtINR(lastExp);
  const netBadge = document.getElementById('lastMonthNet');
  netBadge.textContent = `Net: ${lastNet >= 0 ? '+' : ''}${fmtINR(lastNet)}`;
  netBadge.className = `text-xs font-bold px-2.5 py-1 rounded-full ${lastNet >= 0 ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-700'}`;
}

// -------------------- MAINTENANCE --------------------
function setMaintView(mode) {
  ui.maintView = mode;
  document.getElementById('btnViewCards').className = mode === 'cards' ? 'px-3 py-1.5 bg-emerald-700 text-white' : 'px-3 py-1.5 bg-white text-slate-700';
  document.getElementById('btnViewTable').className = mode === 'table' ? 'px-3 py-1.5 bg-emerald-700 text-white' : 'px-3 py-1.5 bg-white text-slate-700';
  renderMaintenance();
}

function setMaintWing(w) {
  ui.maintWing = w;
  document.querySelectorAll('.mw-chip').forEach(btn => {
    const act = btn.dataset.wing === w;
    btn.className = act ? 'mw-chip px-3 py-1 rounded-full text-xs font-bold bg-slate-900 text-white' : 'mw-chip px-3 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-700';
  });
  renderMaintenance();
}

function renderMaintenance() {
  const mk = document.getElementById('maintMonthPicker').value || currentMonthKey();
  const q = (document.getElementById('maintSearch').value || '').trim().toLowerCase();
  const statusF = document.getElementById('maintStatusFilter').value;
  const rate = Number(state.settings.monthly_rate) || 1500;

  const payMap = {};
  state.payments.filter(p => p.month_key === mk).forEach(p => { payMap[p.resident_id] = p; });

  const list = state.residents.filter(r => {
    if (r.is_cut) return false;
    if (ui.maintWing !== 'ALL' && r.wing !== ui.maintWing) return false;
    const pay = payMap[r.id];
    if (statusF === 'PAID' && !pay) return false;
    if (statusF === 'PENDING' && pay) return false;
    if (q) {
      const hay = `${r.name} ${r.room} ${r.wing} ${pay?.utr_number || ''} ${pay?.note || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const paidCnt = list.filter(r => payMap[r.id]).length;
  document.getElementById('maintSummaryStrip').textContent = `${monthLabel(mk)} • Showing ${list.length} flats (${paidCnt} Paid, ${list.length - paidCnt} Pending)`;

  const box = document.getElementById('maintContainer');
  if (!list.length) {
    box.innerHTML = `<div class="bg-white rounded-xl p-6 text-center text-xs text-slate-400 border border-slate-200">No flats match this filter.</div>`;
    return;
  }

  if (ui.maintView === 'table') {
    box.innerHTML = `
      <div class="bg-white rounded-xl border border-slate-200 overflow-x-auto">
        <table class="w-full text-left text-[11px]">
          <thead class="bg-slate-800 text-white">
            <tr>
              <th class="p-2">Flat</th>
              <th class="p-2">Resident</th>
              <th class="p-2">Status / UTR</th>
              <th class="p-2">By</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            ${list.map(r => {
              const p = payMap[r.id];
              return `
                <tr onclick="openMaintModal('${r.id}','${mk}')" class="${p ? 'bg-emerald-50/50' : ''} cursor-pointer">
                  <td class="p-2 font-bold whitespace-nowrap">${esc(r.wing)}-${esc(r.room)}</td>
                  <td class="p-2 font-semibold">${esc(r.name)}</td>
                  <td class="p-2">
                    ${p
                      ? `<span class="text-emerald-700 font-bold">${fmtINR(p.amount)}</span><div class="text-[10px] text-slate-500">${esc(p.utr_number || p.payment_mode)} • ${fmtDate(p.paid_at)}</div>`
                      : `<span class="text-red-600 font-bold">Pending (${fmtINR(rate)})</span>`}
                  </td>
                  <td class="p-2 text-[10px] text-slate-500">${p ? esc(p.created_by_name) : '-'}</td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>`;
    return;
  }

  box.innerHTML = list.map(r => {
    const p = payMap[r.id];
    return `
      <div onclick="openMaintModal('${r.id}','${mk}')" class="bg-white rounded-xl p-3 border ${p ? 'border-emerald-200 bg-emerald-50/30' : 'border-slate-200'} flex items-center justify-between gap-2 cursor-pointer">
        <div class="min-w-0">
          <div class="flex items-center gap-1.5">
            <span class="text-[10px] font-bold px-1.5 py-0.5 rounded ${r.wing === 'A' ? 'bg-blue-100 text-blue-800' : 'bg-amber-100 text-amber-800'}">${esc(r.wing)}-${esc(r.room)}</span>
            <span class="font-bold text-sm text-slate-900 truncate">${esc(r.name)}</span>
          </div>
          ${p
            ? `<div class="text-[11px] text-slate-500 mt-1 truncate">${esc(p.payment_mode)}${p.utr_number ? ' • UTR: ' + esc(p.utr_number) : ''} • ${fmtDateTime(p.paid_at)}</div>
               <div class="text-[10px] text-emerald-700 font-semibold mt-0.5">Entered by ${esc(p.created_by_name)}${p.note ? ' • ' + esc(p.note) : ''}</div>`
            : `<div class="text-[11px] text-slate-400 mt-0.5">Society Account • Tap to mark Paid</div>`}
        </div>
        <span class="shrink-0 px-2.5 py-1 rounded-full text-xs font-bold ${p ? 'bg-emerald-100 text-emerald-800' : 'bg-red-50 text-red-600'}">
          ${p ? fmtINR(p.amount) + ' ✓' : fmtINR(rate)}
        </span>
      </div>
    `;
  }).join('');
}

function openMaintModal(resId, mk) {
  const r = state.residents.find(x => x.id === resId);
  if (!r) return;
  const existing = state.payments.find(p => p.resident_id === resId && p.month_key === mk);
  const rate = Number(state.settings.monthly_rate) || 1500;

  if (!canEdit()) {
    openModal(`
      <div class="text-xs font-bold text-emerald-700">${esc(r.wing)}-${esc(r.room)} • ${monthLabel(mk)}</div>
      <h3 class="font-heading font-bold text-lg mt-0.5">${esc(r.name)}</h3>
      <div class="mt-3 text-xs space-y-1.5 text-slate-700">
        ${existing
          ? `<div><strong>Status:</strong> Paid (${fmtINR(existing.amount)})</div>
             <div><strong>Mode / UTR:</strong> ${esc(existing.payment_mode)} ${existing.utr_number ? '• ' + esc(existing.utr_number) : ''}</div>
             <div><strong>Paid At:</strong> ${fmtDateTime(existing.paid_at)}</div>
             <div><strong>Entered By:</strong> ${esc(existing.created_by_name)} (${esc(existing.created_by_email)})</div>
             ${existing.note ? `<div><strong>Note:</strong> ${esc(existing.note)}</div>` : ''}`
          : `<div class="text-red-600 font-semibold">Pending (${fmtINR(rate)})</div>`}
      </div>
      <button onclick="closeModal()" class="mt-4 w-full h-10 rounded-xl bg-slate-900 text-white text-xs font-bold">Close</button>
    `);
    return;
  }

  openModal(`
    <div class="text-xs font-bold text-emerald-700">Wing ${esc(r.wing)} • Room ${esc(r.room)} • ${monthLabel(mk)}</div>
    <h3 class="font-heading font-bold text-lg text-slate-900 mt-0.5">${esc(r.name)}</h3>
    <div class="space-y-2.5 mt-3 text-xs">
      <div class="grid grid-cols-2 gap-2">
        <div>
          <label class="font-semibold text-slate-500">Amount (₹)</label>
          <input id="mAmt" type="number" value="${existing ? existing.amount : rate}" class="w-full h-9 px-2.5 rounded-lg border border-slate-300 font-bold mt-1">
        </div>
        <div>
          <label class="font-semibold text-slate-500">Mode</label>
          <select id="mMode" class="w-full h-9 px-2 rounded-lg border border-slate-300 font-bold bg-white mt-1">
            <option value="UPI" ${existing?.payment_mode === 'UPI' ? 'selected' : ''}>UPI</option>
            <option value="Bank" ${existing?.payment_mode === 'Bank' ? 'selected' : ''}>Bank Transfer</option>
            <option value="Cash" ${existing?.payment_mode === 'Cash' ? 'selected' : ''}>Cash</option>
          </select>
        </div>
      </div>
      <div>
        <label class="font-semibold text-slate-500">UTR / Transaction ID</label>
        <input id="mUtr" type="text" value="${esc(existing?.utr_number || '')}" placeholder="e.g. 436120987654" class="w-full h-9 px-2.5 rounded-lg border border-slate-300 mt-1">
      </div>
      <div>
        <label class="font-semibold text-slate-500">Payment Date &amp; Time</label>
        <input id="mPaidAt" type="datetime-local" value="${existing ? existing.paid_at.slice(0, 16) : nowLocalInput()}" class="w-full h-9 px-2.5 rounded-lg border border-slate-300 mt-1">
      </div>
      <div>
        <label class="font-semibold text-slate-500">Note (Optional)</label>
        <input id="mNote" type="text" value="${esc(existing?.note || '')}" placeholder="Any remark..." class="w-full h-9 px-2.5 rounded-lg border border-slate-300 mt-1">
      </div>
      ${existing ? `<div class="text-[11px] text-slate-400">Last updated by ${esc(existing.created_by_name)}</div>` : ''}
    </div>
    <div class="grid grid-cols-2 gap-2 mt-4">
      <button onclick="closeModal()" class="h-10 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold">Cancel</button>
      <button onclick="saveMaintPayment('${r.id}','${mk}',${existing ? `'${existing.id}'` : 'null'})" class="h-10 rounded-xl bg-emerald-700 text-white text-xs font-bold">Save Paid</button>
    </div>
    ${existing ? `<button onclick="deleteMaintPayment('${existing.id}','${esc(r.wing)}-${esc(r.room)} ${esc(r.name)}','${mk}')" class="mt-2 w-full h-9 rounded-xl bg-red-50 text-red-600 text-xs font-bold border border-red-200">Revert to Pending</button>` : ''}
  `);
}

async function saveMaintPayment(resId, mk, existingId) {
  const r = state.residents.find(x => x.id === resId);
  const amount = Number(document.getElementById('mAmt').value) || 0;
  const payment_mode = document.getElementById('mMode').value;
  const utr_number = document.getElementById('mUtr').value.trim();
  const paid_at = new Date(document.getElementById('mPaidAt').value || Date.now()).toISOString();
  const note = document.getElementById('mNote').value.trim();

  if (!confirm(`Confirm saving ₹${amount} maintenance for ${r.wing}-${r.room} (${r.name})?`)) return;

  const payload = {
    resident_id: resId,
    month_key: mk,
    amount,
    payment_mode,
    utr_number,
    paid_at,
    note,
    created_by_name: currentProfile.full_name,
    created_by_email: currentProfile.email
  };

  const { error } = existingId
    ? await sb.from('maintenance_payments').update(payload).eq('id', existingId)
    : await sb.from('maintenance_payments').insert(payload);

  if (error) { showToast('Error: ' + error.message); return; }
  await logAudit('Maintenance', existingId ? 'UPDATE' : 'ADD', `${r.wing}-${r.room} ${r.name} (${mk})${utr_number ? ' UTR:' + utr_number : ''}`, amount);
  closeModal();
  showToast('Payment saved');
  await refreshAll(false);
}

async function deleteMaintPayment(payId, label, mk) {
  if (!confirm(`Revert ${label} (${mk}) back to Pending?`)) return;
  const { error } = await sb.from('maintenance_payments').delete().eq('id', payId);
  if (error) { showToast('Error: ' + error.message); return; }
  await logAudit('Maintenance', 'DELETE', `Reverted ${label} (${mk}) to Pending`, null);
  closeModal();
  showToast('Marked Pending');
  await refreshAll(false);
}

// -------------------- EXPENSES & WATER TANKER --------------------
function renderExpenses() {
  const mk = document.getElementById('expMonthPicker').value || currentMonthKey();
  const cat = document.getElementById('expCatFilter').value;

  const list = state.expenses.filter(e => e.month_key === mk && (cat === 'ALL' || e.category === cat));
  const total = list.reduce((a, e) => a + Number(e.amount || 0), 0);
  const tankers = list.filter(e => e.category === 'Water Tanker').reduce((a, e) => a + Number(e.tanker_qty || 1), 0);

  document.getElementById('expMonthTotal').textContent =
    `${monthLabel(mk)} • Total: ${fmtINR(total)}` + (tankers ? ` • ${tankers} Tankers` : '');

  const box = document.getElementById('expList');
  if (!list.length) {
    box.innerHTML = `<div class="bg-white rounded-xl p-6 text-center text-xs text-slate-400 border border-slate-200">No expenses logged for ${monthLabel(mk)}.</div>`;
    return;
  }

  box.innerHTML = list.map(e => `
    <div class="bg-white rounded-xl p-3 border border-slate-200 flex items-start justify-between gap-2">
      <div class="min-w-0">
        <div class="flex items-center gap-1.5">
          <span class="text-[10px] font-bold px-2 py-0.5 rounded-full ${e.category === 'Water Tanker' ? 'bg-sky-100 text-sky-800' : 'bg-slate-100 text-slate-700'}">${esc(e.category)}</span>
          <span class="text-[11px] text-slate-400">${fmtDate(e.expense_date)}</span>
        </div>
        <div class="font-bold text-sm text-slate-900 mt-1">${esc(e.title)}</div>
        ${e.note ? `<div class="text-[11px] text-slate-500 mt-0.5">${esc(e.note)}</div>` : ''}
        <div class="text-[10px] text-slate-400 mt-1">By ${esc(e.created_by_name)}${e.ref_number ? ' • Ref: ' + esc(e.ref_number) : ''}</div>
      </div>
      <div class="text-right shrink-0">
        <div class="font-heading font-extrabold text-sm text-red-600">-${fmtINR(e.amount)}</div>
        ${canEdit() ? `<button onclick="deleteExpense('${e.id}','${esc(e.title)}')" class="mt-1 text-[10px] font-bold text-slate-400 hover:text-red-600">Delete</button>` : ''}
      </div>
    </div>
  `).join('');
}

function openExpenseModal(isTanker) {
  const today = new Date().toISOString().slice(0, 10);
  openModal(`
    <div class="text-xs font-bold ${isTanker ? 'text-sky-700' : 'text-slate-600'}">${isTanker ? 'WATER TANKER ENTRY' : 'NEW BILL / EXPENSE'}</div>
    <h3 class="font-heading font-bold text-lg mt-0.5">${isTanker ? 'Log Water Tanker' : 'Add Society Expense'}</h3>
    <div class="space-y-2.5 mt-3 text-xs">
      <div>
        <label class="font-semibold text-slate-500">Date</label>
        <input id="eDate" type="date" value="${today}" class="w-full h-9 px-2.5 rounded-lg border border-slate-300 mt-1">
      </div>
      ${isTanker ? `
        <div class="grid grid-cols-2 gap-2">
          <div>
            <label class="font-semibold text-slate-500">Tankers Count</label>
            <input id="eQty" type="number" value="1" min="1" oninput="calcTankerTotal()" class="w-full h-9 px-2.5 rounded-lg border border-slate-300 font-bold mt-1">
          </div>
          <div>
            <label class="font-semibold text-slate-500">Rate / Tanker (₹)</label>
            <input id="eRate" type="number" value="1200" oninput="calcTankerTotal()" class="w-full h-9 px-2.5 rounded-lg border border-slate-300 font-bold mt-1">
          </div>
        </div>
        <div>
          <label class="font-semibold text-slate-500">Total Amount (₹)</label>
          <input id="eAmt" type="number" value="1200" class="w-full h-9 px-2.5 rounded-lg border border-slate-300 font-bold bg-slate-50 mt-1">
        </div>
      ` : `
        <div>
          <label class="font-semibold text-slate-500">Category</label>
          <select id="eCat" class="w-full h-9 px-2 rounded-lg border border-slate-300 font-bold bg-white mt-1">
            <option value="Light Bill">Light Bill</option>
            <option value="Repair">Repair &amp; Maintenance</option>
            <option value="Other">Other Expense</option>
          </select>
        </div>
        <div>
          <label class="font-semibold text-slate-500">Description / Title</label>
          <input id="eTitle" type="text" placeholder="e.g. Common Area Electricity Bill" class="w-full h-9 px-2.5 rounded-lg border border-slate-300 mt-1">
        </div>
        <div>
          <label class="font-semibold text-slate-500">Amount (₹)</label>
          <input id="eAmt" type="number" placeholder="0" class="w-full h-9 px-2.5 rounded-lg border border-slate-300 font-bold mt-1">
        </div>
      `}
      <div class="grid grid-cols-2 gap-2">
        <div>
          <label class="font-semibold text-slate-500">Mode</label>
          <select id="eMode" class="w-full h-9 px-2 rounded-lg border border-slate-300 bg-white mt-1">
            <option value="UPI">UPI</option>
            <option value="Bank">Bank</option>
            <option value="Cash">Cash</option>
          </select>
        </div>
        <div>
          <label class="font-semibold text-slate-500">Bill / UTR Ref</label>
          <input id="eRef" type="text" placeholder="Optional" class="w-full h-9 px-2.5 rounded-lg border border-slate-300 mt-1">
        </div>
      </div>
      <div>
        <label class="font-semibold text-slate-500">Note</label>
        <input id="eNote" type="text" placeholder="Vendor name or remark..." class="w-full h-9 px-2.5 rounded-lg border border-slate-300 mt-1">
      </div>
    </div>
    <div class="grid grid-cols-2 gap-2 mt-4">
      <button onclick="closeModal()" class="h-10 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold">Cancel</button>
      <button onclick="saveExpense(${isTanker})" class="h-10 rounded-xl ${isTanker ? 'bg-sky-600' : 'bg-slate-900'} text-white text-xs font-bold">Save</button>
    </div>
  `);
}

function calcTankerTotal() {
  const q = Number(document.getElementById('eQty').value) || 0;
  const r = Number(document.getElementById('eRate').value) || 0;
  document.getElementById('eAmt').value = q * r;
}

async function saveExpense(isTanker) {
  const expense_date = document.getElementById('eDate').value;
  const month_key = expense_date.slice(0, 7);
  const amount = Number(document.getElementById('eAmt').value) || 0;
  if (!amount) { showToast('Enter a valid amount'); return; }

  const category = isTanker ? 'Water Tanker' : document.getElementById('eCat').value;
  const tanker_qty = isTanker ? (Number(document.getElementById('eQty').value) || 1) : null;
  const tanker_rate = isTanker ? (Number(document.getElementById('eRate').value) || 0) : null;
  const title = isTanker ? `Water Tanker (${tanker_qty} × ₹${tanker_rate})` : (document.getElementById('eTitle').value.trim() || category);
  const payment_mode = document.getElementById('eMode').value;
  const ref_number = document.getElementById('eRef').value.trim();
  const note = document.getElementById('eNote').value.trim();

  if (!confirm(`Confirm saving ${title} for ₹${amount}?`)) return;

  const { error } = await sb.from('expenses').insert({
    expense_date, month_key, category, title, amount, tanker_qty, tanker_rate,
    payment_mode, ref_number, note,
    created_by_name: currentProfile.full_name,
    created_by_email: currentProfile.email
  });

  if (error) { showToast('Error: ' + error.message); return; }
  await logAudit(isTanker ? 'Tanker' : 'Expense', 'ADD', `${title} (${expense_date})`, amount);
  closeModal();
  showToast('Expense saved');
  await refreshAll(false);
}

async function deleteExpense(id, title) {
  if (!confirm(`Delete "${title}"?`)) return;
  const { error } = await sb.from('expenses').delete().eq('id', id);
  if (error) { showToast('Error: ' + error.message); return; }
  await logAudit('Expense', 'DELETE', `Deleted expense: ${title}`, null);
  showToast('Deleted');
  await refreshAll(false);
}

// -------------------- STAFF (CLEAN LIST + CLICK FOR HISTORY) --------------------
function renderStaff() {
  const box = document.getElementById('staffList');
  if (!state.staff.length) {
    box.innerHTML = `<div class="bg-white rounded-xl p-6 text-center text-xs text-slate-400 border border-slate-200">No staff profiles yet.</div>`;
    return;
  }

  box.innerHTML = state.staff.map(st => {
    const pays = state.staffPayments.filter(p => p.staff_id === st.id);
    const last = pays[0];
    const initials = st.name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();

    return `
      <div onclick="openStaffDetail('${st.id}')" class="bg-white rounded-2xl p-3.5 border border-slate-200 shadow-sm flex items-center justify-between gap-3 cursor-pointer">
        <div class="flex items-center gap-3 min-w-0">
          ${st.photo_url
            ? `<img src="${esc(st.photo_url)}" class="w-11 h-11 rounded-full object-cover border border-slate-200 shrink-0">`
            : `<div class="w-11 h-11 rounded-full bg-emerald-100 text-emerald-800 font-heading font-bold text-sm flex items-center justify-center shrink-0">${esc(initials)}</div>`}
          <div class="min-w-0">
            <div class="font-bold text-sm text-slate-900 truncate">${esc(st.name)}</div>
            <div class="text-xs text-slate-500">${esc(st.role)}</div>
            <div class="text-[11px] text-slate-400 mt-0.5">
              ${last ? `Last paid ${fmtINR(last.amount)} • ${fmtDate(last.paid_at)}` : 'No salary paid yet'}
            </div>
          </div>
        </div>
        <div class="text-right shrink-0">
          <div class="font-heading font-extrabold text-sm text-slate-900">${fmtINR(st.current_salary)}</div>
          <div class="text-[10px] text-slate-400">/ month</div>
        </div>
      </div>
    `;
  }).join('');
}

function openAddStaffModal(editId = null) {
  const st = editId ? state.staff.find(x => x.id === editId) : null;
  openModal(`
    <div class="text-xs font-bold text-emerald-700">${st ? 'EDIT STAFF PROFILE' : 'NEW STAFF'}</div>
    <h3 class="font-heading font-bold text-lg mt-0.5">${st ? esc(st.name) : 'Add Staff Member'}</h3>
    <div class="space-y-2.5 mt-3 text-xs">
      <div>
        <label class="font-semibold text-slate-500">Full Name</label>
        <input id="stName" type="text" value="${esc(st?.name || '')}" class="w-full h-9 px-2.5 rounded-lg border border-slate-300 mt-1">
      </div>
      <div class="grid grid-cols-2 gap-2">
        <div>
          <label class="font-semibold text-slate-500">Role</label>
          <input id="stRole" type="text" value="${esc(st?.role || 'Security Guard')}" class="w-full h-9 px-2.5 rounded-lg border border-slate-300 mt-1">
        </div>
        <div>
          <label class="font-semibold text-slate-500">Current Salary (₹)</label>
          <input id="stSal" type="number" value="${st?.current_salary || ''}" class="w-full h-9 px-2.5 rounded-lg border border-slate-300 font-bold mt-1">
        </div>
      </div>
      <div>
        <label class="font-semibold text-slate-500">Phone</label>
        <input id="stPhone" type="text" value="${esc(st?.phone || '')}" class="w-full h-9 px-2.5 rounded-lg border border-slate-300 mt-1">
      </div>
      <div>
        <label class="font-semibold text-slate-500">Photo URL (Optional)</label>
        <input id="stPhoto" type="url" value="${esc(st?.photo_url || '')}" placeholder="https://..." class="w-full h-9 px-2.5 rounded-lg border border-slate-300 mt-1">
      </div>
    </div>
    <div class="grid grid-cols-2 gap-2 mt-4">
      <button onclick="closeModal()" class="h-10 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold">Cancel</button>
      <button onclick="saveStaff(${st ? `'${st.id}'` : 'null'})" class="h-10 rounded-xl bg-emerald-700 text-white text-xs font-bold">Save</button>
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
    created_by_name: currentProfile.full_name,
    created_by_email: currentProfile.email
  };
  if (!payload.name) { showToast('Name is required'); return; }

  const { error } = editId
    ? await sb.from('staff').update(payload).eq('id', editId)
    : await sb.from('staff').insert(payload);

  if (error) { showToast('Error: ' + error.message); return; }
  await logAudit('Staff', editId ? 'UPDATE' : 'ADD', `${payload.name} (${payload.role}) • Salary ₹${payload.current_salary}`, payload.current_salary);
  closeModal();
  showToast('Staff saved');
  await refreshAll(false);
}

function openStaffDetail(staffId) {
  const st = state.staff.find(x => x.id === staffId);
  if (!st) return;
  const pays = state.staffPayments.filter(p => p.staff_id === staffId);

  openModal(`
    <div class="flex items-center justify-between">
      <div>
        <div class="text-xs font-bold text-emerald-700">${esc(st.role)}</div>
        <h3 class="font-heading font-bold text-lg">${esc(st.name)}</h3>
        <div class="text-xs text-slate-500">Current Salary: <strong>${fmtINR(st.current_salary)}</strong>${st.phone ? ' • ' + esc(st.phone) : ''}</div>
      </div>
      ${canEdit() ? `<button onclick="openAddStaffModal('${st.id}')" class="px-2.5 py-1 rounded-lg bg-slate-100 text-xs font-bold text-slate-700">Edit</button>` : ''}
    </div>

    ${canEdit() ? `<button onclick="openPaySalaryModal('${st.id}')" class="mt-3 w-full h-10 rounded-xl bg-emerald-700 text-white text-xs font-bold">+ Pay Salary</button>` : ''}

    <div class="mt-4">
      <div class="text-xs font-bold text-slate-500 uppercase mb-2">Salary Payment History (${pays.length})</div>
      <div class="space-y-2 max-h-60 overflow-y-auto">
        ${pays.length ? pays.map(p => `
          <div class="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs">
            <div class="flex justify-between font-bold">
              <span>${monthLabel(p.month_key)}</span>
              <span class="text-emerald-700">${fmtINR(p.amount)}</span>
            </div>
            <div class="text-[11px] text-slate-500 mt-0.5">${esc(p.payment_mode)}${p.ref_number ? ' • Ref: ' + esc(p.ref_number) : ''} • ${fmtDateTime(p.paid_at)}</div>
            <div class="text-[10px] text-slate-400 mt-0.5">Paid by ${esc(p.created_by_name)}${p.note ? ' • ' + esc(p.note) : ''}</div>
          </div>
        `).join('') : `<div class="text-xs text-slate-400 text-center py-4">No salary payments recorded yet.</div>`}
      </div>
    </div>
    <button onclick="closeModal()" class="mt-4 w-full h-9 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold">Close</button>
  `);
}

function openPaySalaryModal(staffId) {
  const st = state.staff.find(x => x.id === staffId);
  openModal(`
    <div class="text-xs font-bold text-emerald-700">PAY SALARY</div>
    <h3 class="font-heading font-bold text-lg">${esc(st.name)}</h3>
    <div class="space-y-2.5 mt-3 text-xs">
      <div class="grid grid-cols-2 gap-2">
        <div>
          <label class="font-semibold text-slate-500">Salary Month</label>
          <input id="spMonth" type="month" value="${currentMonthKey()}" class="w-full h-9 px-2 rounded-lg border border-slate-300 mt-1">
        </div>
        <div>
          <label class="font-semibold text-slate-500">Amount (₹)</label>
          <input id="spAmt" type="number" value="${st.current_salary}" class="w-full h-9 px-2.5 rounded-lg border border-slate-300 font-bold mt-1">
        </div>
      </div>
      <div class="grid grid-cols-2 gap-2">
        <div>
          <label class="font-semibold text-slate-500">Mode</label>
          <select id="spMode" class="w-full h-9 px-2 rounded-lg border border-slate-300 bg-white mt-1">
            <option value="UPI">UPI</option>
            <option value="Cash">Cash</option>
            <option value="Bank">Bank</option>
          </select>
        </div>
        <div>
          <label class="font-semibold text-slate-500">UTR / Voucher</label>
          <input id="spRef" type="text" placeholder="Optional" class="w-full h-9 px-2.5 rounded-lg border border-slate-300 mt-1">
        </div>
      </div>
      <div>
        <label class="font-semibold text-slate-500">Note</label>
        <input id="spNote" type="text" placeholder="e.g. Full month salary" class="w-full h-9 px-2.5 rounded-lg border border-slate-300 mt-1">
      </div>
    </div>
    <div class="grid grid-cols-2 gap-2 mt-4">
      <button onclick="openStaffDetail('${st.id}')" class="h-10 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold">Back</button>
      <button onclick="saveStaffPayment('${st.id}')" class="h-10 rounded-xl bg-emerald-700 text-white text-xs font-bold">Confirm Pay</button>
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

  if (!amount) { showToast('Enter valid amount'); return; }
  if (!confirm(`Confirm salary ₹${amount} to ${st.name} for ${monthLabel(month_key)}?`)) return;

  const { error } = await sb.from('staff_payments').insert({
    staff_id: staffId, month_key, amount, payment_mode, ref_number, note,
    paid_at: new Date().toISOString(),
    created_by_name: currentProfile.full_name,
    created_by_email: currentProfile.email
  });

  if (error) { showToast('Error: ' + error.message); return; }
  await logAudit('Staff', 'ADD', `Salary paid to ${st.name} (${month_key})`, amount);
  closeModal();
  showToast('Salary recorded');
  await refreshAll(false);
}

// -------------------- SPECIAL FUNDS (GATE, BORING, ETC.) --------------------
function renderFunds() {
  const box = document.getElementById('fundsList');
  if (!state.funds.length) {
    box.innerHTML = `<div class="bg-white rounded-xl p-6 text-center text-xs text-slate-400 border border-slate-200">No special funds yet. Tap "+ New Fund" to start one (e.g. Main Gate or Boring Work).</div>`;
    return;
  }

  box.innerHTML = state.funds.map(f => {
    const contribs = state.fundContribs.filter(c => c.fund_id === f.id);
    const col = contribs.reduce((a, c) => a + Number(c.amount || 0), 0);
    const pct = f.target_amount > 0 ? Math.min(100, Math.round((col / f.target_amount) * 100)) : 0;

    return `
      <div onclick="openFundDetail('${f.id}')" class="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm cursor-pointer">
        <div class="flex items-center justify-between">
          <div class="font-heading font-bold text-sm text-slate-900">${esc(f.title)}</div>
          <span class="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700">${contribs.length} Paid</span>
        </div>
        ${f.description ? `<div class="text-xs text-slate-500 mt-0.5">${esc(f.description)}</div>` : ''}
        <div class="w-full h-2 bg-slate-100 rounded-full overflow-hidden my-2.5">
          <div class="h-full bg-emerald-600 rounded-full" style="width:${pct}%"></div>
        </div>
        <div class="flex justify-between text-xs font-bold">
          <span class="text-emerald-800">Collected: ${fmtINR(col)}</span>
          <span class="text-slate-500">Target: ${fmtINR(f.target_amount)}</span>
        </div>
      </div>
    `;
  }).join('');
}

function openCreateFundModal() {
  openModal(`
    <div class="text-xs font-bold text-emerald-700">NEW SPECIAL FUND</div>
    <h3 class="font-heading font-bold text-lg">Start Fund Collection</h3>
    <div class="space-y-2.5 mt-3 text-xs">
      <div>
        <label class="font-semibold text-slate-500">Fund Title</label>
        <input id="fTitle" type="text" placeholder="e.g. Main Gate / Boring Work" class="w-full h-9 px-2.5 rounded-lg border border-slate-300 mt-1">
      </div>
      <div class="grid grid-cols-2 gap-2">
        <div>
          <label class="font-semibold text-slate-500">Target (₹)</label>
          <input id="fTarget" type="number" value="24000" class="w-full h-9 px-2.5 rounded-lg border border-slate-300 font-bold mt-1">
        </div>
        <div>
          <label class="font-semibold text-slate-500">Per Flat (₹)</label>
          <input id="fPerFlat" type="number" value="500" class="w-full h-9 px-2.5 rounded-lg border border-slate-300 font-bold mt-1">
        </div>
      </div>
      <div>
        <label class="font-semibold text-slate-500">Note</label>
        <input id="fDesc" type="text" placeholder="Short purpose..." class="w-full h-9 px-2.5 rounded-lg border border-slate-300 mt-1">
      </div>
    </div>
    <div class="grid grid-cols-2 gap-2 mt-4">
      <button onclick="closeModal()" class="h-10 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold">Cancel</button>
      <button onclick="saveNewFund()" class="h-10 rounded-xl bg-emerald-700 text-white text-xs font-bold">Create Fund</button>
    </div>
  `);
}

async function saveNewFund() {
  const title = document.getElementById('fTitle').value.trim();
  const target_amount = Number(document.getElementById('fTarget').value) || 0;
  const per_flat_amount = Number(document.getElementById('fPerFlat').value) || 0;
  const description = document.getElementById('fDesc').value.trim();
  if (!title) { showToast('Enter fund title'); return; }

  const { error } = await sb.from('special_funds').insert({
    title, target_amount, per_flat_amount, description,
    created_by_name: currentProfile.full_name,
    created_by_email: currentProfile.email
  });
  if (error) { showToast('Error: ' + error.message); return; }
  await logAudit('Fund', 'ADD', `Created special fund: ${title}`, target_amount);
  closeModal();
  showToast('Fund created');
  await refreshAll(false);
}

function openFundDetail(fundId) {
  const f = state.funds.find(x => x.id === fundId);
  if (!f) return;
  const cMap = {};
  state.fundContribs.filter(c => c.fund_id === fundId).forEach(c => { cMap[c.resident_id] = c; });
  const activeRes = state.residents.filter(r => !r.is_cut);

  openModal(`
    <div class="text-xs font-bold text-emerald-700">SPECIAL FUND</div>
    <h3 class="font-heading font-bold text-lg">${esc(f.title)}</h3>
    <div class="text-xs text-slate-500 mb-3">Per Flat: ${fmtINR(f.per_flat_amount)} • Tap any flat to record</div>
    <div class="space-y-1.5 max-h-80 overflow-y-auto">
      ${activeRes.map(r => {
        const c = cMap[r.id];
        return `
          <div onclick="${canEdit() ? `recordFundContrib('${f.id}','${r.id}',${f.per_flat_amount})` : ''}" class="p-2 rounded-xl border ${c ? 'bg-emerald-50 border-emerald-200' : 'bg-white border-slate-200'} flex items-center justify-between text-xs cursor-pointer">
            <div>
              <span class="font-bold">${esc(r.wing)}-${esc(r.room)}</span> ${esc(r.name)}
              ${c ? `<div class="text-[10px] text-slate-500">${esc(c.utr_number || c.payment_mode)} • By ${esc(c.created_by_name)}</div>` : ''}
            </div>
            <span class="font-bold ${c ? 'text-emerald-700' : 'text-red-600'}">${c ? fmtINR(c.amount) + ' ✓' : 'Pending'}</span>
          </div>
        `;
      }).join('')}
    </div>
    <button onclick="closeModal()" class="mt-4 w-full h-9 rounded-xl bg-slate-900 text-white text-xs font-bold">Close</button>
  `);
}

async function recordFundContrib(fundId, resId, defaultAmt) {
  const f = state.funds.find(x => x.id === fundId);
  const r = state.residents.find(x => x.id === resId);
  const existing = state.fundContribs.find(c => c.fund_id === fundId && c.resident_id === resId);

  if (existing) {
    if (confirm(`Remove ${r.wing}-${r.room} (${r.name}) from ${f.title}?`)) {
      await sb.from('fund_contributions').delete().eq('id', existing.id);
      await logAudit('Fund', 'DELETE', `Removed ${r.wing}-${r.room} from ${f.title}`, existing.amount);
      await refreshAll(false);
      openFundDetail(fundId);
    }
    return;
  }

  const amtStr = prompt(`Amount for ${r.wing}-${r.room} (${r.name}) in "${f.title}":`, String(defaultAmt));
  if (amtStr === null) return;
  const amount = Number(amtStr) || 0;
  if (!amount) return;
  const utr = prompt('UTR / Transaction Ref (optional):', '') || '';

  const { error } = await sb.from('fund_contributions').insert({
    fund_id: fundId, resident_id: resId, amount, payment_mode: 'UPI', utr_number: utr.trim(),
    paid_at: new Date().toISOString(),
    created_by_name: currentProfile.full_name,
    created_by_email: currentProfile.email
  });
  if (error) { showToast('Error: ' + error.message); return; }
  await logAudit('Fund', 'ADD', `${f.title}: ${r.wing}-${r.room} ${r.name}`, amount);
  showToast('Contribution saved');
  await refreshAll(false);
  openFundDetail(fundId);
}

// -------------------- MONTHLY & FY ANALYSIS --------------------
function renderAnalysis() {
  const mk = document.getElementById('anMonthPicker').value || currentMonthKey();
  const mIn = state.payments.filter(p => p.month_key === mk).reduce((a, p) => a + Number(p.amount || 0), 0);
  const mBills = state.expenses.filter(e => e.month_key === mk && e.category !== 'Water Tanker').reduce((a, e) => a + Number(e.amount || 0), 0);
  const mTanker = state.expenses.filter(e => e.month_key === mk && e.category === 'Water Tanker').reduce((a, e) => a + Number(e.amount || 0), 0);
  const mSal = state.staffPayments.filter(s => s.month_key === mk).reduce((a, s) => a + Number(s.amount || 0), 0);
  const mNet = mIn - (mBills + mTanker + mSal);

  document.getElementById('anMonthBox').innerHTML = `
    <div class="p-2.5 rounded-xl bg-emerald-50"><div class="text-slate-500">Maintenance</div><div class="font-bold text-sm text-emerald-800">${fmtINR(mIn)}</div></div>
    <div class="p-2.5 rounded-xl bg-red-50"><div class="text-slate-500">Bills &amp; Other</div><div class="font-bold text-sm text-red-700">${fmtINR(mBills)}</div></div>
    <div class="p-2.5 rounded-xl bg-sky-50"><div class="text-slate-500">Water Tanker</div><div class="font-bold text-sm text-sky-800">${fmtINR(mTanker)}</div></div>
    <div class="p-2.5 rounded-xl bg-amber-50"><div class="text-slate-500">Staff Salaries</div><div class="font-bold text-sm text-amber-800">${fmtINR(mSal)}</div></div>
    <div class="col-span-2 p-2.5 rounded-xl bg-slate-900 text-white flex justify-between font-bold">
      <span>Month Net Surplus / Deficit</span>
      <span>${mNet >= 0 ? '+' : ''}${fmtINR(mNet)}</span>
    </div>
  `;

  // Financial Year Apr -> Mar
  const fyStart = Number(document.getElementById('fySelect').value);
  const months = [];
  for (let i = 0; i < 12; i++) {
    const d = new Date(fyStart, 3 + i, 1);
    months.push(`${d.getFullYear()}-${pad2(d.getMonth() + 1)}`);
  }

  let fyIn = 0, fyOut = 0;
  const rowsHtml = months.map(m => {
    const inc = state.payments.filter(p => p.month_key === m).reduce((a, p) => a + Number(p.amount || 0), 0);
    const out = state.expenses.filter(e => e.month_key === m).reduce((a, e) => a + Number(e.amount || 0), 0)
      + state.staffPayments.filter(s => s.month_key === m).reduce((a, s) => a + Number(s.amount || 0), 0);
    fyIn += inc; fyOut += out;
    if (!inc && !out) return '';
    return `
      <tr class="border-b border-slate-100">
        <td class="py-1.5 font-semibold">${monthLabel(m).split(' ')[0].slice(0, 3)} ${m.slice(2, 4)}</td>
        <td class="py-1.5 text-right text-emerald-700 font-bold">${fmtINR(inc)}</td>
        <td class="py-1.5 text-right text-red-600 font-bold">${fmtINR(out)}</td>
        <td class="py-1.5 text-right font-bold">${fmtINR(inc - out)}</td>
      </tr>`;
  }).join('');

  document.getElementById('fySummaryBox').innerHTML = `
    <div class="p-2 rounded-xl bg-emerald-50"><div class="text-[10px] text-slate-500">FY Income</div><div class="font-bold text-emerald-800">${fmtINR(fyIn)}</div></div>
    <div class="p-2 rounded-xl bg-red-50"><div class="text-[10px] text-slate-500">FY Expense</div><div class="font-bold text-red-700">${fmtINR(fyOut)}</div></div>
    <div class="p-2 rounded-xl bg-slate-100"><div class="text-[10px] text-slate-500">FY Net</div><div class="font-bold text-slate-900">${fmtINR(fyIn - fyOut)}</div></div>
  `;

  document.getElementById('fyTableWrap').innerHTML = rowsHtml
    ? `<table class="w-full text-xs mt-2"><thead class="text-slate-400 border-b"><tr><th class="text-left py-1">Month</th><th class="text-right">In</th><th class="text-right">Out</th><th class="text-right">Net</th></tr></thead><tbody>${rowsHtml}</tbody></table>`
    : `<div class="text-xs text-slate-400 text-center py-3">No transactions recorded in this FY yet.</div>`;
}

// -------------------- ACTIVITY & LOGIN LOGS --------------------
function setAuditTab(tab) {
  ui.auditTab = tab;
  document.getElementById('btnAuditEntries').className = tab === 'entries' ? 'px-3 py-1.5 bg-slate-900 text-white' : 'px-3 py-1.5 bg-white text-slate-700';
  document.getElementById('btnAuditLogins').className = tab === 'logins' ? 'px-3 py-1.5 bg-slate-900 text-white' : 'px-3 py-1.5 bg-white text-slate-700';
  renderAudit();
}

function renderAudit() {
  const box = document.getElementById('auditList');
  if (ui.auditTab === 'logins') {
    box.innerHTML = state.loginLogs.length ? state.loginLogs.map(l => `
      <div class="bg-white rounded-xl p-3 border border-slate-200 flex items-center justify-between gap-2 text-xs">
        <div class="min-w-0">
          <div class="font-bold text-slate-900 truncate">${esc(l.user_name)}</div>
          <div class="text-[11px] text-slate-500 truncate">${esc(l.user_email)}</div>
        </div>
        <div class="text-right shrink-0 text-[10px] font-semibold text-emerald-700">${fmtDateTime(l.logged_in_at)}</div>
      </div>
    `).join('') : `<div class="bg-white rounded-xl p-6 text-center text-xs text-slate-400">No login records yet.</div>`;
    return;
  }

  box.innerHTML = state.auditLogs.length ? state.auditLogs.map(a => `
    <div class="bg-white rounded-xl p-3 border border-slate-200 text-xs">
      <div class="flex items-center justify-between">
        <span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">${esc(a.module)} • ${esc(a.action)}</span>
        <span class="text-[10px] text-slate-400">${fmtDateTime(a.created_at)}</span>
      </div>
      <div class="font-semibold text-slate-900 mt-1">${esc(a.summary)}</div>
      <div class="flex justify-between text-[11px] text-slate-500 mt-1">
        <span>By: <strong>${esc(a.actor_name)}</strong></span>
        ${a.amount ? `<span class="font-bold text-slate-800">${fmtINR(a.amount)}</span>` : ''}
      </div>
    </div>
  `).join('') : `<div class="bg-white rounded-xl p-6 text-center text-xs text-slate-400">No activity logged yet.</div>`;
}

// -------------------- USERS & ACCESS (ADMIN) --------------------
function renderUsers() {
  const box = document.getElementById('usersList');
  box.innerHTML = state.allowedUsers.map(u => `
    <div class="bg-white rounded-xl p-3 border border-slate-200 flex items-center justify-between text-xs">
      <div class="min-w-0">
        <div class="font-bold text-slate-900 truncate">${esc(u.full_name || u.email)}</div>
        <div class="text-[11px] text-slate-500 truncate">${esc(u.email)}</div>
      </div>
      <div class="flex items-center gap-2 shrink-0">
        <span class="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-emerald-50 text-emerald-800">${esc(u.role)}</span>
        ${u.email.toLowerCase() !== currentProfile.email ? `<button onclick="removeAllowedUser('${u.id}','${esc(u.email)}')" class="text-red-600 font-bold text-[11px]">Remove</button>` : ''}
      </div>
    </div>
  `).join('');
}

async function addAllowedUser() {
  if (!isAdmin()) return;
  const email = document.getElementById('newUserEmail').value.trim().toLowerCase();
  const full_name = document.getElementById('newUserName').value.trim();
  const role = document.getElementById('newUserRole').value;
  if (!email) { showToast('Enter Gmail address'); return; }

  const { error } = await sb.from('allowed_users').upsert({
    email, full_name: full_name || email.split('@')[0], role, active: true, added_by_email: currentProfile.email
  }, { onConflict: 'email' });

  if (error) { showToast('Error: ' + error.message); return; }
  await logAudit('Access', 'ADD', `Granted ${role} access to ${email}`, null);
  document.getElementById('newUserEmail').value = '';
  document.getElementById('newUserName').value = '';
  showToast('Access granted');
  await refreshAll(false);
}

async function removeAllowedUser(id, email) {
  if (!isAdmin() || !confirm(`Revoke access for ${email}?`)) return;
  await sb.from('allowed_users').delete().eq('id', id);
  await logAudit('Access', 'DELETE', `Revoked access for ${email}`, null);
  showToast('Access removed');
  await refreshAll(false);
}

// -------------------- SETTINGS & RESIDENT EMAILS --------------------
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
    updated_by_name: currentProfile.full_name,
    updated_by_email: currentProfile.email,
    updated_at: new Date().toISOString()
  }).eq('id', 1);
  if (error) { showToast('Error: ' + error.message); return; }
  await logAudit('Settings', 'UPDATE', `Opening ₹${opening_balance}, Monthly Rate ₹${monthly_rate}`, null);
  showToast('Settings saved');
  await refreshAll(false);
}

function renderSettingsResidents() {
  const q = (document.getElementById('resEmailSearch').value || '').trim().toLowerCase();
  const list = state.residents.filter(r => !q || `${r.wing}-${r.room} ${r.name} ${r.email}`.toLowerCase().includes(q));
  document.getElementById('settingsResList').innerHTML = list.map(r => `
    <div onclick="${canEdit() ? `openEditResident('${r.id}')` : ''}" class="p-2.5 rounded-xl border border-slate-200 flex items-center justify-between text-xs cursor-pointer ${r.is_cut ? 'opacity-50 line-through' : ''}">
      <div class="min-w-0">
        <div class="font-bold text-slate-900">${esc(r.wing)}-${esc(r.room)} • ${esc(r.name)}</div>
        <div class="text-[11px] text-slate-500 truncate">${esc(r.email || 'No email added')}</div>
      </div>
      <span class="text-[10px] font-bold text-emerald-700 shrink-0">Edit</span>
    </div>
  `).join('');
}

function openEditResident(id) {
  const r = state.residents.find(x => x.id === id);
  openModal(`
    <div class="text-xs font-bold text-emerald-700">WING ${esc(r.wing)} • ROOM ${esc(r.room)}</div>
    <h3 class="font-heading font-bold text-lg">Edit Resident</h3>
    <div class="space-y-2.5 mt-3 text-xs">
      <div><label class="font-semibold text-slate-500">Resident Name</label><input id="erName" type="text" value="${esc(r.name)}" class="w-full h-9 px-2.5 rounded-lg border border-slate-300 mt-1"></div>
      <div><label class="font-semibold text-slate-500">Email (For Month-End Report)</label><input id="erEmail" type="email" value="${esc(r.email)}" class="w-full h-9 px-2.5 rounded-lg border border-slate-300 mt-1"></div>
      <div><label class="font-semibold text-slate-500">Phone</label><input id="erPhone" type="text" value="${esc(r.phone)}" class="w-full h-9 px-2.5 rounded-lg border border-slate-300 mt-1"></div>
      <label class="flex items-center gap-2 pt-1 font-semibold text-red-700">
        <input id="erCut" type="checkbox" ${r.is_cut ? 'checked' : ''} class="w-4 h-4"> Exclude / Cut Flat from Billing
      </label>
    </div>
    <div class="grid grid-cols-2 gap-2 mt-4">
      <button onclick="closeModal()" class="h-10 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold">Cancel</button>
      <button onclick="saveResident('${r.id}')" class="h-10 rounded-xl bg-emerald-700 text-white text-xs font-bold">Save</button>
    </div>
  `);
}

async function saveResident(id) {
  const name = document.getElementById('erName').value.trim();
  const email = document.getElementById('erEmail').value.trim();
  const phone = document.getElementById('erPhone').value.trim();
  const is_cut = document.getElementById('erCut').checked;
  const { error } = await sb.from('residents').update({ name, email, phone, is_cut }).eq('id', id);
  if (error) { showToast('Error: ' + error.message); return; }
  await logAudit('Settings', 'UPDATE', `Updated resident ${name}`, null);
  closeModal();
  showToast('Resident updated');
  await refreshAll(false);
}

// -------------------- PDF & A4 IMAGE EXPORT --------------------
function exportReport(type, format) {
  const mk = currentMonthKey();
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
    ctx.font = '800 38px Inter, Arial, sans-serif';
    ctx.fillText('Chamundai Building — Society Maintenance', 620, 72);
    ctx.font = '700 22px Inter, Arial, sans-serif';
    ctx.fillText(`${type} REPORT • ${monthLabel(mk)} • Collected: Rs. ${colAmt.toLocaleString('en-IN')} | Pending: Rs. ${penAmt.toLocaleString('en-IN')}`, 620, 118);

    const rows = type === 'PAID' ? paidRows : (type === 'PENDING' ? pendingRows : [...paidRows, ...pendingRows]);
    const rowH = Math.max(24, Math.min(34, Math.floor(1520 / Math.max(rows.length + 1, 1))));
    let y = 185;
    ctx.fillStyle = '#0f172a'; ctx.fillRect(50, y, 1140, 38);
    ctx.fillStyle = '#ffffff'; ctx.font = '700 18px Inter, Arial, sans-serif';
    ctx.textAlign = 'left'; ctx.fillText('Flat', 70, y + 25);
    ctx.fillText('Resident Name', 190, y + 25);
    ctx.fillText('UTR / Ref', 640, y + 25);
    ctx.textAlign = 'right'; ctx.fillText('Status', 1170, y + 25);
    y += 38;

    rows.forEach((r, idx) => {
      const p = payMap[r.id];
      ctx.fillStyle = p ? '#ecfdf5' : (idx % 2 ? '#f8fafc' : '#ffffff');
      ctx.fillRect(50, y, 1140, rowH);
      ctx.strokeStyle = '#e2e8f0'; ctx.strokeRect(50, y, 1140, rowH);
      ctx.fillStyle = '#0f172a'; ctx.font = '600 16px Inter, Arial, sans-serif';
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
  doc.text('Chamundai Building — Society Maintenance', 105, 10, { align: 'center' });
  doc.setFontSize(9);
  doc.text(`${type} REPORT • ${monthLabel(mk)} | Collected: Rs. ${colAmt.toLocaleString('en-IN')} | Pending: Rs. ${penAmt.toLocaleString('en-IN')}`, 105, 18, { align: 'center' });

  const targetRows = type === 'PAID' ? paidRows : (type === 'PENDING' ? pendingRows : [...paidRows, ...pendingRows]);
  doc.autoTable({
    startY: 30,
    head: [['#', 'Flat', 'Resident Name', 'UTR / Mode', 'Entered By', 'Status']],
    body: targetRows.map((r, i) => {
      const p = payMap[r.id];
      return [i + 1, `${r.wing}-${r.room}`, r.name, p ? (p.utr_number || p.payment_mode) : '-', p ? p.created_by_name : '-', p ? `PAID Rs.${p.amount}` : `PENDING Rs.${rate}`];
    }),
    theme: 'grid',
    headStyles: { fillColor: type === 'PENDING' ? [220, 38, 38] : [6, 95, 70], fontSize: 9 },
    styles: { fontSize: 8.5, cellPadding: 2.5 }
  });
  doc.save(`Chamundai_${type}_${mk}.pdf`);
  showToast('PDF downloaded');
}

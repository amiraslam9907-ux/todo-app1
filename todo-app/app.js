'use strict';
const VERSION = '1.0.0'; // keep in sync with sw.js
const KEY = 'todo-app-data-v1';
const $ = s => document.querySelector(s);

/* ---------- helpers ---------- */
const startOfDay = (t = Date.now()) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
const addDays = (t, n) => { const d = new Date(t); d.setDate(d.getDate() + n); return startOfDay(d.getTime()); };
const daysBetween = (a, b) => Math.round((startOfDay(b) - startOfDay(a)) / 864e5);
const toInput = t => { if (t == null) return ''; const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const fromInput = s => { if (!s) return null; const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d).getTime(); };
const fmtDate = t => { const diff = daysBetween(Date.now(), t);
  if (diff === 0) return 'Today'; if (diff === 1) return 'Tomorrow'; if (diff === -1) return 'Yesterday';
  return new Date(t).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }); };
const fmtMin = m => m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ''}` : `${m}m`;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

/* ---------- data ---------- */
function newTask(p) {
  return Object.assign({ id: uid(), title: '', notes: '', why: '', status: 'inbox', energy: null, minutes: null,
    due: null, postponed: 0, waitingOn: '', waitingSince: null, nudgeDays: 3, star: false, unplanned: false,
    created: Date.now(), doneAt: null, prevStatus: null }, p);
}
function migrate(d) {
  d.tasks = (d.tasks || []).map(t => newTask(t));
  d.settings = Object.assign({ capacityHours: 6 }, d.settings);
  d.ui = Object.assign({ tab: 'today', energy: 'any', time: 'any' }, d.ui);
  d.lastReview = d.lastReview || null;
  return d;
}
function load() {
  try { const d = JSON.parse(localStorage.getItem(KEY)); if (d && Array.isArray(d.tasks)) return migrate(d); } catch (e) {}
  return migrate({});
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { toast('Could not save'); } }
let db = load();
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

const find = id => db.tasks.find(t => t.id === id);
const needsNudge = t => t.status === 'waiting' && daysBetween(t.waitingSince || t.created, Date.now()) >= t.nudgeDays;
const byPriority = (a, b) => (b.star - a.star) || ((a.due ?? Infinity) - (b.due ?? Infinity)) ||
  (b.postponed - a.postponed) || (a.created - b.created);

/* Quick-add parsing: "call landlord 15m @low tomorrow" */
function parse(text) {
  let energy = null, minutes = null, due = null;
  let t = ' ' + text + ' ';
  t = t.replace(/\s@(low|med|medium|high)(?=\s)/i, (m, e) => { energy = e.toLowerCase().slice(0, 3) === 'med' ? 'med' : e.toLowerCase(); return ' '; });
  t = t.replace(/\s(\d+)\s?(min|m|hr|h)(?=\s)/i, (m, n, u) => { minutes = u[0].toLowerCase() === 'h' ? +n * 60 : +n; return ' '; });
  t = t.replace(/\s(today|heute)(?=\s)/i, () => { due = startOfDay(); return ' '; });
  t = t.replace(/\s(tomorrow|morgen)(?=\s)/i, () => { due = addDays(startOfDay(), 1); return ' '; });
  return { title: t.replace(/\s+/g, ' ').trim(), energy, minutes, due };
}

/* ---------- UI bits ---------- */
const btn = (act, label, cls = '') => `<button type="button" class="btn ${cls}" data-act="${act}">${label}</button>`;
const sbtn = (v, label, cls = '') => `<button type="button" class="btn ${cls}" data-sheet="${v}">${label}</button>`;
const chip = (name, val, label) =>
  `<button type="button" class="chip ${db.ui[name] === val ? 'on' : ''}" data-act="filter" data-name="${name}" data-val="${val}">${label}</button>`;
const addForm = (kind, ph) =>
  `<form class="add" data-form="${kind}"><input name="q" placeholder="${ph}" autocomplete="off" enterkeyhint="done"><button class="btn primary">Add</button></form>`;
const opt = (v, cur, label) => `<option value="${v}" ${(cur || '') === v ? 'selected' : ''}>${label}</option>`;

function meta(t) {
  const p = [], sod = startOfDay();
  if (t.star && t.status !== 'done') p.push('<span class="pill star">★ Top 3</span>');
  if (t.energy) p.push(`<span class="pill ${t.energy}">${{ low: 'Low', med: 'Medium', high: 'High' }[t.energy]} energy</span>`);
  if (t.minutes) p.push(`<span class="pill">${fmtMin(t.minutes)}</span>`);
  if (t.status === 'active' && t.due != null) {
    const late = daysBetween(t.due, Date.now());
    if (late > 0) p.push(`<span class="pill warn">${late}d overdue</span>`);
    else if (t.due > sod) p.push(`<span class="pill">${fmtDate(t.due)}</span>`);
  }
  if (t.postponed > 0 && t.status !== 'done')
    p.push(`<span class="pill ${t.postponed >= 3 ? 'rot' : 'warn'}">Postponed ${t.postponed}×</span>`);
  if (t.status === 'waiting') {
    const d = daysBetween(t.waitingSince || t.created, Date.now());
    p.push(`<span class="pill">${t.waitingOn ? esc(t.waitingOn) + ' · ' : ''}${d}d waiting</span>`);
    if (needsNudge(t)) p.push('<span class="pill rot">Nudge!</span>');
  }
  if (t.unplanned) p.push('<span class="pill">Unplanned win</span>');
  if (t.status === 'done' && t.doneAt && db.ui.tab === 'review') p.push(`<span class="pill">${fmtDate(t.doneAt)}</span>`);
  return p.join('');
}
function row(t, actions = '') {
  const m = meta(t), done = t.status === 'done';
  return `<li class="task ${done ? 'done' : ''}" data-id="${t.id}">
    <button type="button" class="check" data-act="toggle" aria-label="${done ? 'Mark not done' : 'Mark done'}"></button>
    <div class="body" data-act="edit"><div class="t">${esc(t.title)}</div>${m ? `<div class="meta">${m}</div>` : ''}${actions ? `<div class="acts">${actions}</div>` : ''}</div>
  </li>`;
}
const list = (items, actions) => `<ul class="list">${items.map(t => row(t, typeof actions === 'function' ? actions(t) : actions)).join('')}</ul>`;

/* ---------- views ---------- */
const VIEWS = {};

VIEWS.inbox = () => {
  const items = db.tasks.filter(t => t.status === 'inbox').sort((a, b) => a.created - b.created);
  return `<form class="card" data-form="dump">
      <textarea name="dump" rows="4" placeholder="Brain dump – one thing per line"></textarea>
      <button class="btn block primary">Add to inbox</button>
      <p class="hint">Optional tags: <b>@low @med @high</b> energy · <b>15m / 1h</b> time · <b>today / tomorrow</b> (dated items skip the inbox).</p>
    </form>
    ${items.length ? `<h2>To sort (${items.length})</h2>` + list(items, btn('toToday', 'Today') + btn('toLater', 'Later') + btn('toWaiting', 'Waiting on…'))
      : '<p class="empty">Inbox zero. Dump anything on your mind above.</p>'}`;
};

VIEWS.today = () => {
  const sod = startOfDay();
  const all = db.tasks.filter(t => t.status === 'active' && t.due != null && t.due <= sod);
  const { energy, time } = db.ui;
  const shown = all.filter(t => (energy === 'any' || t.energy === energy) &&
    (time === 'any' || (t.minutes != null && t.minutes <= +time))).sort(byPriority);
  const planned = all.reduce((s, t) => s + (t.minutes || 0), 0), cap = db.settings.capacityHours * 60;
  const noEst = all.filter(t => !t.minutes).length, over = planned > cap;
  const done = db.tasks.filter(t => t.status === 'done' && t.doneAt >= sod).sort((a, b) => b.doneAt - a.doneAt);
  const nudges = db.tasks.filter(needsNudge).length;
  const reviewDue = db.tasks.length > 0 && (!db.lastReview || daysBetween(db.lastReview, Date.now()) >= 7);
  return `${addForm('today', 'Add for today… e.g. call landlord 15m @low')}
    ${reviewDue ? '<div class="notice" data-act="tab" data-tab="review">Weekly review is due →</div>' : ''}
    ${nudges ? `<div class="notice" data-act="tab" data-tab="waiting">${plural(nudges, 'waiting item')} need a nudge →</div>` : ''}
    <div class="cap ${over ? 'over' : ''}">
      <div class="bar"><span style="width:${Math.min(100, Math.round(planned / cap * 100))}%"></span></div>
      <p class="hint">${fmtMin(planned)} planned of ${db.settings.capacityHours}h${noEst ? ` · ${noEst} without estimate` : ''}${over ? ' · <b>Over capacity – postpone something</b>' : ''}</p>
    </div>
    <div class="chips">${chip('energy', 'any', 'Any energy')}${chip('energy', 'low', 'Low')}${chip('energy', 'med', 'Medium')}${chip('energy', 'high', 'High')}</div>
    <div class="chips">${chip('time', 'any', 'Any time')}${chip('time', '15', 'I have 15 min')}${chip('time', '30', '30 min')}${chip('time', '60', '1 hour')}</div>
    ${shown.length ? list(shown, btn('postpone', 'Postpone'))
      : `<p class="empty">${all.length ? 'Nothing matches this filter (tasks need a time estimate for time filters).' : 'Nothing planned. Pull something from Inbox or Later.'}</p>`}
    <h2>Done today (${done.length})</h2>
    ${done.length ? list(done) : ''}
    <button type="button" class="btn block" data-act="logwin">+ Log something I did (unplanned)</button>`;
};

VIEWS.later = () => {
  const sod = startOfDay();
  const act = db.tasks.filter(t => t.status === 'active' && (t.due == null || t.due > sod));
  const sched = act.filter(t => t.due != null).sort((a, b) => a.due - b.due);
  const some = act.filter(t => t.due == null).sort(byPriority);
  return addForm('later', 'Add for later… e.g. renew passport')
    + (sched.length ? '<h2>Scheduled</h2>' + list(sched, btn('toToday', 'Do today')) : '')
    + '<h2>Someday</h2>' + (some.length ? list(some, btn('toToday', 'Do today')) : '<p class="empty">Nothing here.</p>');
};

VIEWS.waiting = () => {
  const items = db.tasks.filter(t => t.status === 'waiting')
    .sort((a, b) => (needsNudge(b) - needsNudge(a)) || ((a.waitingSince || 0) - (b.waitingSince || 0)));
  return `<form class="card" data-form="waiting">
      <input name="title" placeholder="What are you waiting for?" required>
      <div class="row2" style="margin-top:8px">
        <input name="who" placeholder="From whom?">
        <input name="nudge" type="number" min="1" value="3" inputmode="numeric" aria-label="Nudge after days">
      </div>
      <p class="hint">Number = remind me to nudge after that many days.</p>
      <button class="btn block primary">Add</button>
    </form>
    ${items.length ? list(items, btn('nudged', 'I nudged them') + btn('received', 'Got it → Today')) : '<p class="empty">Not waiting on anyone.</p>'}`;
};

VIEWS.review = () => {
  const now = Date.now(), weekAgo = addDays(startOfDay(), -6);
  const wins = db.tasks.filter(t => t.status === 'done' && t.doneAt >= weekAgo).sort((a, b) => b.doneAt - a.doneAt);
  const unpl = wins.filter(t => t.unplanned).length;
  const rotting = db.tasks.filter(t => t.status === 'active' && t.postponed >= 2).sort((a, b) => b.postponed - a.postponed);
  const nudges = db.tasks.filter(needsNudge);
  const inbox = db.tasks.filter(t => t.status === 'inbox').length;
  const active = db.tasks.filter(t => t.status === 'active').sort(byPriority);
  const stars = active.filter(t => t.star).length;
  const ago = db.lastReview ? daysBetween(db.lastReview, now) : null;
  return `<p class="hint">${ago == null ? 'No review yet' : `Last review ${ago === 0 ? 'today' : plural(ago, 'day') + ' ago'}`}. Takes about 10 minutes.</p>
    <h2>1 · Wins this week</h2>
    <div class="card stat"><b>${wins.length}</b> done${unpl ? ` · ${unpl} unplanned` : ''}</div>
    ${wins.length ? list(wins.slice(0, 15)) : ''}
    <h2>2 · Rotting tasks</h2>
    ${rotting.length ? list(rotting, btn('postpone', 'Decide')) : '<p class="empty">Nothing rotting.</p>'}
    <h2>3 · Waiting – nudge these</h2>
    ${nudges.length ? list(nudges, btn('nudged', 'I nudged them') + btn('received', 'Got it')) : '<p class="empty">No nudges needed.</p>'}
    <h2>4 · Inbox</h2>
    ${inbox ? `<button type="button" class="btn block" data-act="tab" data-tab="inbox">Sort ${plural(inbox, 'inbox item')} →</button>` : '<p class="empty">Inbox is empty.</p>'}
    <h2>5 · Top 3 for next week (${stars}/3)</h2>
    ${active.length ? list(active, t => btn('star', t.star ? '★ Unstar' : '☆ Star')) : '<p class="empty">No active tasks.</p>'}
    <button type="button" class="btn block primary" data-act="finishReview">Finish review</button>
    <h2>Settings &amp; backup</h2>
    <div class="card">
      <label for="cap">Daily capacity (hours)</label>
      <input id="cap" type="number" min="1" max="16" step="0.5" inputmode="decimal" value="${db.settings.capacityHours}" data-setting="capacityHours">
      <div class="row2" style="margin-top:12px">${btn('export', 'Export backup')}${btn('import', 'Import backup')}</div>
      <button type="button" class="btn danger block" data-act="clearOld">Clear done tasks older than 30 days</button>
      <p class="hint">Version ${VERSION} · Your data is stored only on this device.</p>
    </div>
    <input type="file" id="importFile" accept="application/json,.json" hidden>`;
};

/* ---------- render ---------- */
const TITLES = { inbox: 'Inbox', today: 'Today', later: 'Later', waiting: 'Waiting on', review: 'Weekly review' };
function setBadge(tab, n) {
  const b = document.querySelector(`.tabs [data-tab="${tab}"] .badge`);
  b.hidden = !n; b.textContent = n;
}
function render() {
  const tab = db.ui.tab;
  document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  $('#title').textContent = TITLES[tab];
  $('#sub').textContent = tab === 'today' ? new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' }) : '';
  setBadge('inbox', db.tasks.filter(t => t.status === 'inbox').length);
  setBadge('waiting', db.tasks.filter(needsNudge).length);
  $('#view').innerHTML = VIEWS[tab]();
}
function setTab(tab) { db.ui.tab = tab; save(); render(); window.scrollTo(0, 0); }

let toastTimer;
function toast(msg) {
  const el = $('#toast'); el.textContent = msg; el.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.hidden = true; }, 2200);
}

/* ---------- sheets (dialogs) ---------- */
const dlg = $('#sheet'), sf = $('#sheetForm');
let sheetHandler = null;
function openSheet(html, handler) { sf.innerHTML = html; sheetHandler = handler; dlg.showModal(); }
sf.addEventListener('click', e => {
  const b = e.target.closest('[data-sheet]'); if (!b) return;
  e.preventDefault();
  const v = b.dataset.sheet;
  if (v === 'cancel') { dlg.close(); return; }
  if (sheetHandler && sheetHandler(v, sf.elements) === false) return;
  dlg.close(); save(); render();
});
sf.addEventListener('submit', e => { e.preventDefault(); const b = sf.querySelector('[data-sheet].primary'); if (b) b.click(); });
dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });

function openEdit(t) {
  openSheet(`<h3>Edit task</h3>
    <label>Task</label><input name="title" value="${esc(t.title)}" required>
    <label>Why does this matter? (shown when you postpone)</label><input name="why" value="${esc(t.why)}">
    <div class="row2">
      <div><label>Energy</label><select name="energy">${opt('', t.energy, '—')}${opt('low', t.energy, 'Low')}${opt('med', t.energy, 'Medium')}${opt('high', t.energy, 'High')}</select></div>
      <div><label>Minutes</label><input name="minutes" type="number" min="1" inputmode="numeric" value="${t.minutes || ''}"></div>
    </div>
    <div class="row2">
      <div><label>Status</label><select name="status">${opt('inbox', t.status, 'Inbox')}${opt('active', t.status, 'Planned')}${opt('waiting', t.status, 'Waiting')}${opt('done', t.status, 'Done')}</select></div>
      <div><label>Date</label><input name="due" type="date" value="${toInput(t.due)}"></div>
    </div>
    <div class="row2">
      <div><label>Waiting on</label><input name="waitingOn" value="${esc(t.waitingOn)}"></div>
      <div><label>Nudge after (days)</label><input name="nudgeDays" type="number" min="1" inputmode="numeric" value="${t.nudgeDays}"></div>
    </div>
    <label>Notes</label><textarea name="notes" rows="3">${esc(t.notes)}</textarea>
    <p class="hint">Planned + no date = Someday. Planned + today/past date = Today.</p>
    <div class="sheet-acts">${sbtn('delete', 'Delete', 'danger')}${sbtn('cancel', 'Cancel')}${sbtn('save', 'Save', 'primary')}</div>`,
  (v, F) => {
    if (v === 'delete') { if (!confirm('Delete this task?')) return false; db.tasks = db.tasks.filter(x => x !== t); return; }
    const title = F.title.value.trim(); if (!title) { F.title.focus(); return false; }
    Object.assign(t, { title, why: F.why.value.trim(), energy: F.energy.value || null, minutes: +F.minutes.value || null,
      due: fromInput(F.due.value), notes: F.notes.value, waitingOn: F.waitingOn.value.trim(), nudgeDays: Math.max(1, +F.nudgeDays.value || 3) });
    const st = F.status.value;
    if (st !== t.status) {
      if (st === 'done') { t.prevStatus = t.status; t.doneAt = Date.now(); }
      if (st === 'waiting') t.waitingSince = Date.now();
      t.status = st;
    }
  });
}

function openPostpone(t) {
  const n = t.postponed, forced = n >= 3;
  openSheet(`<h3>${forced ? `Postponed ${n}× – time to decide` : 'Postpone'}</h3>
    <p>${esc(t.title)}</p>
    ${t.why ? `<div class="why"><b>Why it matters:</b> ${esc(t.why)}</div>` : ''}
    ${forced ? '<p class="hint">This keeps slipping. Do it, shrink it, park it or drop it.</p>' : ''}
    <div class="stack">
      ${forced ? sbtn('today', 'Do it today', 'primary') : sbtn('tomorrow', 'Tomorrow', 'primary') + sbtn('week', 'Next week')}
      ${n >= 2 ? sbtn('split', 'Break it into smaller steps') + sbtn('someday', 'Move to Someday (resets counter)') + sbtn('drop', 'Drop it', 'danger') : ''}
      ${sbtn('cancel', 'Cancel')}
    </div>
    <div id="splitBox" hidden>
      <label>Smaller steps – one per line (they go to Today)</label>
      <textarea name="steps" rows="4"></textarea>
      ${sbtn('splitSave', 'Create steps', 'block')}
    </div>`,
  (v, F) => {
    const sod = startOfDay();
    if (v === 'tomorrow') { t.due = addDays(sod, 1); t.postponed++; toast('Moved to tomorrow'); }
    if (v === 'week') { t.due = addDays(sod, 7); t.postponed++; toast('Moved to next week'); }
    if (v === 'today') { t.due = sod; }
    if (v === 'someday') { t.due = null; t.postponed = 0; toast('Parked in Someday'); }
    if (v === 'drop') { db.tasks = db.tasks.filter(x => x !== t); toast('Dropped. One less thing.'); }
    if (v === 'split') { sf.querySelector('#splitBox').hidden = false; F.steps.focus(); return false; }
    if (v === 'splitSave') {
      const steps = F.steps.value.split('\n').map(s => s.trim()).filter(Boolean);
      if (!steps.length) return false;
      const fresh = steps.map(s => { const p = parse(s); return newTask({ ...p, energy: p.energy || t.energy, status: 'active', due: sod }); });
      db.tasks.splice(db.tasks.indexOf(t), 1, ...fresh);
      toast(`Split into ${plural(fresh.length, 'step')}`);
    }
  });
}

function openWait(t) {
  openSheet(`<h3>Waiting on someone</h3><p>${esc(t.title)}</p>
    <label>Who?</label><input name="who" value="${esc(t.waitingOn)}" autofocus>
    <label>Remind me to nudge after (days)</label><input name="nudge" type="number" min="1" inputmode="numeric" value="${t.nudgeDays || 3}">
    <div class="sheet-acts">${sbtn('cancel', 'Cancel')}${sbtn('ok', 'Save', 'primary')}</div>`,
  (v, F) => {
    Object.assign(t, { status: 'waiting', waitingOn: F.who.value.trim(), nudgeDays: Math.max(1, +F.nudge.value || 3), waitingSince: Date.now() });
  });
}

function openLogWin() {
  openSheet(`<h3>Log a win</h3><p class="hint">Something you did that wasn't on the list. It counts.</p>
    <input name="title" placeholder="e.g. Fixed the bike" autofocus>
    <div class="sheet-acts">${sbtn('cancel', 'Cancel')}${sbtn('ok', 'Log it', 'primary')}</div>`,
  (v, F) => {
    const x = F.title.value.trim(); if (!x) return false;
    db.tasks.push(newTask({ title: x, status: 'done', unplanned: true, doneAt: Date.now() }));
    toast('Logged 🎉');
  });
}

/* ---------- backup ---------- */
async function exportData() {
  const name = `todo-backup-${toInput(Date.now())}.json`;
  const blob = new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' });
  const file = new File([blob], name, { type: 'application/json' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

/* ---------- events ---------- */
document.querySelector('.tabs').addEventListener('click', e => {
  const b = e.target.closest('[data-tab]'); if (b) setTab(b.dataset.tab);
});

$('#view').addEventListener('click', e => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  const li = el.closest('[data-id]'), t = li ? find(li.dataset.id) : null;
  const sod = startOfDay();
  switch (el.dataset.act) {
    case 'toggle':
      if (t.status === 'done') { t.status = t.prevStatus && t.prevStatus !== 'done' ? t.prevStatus : 'active'; t.doneAt = null; if (t.status === 'active' && t.due == null) t.due = sod; }
      else { t.prevStatus = t.status; t.status = 'done'; t.doneAt = Date.now(); toast('Done ✓'); }
      break;
    case 'edit': openEdit(t); return;
    case 'postpone': openPostpone(t); return;
    case 'toWaiting': openWait(t); return;
    case 'logwin': openLogWin(); return;
    case 'toToday': t.status = 'active'; t.due = sod; toast('Moved to Today'); break;
    case 'toLater': t.status = 'active'; t.due = null; toast('Moved to Later'); break;
    case 'nudged': t.waitingSince = Date.now(); toast('Nudge timer reset'); break;
    case 'received': t.status = 'active'; t.due = sod; toast('Moved to Today'); break;
    case 'star':
      if (!t.star && db.tasks.filter(x => x.status === 'active' && x.star).length >= 3) { toast('Top 3 only – unstar one first'); return; }
      t.star = !t.star; break;
    case 'filter': db.ui[el.dataset.name] = el.dataset.val; break;
    case 'tab': setTab(el.dataset.tab); return;
    case 'finishReview': db.lastReview = Date.now(); save(); toast('Review done – nice work'); setTab('today'); return;
    case 'export': exportData(); return;
    case 'import': $('#importFile').click(); return;
    case 'clearOld': {
      const cutoff = addDays(sod, -30);
      const old = db.tasks.filter(x => x.status === 'done' && x.doneAt < cutoff).length;
      if (!old) { toast('Nothing to clear'); return; }
      if (!confirm(`Delete ${plural(old, 'old done task')}?`)) return;
      db.tasks = db.tasks.filter(x => !(x.status === 'done' && x.doneAt < cutoff));
      break;
    }
  }
  save(); render();
});

$('#view').addEventListener('submit', e => {
  e.preventDefault();
  const f = e.target, kind = f.dataset.form, F = f.elements;
  if (kind === 'dump') {
    const lines = F.dump.value.split('\n').map(s => s.trim()).filter(Boolean);
    if (!lines.length) return;
    lines.forEach(l => { const p = parse(l); if (p.title) db.tasks.push(newTask({ ...p, status: p.due != null ? 'active' : 'inbox' })); });
    toast(`${plural(lines.length, 'item')} added`);
  } else if (kind === 'today' || kind === 'later') {
    const p = parse(F.q.value); if (!p.title) return;
    db.tasks.push(newTask({ ...p, status: 'active', due: p.due != null ? p.due : (kind === 'today' ? startOfDay() : null) }));
  } else if (kind === 'waiting') {
    const title = F.title.value.trim(); if (!title) return;
    db.tasks.push(newTask({ title, status: 'waiting', waitingOn: F.who.value.trim(), waitingSince: Date.now(), nudgeDays: Math.max(1, +F.nudge.value || 3) }));
  }
  save(); render();
  const again = document.querySelector(`[data-form="${kind}"] input[name="q"]`);
  if (again) again.focus();
});

$('#view').addEventListener('change', e => {
  const el = e.target;
  if (el.id === 'importFile' && el.files[0]) {
    el.files[0].text().then(txt => {
      const d = JSON.parse(txt);
      if (!d || !Array.isArray(d.tasks)) throw new Error('bad');
      if (!confirm(`Replace all current data with this backup (${plural(d.tasks.length, 'task')})?`)) return;
      db = migrate(d); save(); render(); toast('Backup restored');
    }).catch(() => toast('That file is not a valid backup'));
  }
  if (el.dataset.setting === 'capacityHours') {
    const v = parseFloat(el.value);
    if (v > 0) { db.settings.capacityHours = v; save(); toast('Saved'); }
  }
});

// Re-render when returning to the app (e.g. the day changed)
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { db = load(); render(); } });

/* ---------- service worker + update banner ---------- */
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').then(reg => {
    const show = worker => {
      $('#update').hidden = false;
      $('#updateBtn').onclick = () => worker.postMessage('skipWaiting');
    };
    if (reg.waiting && navigator.serviceWorker.controller) show(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const nw = reg.installing;
      nw.addEventListener('statechange', () => { if (nw.state === 'installed' && navigator.serviceWorker.controller) show(nw); });
    });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
  }).catch(() => {});
  let refreshing = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!refreshing) { refreshing = true; location.reload(); } });
}

render();

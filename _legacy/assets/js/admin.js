/* ==========================================================
   Leonards Homes — Admin dashboard logic
   All sections read and write through the PHP API (MySQL).
   ========================================================== */
(function () {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const A = LH.admin;

  const I = {
    dash: '<rect x="3" y="3" width="7" height="9" rx="2"/><rect x="14" y="3" width="7" height="5" rx="2"/><rect x="14" y="12" width="7" height="9" rx="2"/><rect x="3" y="16" width="7" height="5" rx="2"/>',
    home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    inbox: '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.5 5h13L22 12v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-6z"/>',
    city: '<path d="M3 21h18M5 21V8h6v13M13 21V3h6v18"/>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
    users: '<circle cx="9" cy="8" r="4"/><path d="M2 21a7 7 0 0 1 14 0M17 3.5a4 4 0 0 1 0 8M22 21a7 7 0 0 0-4-6.3"/>',
    star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
    tool: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z"/>',
    shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>',
    cog: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    edit: '<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>',
    trend: '<path d="M3 17l6-6 4 4 8-8M14 7h7v7"/>',
    check: '<path d="M5 12l5 5L20 7"/>'
  };
  const ic = (n, cls = 'i') => `<svg class="${cls}" viewBox="0 0 24 24">${I[n]}</svg>`;

  /* ---------- Section definitions (drive tables + forms) ---------- */
  const TYPES = ['sale', 'rent', 'airbnb', 'land'];
  const SECTIONS = {
    dashboard: { label: 'Dashboard', icon: 'dash', group: 'Overview', crumb: 'Overview of your website' },
    leads: { one: 'lead', label: 'Leads & Enquiries', icon: 'inbox', group: 'Sales', crumb: 'Enquiries from the website form', title: 'name',
      columns: [['name', 'Name', r => `<div class="t">${esc(r.name)}</div><div class="s">${esc(r.phone)}${r.email ? ' · ' + esc(r.email) : ''}</div>`],
                ['interest', 'Interest', r => esc(r.interest)], ['property', 'Property', r => esc(r.property || '—')],
                ['status', 'Status', r => statusSelect(r)], ['created_at', 'Received', r => `<span class="s">${esc((r.created_at || '').slice(0, 16))}</span>`]],
      fields: [['name', 'Name'], ['phone', 'Phone'], ['email', 'Email', 'email'], ['interest', 'Interest'], ['property', 'Property'],
               ['status', 'Status', 'select', ['new', 'contacted', 'viewing', 'closed', 'lost']], ['message', 'Message', 'textarea']] },
    properties: { one: 'property', label: 'Properties', icon: 'home', group: 'Sales', crumb: 'Listings shown on the website', title: 'title',
      columns: [['image', '', r => `<img class="thumb" src="${esc(r.image)}" alt="" loading="lazy">`],
                ['title', 'Property', r => `<div class="t">${esc(r.title)}</div><div class="s">${esc(r.location)}</div>`],
                ['type', 'Type', r => `<span class="tag ${esc(r.type)}">${esc(r.type)}</span>`],
                ['price', 'Price', r => r.price ? 'GHS ' + Number(r.price).toLocaleString() : '<span class="s">On request</span>'],
                ['status', 'Status', r => `<span class="tag ${esc(r.status || 'available')}">${esc(r.status || 'available')}</span>`],
                ['featured', 'Featured', r => +r.featured ? ic('check') : '']],
      fields: [['title', 'Title', 'text', null, true], ['type', 'Type', 'select', TYPES], ['location', 'Location'], ['price', 'Price (GHS)', 'number'],
               ['beds', 'Bedrooms'], ['furnishing', 'Furnishing'], ['status', 'Status', 'select', ['available', 'reserved', 'sold', 'rented', 'hidden']],
               ['featured', 'Show on homepage', 'switch'], ['image', 'Image URL', 'image'], ['description', 'Description', 'textarea']] },
    developments: { one: 'development', label: 'Developments', icon: 'city', group: 'Content', crumb: 'Completed projects', title: 'name',
      columns: [['image', '', r => `<img class="thumb" src="${esc(r.image)}" alt="" loading="lazy">`], ['name', 'Project', r => `<div class="t">${esc(r.name)}</div>`], ['category', 'Category', r => esc(r.category)]],
      fields: [['name', 'Project name', 'text', null, true], ['category', 'Category'], ['sort_order', 'Order', 'number'], ['image', 'Image URL', 'image']] },
    services: { one: 'service', label: 'Services', icon: 'grid', group: 'Content', crumb: 'Services on the homepage', title: 'title',
      columns: [['title', 'Service', r => `<div class="t">${esc(r.title)}</div><div class="s">${esc(r.description)}</div>`], ['icon', 'Icon', r => esc(r.icon)]],
      fields: [['title', 'Title', 'text', null, true], ['icon', 'Icon', 'select', ['home', 'build', 'map', 'key', 'tool', 'city']], ['sort_order', 'Order', 'number'], ['description', 'Description', 'textarea']] },
    team: { one: 'team member', label: 'Team', icon: 'users', group: 'About page', crumb: 'Team members on the About page', title: 'name',
      columns: [['photo', '', r => `<img class="avatar-img" src="${esc(r.photo)}" alt="" loading="lazy">`], ['name', 'Name', r => `<div class="t">${esc(r.name)}</div><div class="s">${esc(r.role)}</div>`]],
      fields: [['name', 'Full name', 'text', null, true], ['role', 'Role'], ['sort_order', 'Order', 'number'], ['photo', 'Photo URL', 'image'], ['bio', 'Short bio', 'textarea']] },
    values: { one: 'value', label: 'Values', icon: 'star', group: 'About page', crumb: 'The Leonards Values', title: 'title',
      columns: [['title', 'Value', r => `<div class="t">${esc(r.title)}</div><div class="s">${esc(r.description)}</div>`]],
      fields: [['title', 'Title', 'text', null, true], ['sort_order', 'Order', 'number'], ['description', 'Description', 'textarea']] },
    methods: { one: 'capability', label: 'How We Work', icon: 'tool', group: 'About page', crumb: 'Capabilities on the About page', title: 'title',
      columns: [['image', '', r => `<img class="thumb" src="${esc(r.image)}" alt="" loading="lazy" style="object-fit:contain">`], ['title', 'Capability', r => `<div class="t">${esc(r.title)}</div><div class="s">${esc(r.description)}</div>`]],
      fields: [['title', 'Title', 'text', null, true], ['sort_order', 'Order', 'number'], ['image', 'Icon / image URL', 'image'], ['description', 'Description', 'textarea']] },
    users: { one: 'user', label: 'Users & Roles', icon: 'shield', group: 'System', crumb: 'Who can sign in, and what they can do', title: 'name',
      columns: [['name', 'User', r => `<div class="t">${esc(r.name)}</div><div class="s">${esc(r.email)}</div>`], ['role', 'Role', r => `<span class="tag viewing">${esc((r.role || '').replace('_', ' '))}</span>`], ['active', 'Active', r => +r.active ? ic('check') : '']],
      fields: [['name', 'Name', 'text', null, true], ['email', 'Email', 'email', null, true], ['role', 'Role', 'select', ['super_admin', 'manager', 'agent', 'marketing']], ['active', 'Active', 'switch']] },
    settings: { label: 'Site Settings', icon: 'cog', group: 'System', crumb: 'Contact details, homepage and About page text' },
    activity: { label: 'Activity Log', icon: 'clock', group: 'System', crumb: 'Who changed what' }
  };
  // Mirrors the permissions enforced in api/admin.php
  const PERMS = {
    super_admin: Object.keys(SECTIONS),
    manager: ['dashboard', 'leads', 'properties', 'developments', 'activity'],
    agent: ['dashboard', 'leads', 'properties'],
    marketing: ['dashboard', 'services', 'team', 'values', 'methods', 'developments', 'settings']
  };

  let user = null, current = 'dashboard', rows = [];
  const toast = (msg, kind = 'ok') => { const t = document.createElement('div'); t.className = 'toast ' + kind; t.textContent = msg; $('#toasts').append(t); setTimeout(() => t.remove(), 3200); };
  const statusSelect = r => `<select class="status" data-id="${r.id}">${['new', 'contacted', 'viewing', 'closed', 'lost'].map(s => `<option ${s === r.status ? 'selected' : ''}>${s}</option>`).join('')}</select>`;

  /* ---------- Auth ---------- */
  async function boot() {
    document.addEventListener('lh:demo', () => $('#demoPill').classList.add('show'));
    const me = await A.me();
    if (me.user) return start(me.user);
    if (LH.isDemo) {
      $('#authHint').textContent = 'Demo mode (no database connected): sign in with any email and password.';
    } else {
      try {
        const r = await fetch('../api/setup.php').then(r => r.json());
        if (r.needs_setup) setupMode();
      } catch (e) { /* setup.php removed: normal login */ }
    }
    $('#loginForm').onsubmit = login;
  }
  let setup = false;
  function setupMode() {
    setup = true;
    $('#authTitle').textContent = 'Create the first admin';
    $('#authSub').textContent = 'One-time setup: this account will be the Super Admin.';
    $('#nameRow').hidden = false; $('#lName').required = true;
    $('#lPass').autocomplete = 'new-password'; $('#lPass').minLength = 10;
    $('#authBtn').textContent = 'Create account';
    $('#authHint').textContent = 'Use at least 10 characters. Delete api/setup.php afterwards.';
  }
  async function login(e) {
    e.preventDefault();
    const email = $('#lEmail').value, pass = $('#lPass').value, err = $('#authErr');
    err.textContent = '';
    $('#authBtn').disabled = true;
    try {
      if (setup) {
        const r = await fetch('../api/setup.php', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: $('#lName').value, email, password: pass }) });
        const d = await r.json(); if (!r.ok) throw new Error(d.error);
      }
      const r = await A.login(email, pass);
      return start(r.user);
    } catch (ex) { err.textContent = ex.message || 'Sign in failed.'; }
    $('#authBtn').disabled = false;
  }
  function start(u) {
    user = u;
    $('#auth').remove(); $('#app').hidden = false;
    $('#uName').textContent = u.name; $('#uRole').textContent = (u.role || '').replace('_', ' ');
    $('#uAvatar').textContent = (u.name || 'A').trim()[0].toUpperCase();
    buildNav();
    go(location.hash.slice(1) || 'dashboard');
  }
  $('#logout').onclick = async () => { await A.logout().catch(() => {}); location.reload(); };

  /* ---------- Navigation ---------- */
  function buildNav() {
    const allowed = PERMS[user.role] || ['dashboard'];
    let group = '', html = '';
    Object.entries(SECTIONS).forEach(([k, s]) => {
      if (!allowed.includes(k)) return;
      if (s.group !== group) { group = s.group; html += `<div class="label">${group}</div>`; }
      html += `<button class="nav-item" data-go="${k}">${ic(s.icon)}<span>${s.label}</span>${k === 'leads' ? '<em class="count" id="newCount" hidden></em>' : ''}</button>`;
    });
    $('#nav').innerHTML = html;
    $$('[data-go]').forEach(b => b.onclick = () => { go(b.dataset.go); closeMenu(); });
    refreshCount();
  }
  async function refreshCount() {
    try {
      const { rows } = await A.list('leads');
      const n = rows.filter(r => r.status === 'new').length, el = $('#newCount');
      if (el) { el.textContent = n; el.hidden = !n; }
    } catch (e) {}
  }
  const side = $('#side'), scrim = $('#scrim');
  const closeMenu = () => { side.classList.remove('open'); scrim.classList.remove('open'); };
  $('#menuBtn').onclick = () => { side.classList.add('open'); scrim.classList.add('open'); };
  scrim.onclick = closeMenu;

  function go(key) {
    if (!SECTIONS[key] || !(PERMS[user.role] || []).includes(key)) key = 'dashboard';
    current = key; location.hash = key;
    $$('.nav-item').forEach(b => b.classList.toggle('active', b.dataset.go === key));
    $('#viewTitle').textContent = SECTIONS[key].label;
    $('#viewCrumb').textContent = SECTIONS[key].crumb;
    $('#q').value = ''; $('#q').oninput = null;
    $('#q').parentElement.style.visibility = SECTIONS[key].columns ? '' : 'hidden';
    const v = $('#view'); v.className = ''; void v.offsetWidth; v.className = 'view';
    if (key === 'dashboard') return dashboard();
    if (key === 'settings') return settingsView();
    if (key === 'activity') return activityView();
    return tableView(key);
  }

  /* ---------- Dashboard ---------- */
  async function dashboard() {
    const v = $('#view');
    v.innerHTML = '<div class="card panel empty">Loading…</div>';
    let s;
    if (LH.isDemo) {
      const L = LH.DEMO.leads, P = LH.DEMO.properties;
      const months = []; for (let i = 5; i >= 0; i--) { const d = new Date(); d.setMonth(d.getMonth() - i); months.push({ m: d.toLocaleString('en', { month: 'short' }), n: [3, 5, 4, 7, 6, 0][5 - i] }); }
      months[5].n = L.length;
      const by = {}; L.forEach(l => by[l.interest] = (by[l.interest] || 0) + 1);
      s = { properties: P.length, leads_new: L.filter(l => l.status === 'new').length, leads_week: L.length, leads_total: L.length, closed: L.filter(l => l.status === 'closed').length, developments: LH.DEMO.developments.length, by_month: months, by_interest: Object.entries(by).map(([label, n]) => ({ label, n })) };
    } else {
      try { s = await A.list('stats'); } catch (e) { v.innerHTML = `<div class="card panel empty">${esc(e.message)}</div>`; return; }
    }
    const max = Math.max(1, ...s.by_month.map(m => +m.n));
    const colors = ['#2b30a6', '#38bdf8', '#3a47d5', '#7dd3fc', '#181b66', '#93c5fd', '#6366f1'];
    const total = s.by_interest.reduce((a, b) => a + +b.n, 0) || 1;
    let acc = 0;
    const stops = s.by_interest.map((x, i) => { const a = acc; acc += +x.n / total * 360; return `${colors[i % colors.length]} ${a}deg ${acc}deg`; }).join(',') || '#e3e7f5 0deg 360deg';
    const conv = s.leads_total ? Math.round(s.closed / s.leads_total * 100) : 0;
    v.innerHTML = `
      <div class="kpis">
        <div class="card kpi"><div class="ic">${ic('home')}</div><b>${s.properties}</b><span>Live properties</span></div>
        <div class="card kpi"><div class="ic">${ic('inbox')}</div><b>${s.leads_new}</b><span>New leads to answer</span></div>
        <div class="card kpi"><div class="ic">${ic('trend')}</div><b>${s.leads_week}</b><span>Leads this week</span></div>
        <div class="card kpi"><div class="ic">${ic('check')}</div><b>${conv}%</b><span>Leads closed</span></div>
      </div>
      <div class="grid-2">
        <div class="card panel"><div class="panel-head"><div><h2>Leads per month</h2><p>Website enquiries, last 6 months</p></div></div>
          <div class="bars">${s.by_month.map(m => `<div class="bar"><i data-v="${m.n}" style="height:${Math.max(4, m.n / max * 100)}%"></i><small>${esc(m.m)}</small></div>`).join('')}</div></div>
        <div class="card panel"><div class="panel-head"><div><h2>What buyers want</h2><p>Leads by interest</p></div></div>
          <div class="donut-wrap"><div class="donut" style="background:conic-gradient(${stops})"><b>${s.leads_total}</b></div>
          <ul class="legend">${s.by_interest.map((x, i) => `<li><i style="background:${colors[i % colors.length]}"></i>${esc(x.label)} <b>${x.n}</b></li>`).join('') || '<li>No leads yet</li>'}</ul></div></div>
      </div>
      <div class="card panel"><div class="panel-head"><div><h2>Latest enquiries</h2><p>Reply quickly: fast responses win more buyers</p></div>
        ${(PERMS[user.role] || []).includes('leads') ? '<button class="btn btn-ghost" data-jump="leads">View all leads</button>' : ''}</div>
        <div class="table-wrap" id="recent"><div class="empty">Loading…</div></div></div>`;
    $$('[data-jump]').forEach(b => b.onclick = () => go(b.dataset.jump));
    if ((PERMS[user.role] || []).includes('leads')) {
      const { rows: L } = await A.list('leads');
      $('#recent').innerHTML = L.length ? table('leads', L.slice(0, 6), false) : '<div class="empty">No enquiries yet.</div>';
      bindStatus();
    } else $('#recent').innerHTML = '<div class="empty">You do not have access to leads.</div>';
  }

  /* ---------- Generic table view ---------- */
  async function tableView(key) {
    const sec = SECTIONS[key], v = $('#view');
    v.innerHTML = `<div class="card panel"><div class="panel-head"><div><h2>${sec.label}</h2><p id="countLine"></p></div>
      ${key !== 'leads' || user.role !== 'agent' ? `<button class="btn btn-primary" id="addBtn">${ic('plus')}Add ${sec.one}</button>` : ''}</div>
      <div class="table-wrap" id="tbl"><div class="empty">Loading…</div></div></div>`;
    try { rows = (await A.list(key)).rows; } catch (e) { $('#tbl').innerHTML = `<div class="empty">${esc(e.message)}</div>`; return; }
    render();
    $('#addBtn') && ($('#addBtn').onclick = () => openForm(key));
    $('#q').oninput = render;
    function render() {
      const q = $('#q').value.toLowerCase();
      const list = q ? rows.filter(r => JSON.stringify(r).toLowerCase().includes(q)) : rows;
      $('#countLine').textContent = `${list.length} record${list.length === 1 ? '' : 's'}`;
      $('#tbl').innerHTML = list.length ? table(key, list, true) : '<div class="empty">Nothing here yet. Add the first one.</div>';
      bindStatus();
      $$('[data-edit]').forEach(b => b.onclick = () => openForm(key, rows.find(r => r.id == b.dataset.edit)));
      $$('[data-del]').forEach(b => b.onclick = () => del(key, b.dataset.del));
    }
  }
  function table(key, list, actions) {
    const sec = SECTIONS[key];
    const canDelete = user.role !== 'agent';
    return `<table><thead><tr>${sec.columns.map(c => `<th>${c[1]}</th>`).join('')}${actions ? '<th></th>' : ''}</tr></thead><tbody>
      ${list.map(r => `<tr>${sec.columns.map(c => `<td>${c[2](r)}</td>`).join('')}
        ${actions ? `<td><div class="actions"><button class="icon-btn" data-edit="${r.id}" title="Edit" aria-label="Edit">${ic('edit')}</button>${canDelete ? `<button class="icon-btn del" data-del="${r.id}" title="Delete" aria-label="Delete">${ic('trash')}</button>` : ''}</div></td>` : ''}</tr>`).join('')}
      </tbody></table>`;
  }
  function bindStatus() {
    $$('select.status').forEach(s => s.onchange = async () => {
      try { await A.save('leads', { id: +s.dataset.id, status: s.value }); toast('Lead marked as ' + s.value); refreshCount(); }
      catch (e) { toast(e.message, 'err'); }
    });
  }
  async function del(key, id) {
    const r = rows.find(x => x.id == id);
    if (!confirm(`Delete "${r[SECTIONS[key].title] || 'this record'}"? This cannot be undone.`)) return;
    try { await A.remove(key, id); toast('Deleted'); go(key); } catch (e) { toast(e.message, 'err'); }
  }

  /* ---------- Modal form ---------- */
  let formKey = null, formRow = null;
  function openForm(key, row = {}) {
    formKey = key; formRow = row;
    const sec = SECTIONS[key];
    $('#modalTitle').textContent = (row.id ? 'Edit ' : 'Add ') + sec.one;
    $('#modalFields').innerHTML = sec.fields.map(([name, label, type = 'text', opts, req]) => {
      const val = row[name] ?? (type === 'switch' ? (name === 'active' ? 1 : 0) : '');
      const full = ['textarea', 'image'].includes(type) ? ' full' : '';
      if (type === 'select') return `<div class="fld${full}"><label>${label}</label><select name="${name}">${opts.map(o => `<option ${o == val ? 'selected' : ''}>${o}</option>`).join('')}</select></div>`;
      if (type === 'textarea') return `<div class="fld full"><label>${label}</label><textarea name="${name}">${esc(val)}</textarea></div>`;
      if (type === 'switch') return `<label class="switch"><input type="checkbox" name="${name}" ${+val ? 'checked' : ''}><i></i>${label}</label>`;
      if (type === 'image') return `<div class="fld full"><label>${label}</label><input name="${name}" type="url" value="${esc(val)}" placeholder="https://..."><img class="preview" alt=""></div>`;
      return `<div class="fld${full}"><label>${label}</label><input name="${name}" type="${type}" value="${esc(val)}" ${req ? 'required' : ''}></div>`;
    }).join('');
    $$('#modalFields input[type=url]').forEach(inp => {
      const pv = inp.nextElementSibling, show = () => { pv.src = inp.value; pv.style.display = inp.value ? 'block' : 'none'; };
      inp.oninput = show; show();
    });
    $('#modal').classList.add('open');
    setTimeout(() => $('#modalFields input, #modalFields select')?.focus(), 50);
  }
  const closeModal = () => $('#modal').classList.remove('open');
  $('#modalCancel').onclick = closeModal;
  $('#modal').onclick = e => { if (e.target.id === 'modal') closeModal(); };
  addEventListener('keydown', e => e.key === 'Escape' && closeModal());
  $('#modalForm').onsubmit = async e => {
    e.preventDefault();
    const data = { id: formRow.id };
    $$('#modalFields [name]').forEach(f => data[f.name] = f.type === 'checkbox' ? (f.checked ? 1 : 0) : f.value);
    if (data.price === '') data.price = null;
    try {
      const r = await A.save(formKey, data);
      closeModal(); toast('Saved');
      if (r.temp_password) alert(`User created. Temporary password: ${r.temp_password}\nShare it privately and ask them to change it.`);
      go(formKey);
    } catch (ex) { toast(ex.message, 'err'); }
  };

  /* ---------- Settings ---------- */
  async function settingsView() {
    const v = $('#view');
    const { rows: s } = await A.list('settings');
    const groups = {
      'Contact details': [['phone1', 'Phone 1'], ['phone2', 'Phone 2'], ['whatsapp', 'WhatsApp number (e.g. 233574825365)'], ['email', 'Email'], ['address', 'Office address', 1]],
      'Social media': [['facebook', 'Facebook URL'], ['instagram', 'Instagram URL'], ['youtube', 'YouTube URL'], ['tiktok', 'TikTok URL']],
      'Homepage': [['hero_title', 'Headline', 1], ['hero_subtitle', 'Intro text', 2], ['hero_image', 'Background image URL', 1]],
      'About page': [['about_title', 'Page title', 1], ['about_intro', 'Introduction', 2], ['about_image1', 'Main image URL'], ['about_image2', 'Second image URL'], ['vision', 'Our vision', 2], ['mission', 'Our mission', 2]]
    };
    v.innerHTML = `<form class="card panel" id="setForm"><div class="panel-head"><div><h2>Site settings</h2><p>Changes appear on the website straight away</p></div><button class="btn btn-primary" type="submit">${ic('check')}Save changes</button></div>
      <div class="settings-grid">${Object.entries(groups).map(([g, fs]) => `<h3>${g}</h3>` + fs.map(([k, l, w]) =>
        `<div class="fld"${w ? ' style="grid-column:1/-1"' : ''}><label>${l}</label>${w === 2 ? `<textarea name="${k}">${esc(s[k])}</textarea>` : `<input name="${k}" value="${esc(s[k])}">`}</div>`).join('')).join('')}</div></form>`;
    $('#setForm').onsubmit = async e => {
      e.preventDefault();
      try { await A.save('settings', Object.fromEntries(new FormData(e.target))); toast('Settings saved'); } catch (ex) { toast(ex.message, 'err'); }
    };
  }

  /* ---------- Activity ---------- */
  async function activityView() {
    const v = $('#view');
    let list = [];
    if (!LH.isDemo) { try { list = (await A.list('activity')).rows; } catch (e) {} }
    v.innerHTML = `<div class="card panel"><div class="panel-head"><div><h2>Recent activity</h2><p>Last 50 actions by staff</p></div></div>
      <div class="table-wrap">${list.length ? `<table><thead><tr><th>When</th><th>Who</th><th>Action</th><th>Section</th></tr></thead><tbody>${list.map(a => `<tr><td class="s">${esc(a.created_at)}</td><td class="t">${esc(a.name || '—')}</td><td><span class="tag viewing">${esc(a.action)}</span></td><td>${esc(a.entity)}${a.entity_id ? ' #' + a.entity_id : ''}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">Activity appears here once the database is connected.</div>'}</div></div>`;
  }

  boot();
})();

/* Access & Roles (developer only): what each role can open, each user's role and personal access, and assigning work. */
import { useEffect, useMemo, useState } from 'react';
import { get, post } from '../shared/api';
import { Modal, Switch, alertDialog, confirmDialog, useToast } from '../shared/ui';
import Loading from './Loading';
import { Ic, TableSearch, matchRow } from './ui';
import { ROLE_LABEL, SECTIONS } from './sections';
import { useAdmin, useLive } from './context';

const label = k => SECTIONS[k]?.label || k;

function Matrix({ d, onSaved }) {
  const toast = useToast();
  const [roles, setRoles] = useState(d.roles);
  const [busy, setBusy] = useState(false);
  useEffect(() => setRoles(d.roles), [d.roles]);
  const dirty = JSON.stringify(roles) !== JSON.stringify(d.roles);
  const toggle = (role, s) => setRoles(r => ({ ...r, [role]: r[role].includes(s) ? r[role].filter(x => x !== s) : [...r[role], s] }));
  const save = async reset => {
    if (reset && !(await confirmDialog({ title: 'Reset role permissions?', message: 'Every role goes back to its default sections. People with personal access keep theirs.', confirmLabel: 'Reset to defaults', danger: true }))) return;
    setBusy(true);
    try { await post('admin/access/roles', reset ? { reset: true } : { roles }); toast(reset ? 'Default permissions restored' : 'Role permissions saved: staff menus update now'); onSaved(); }
    catch (e) { toast(e.message, 'err'); }
    setBusy(false);
  };
  return (
    <div className="card panel">
      <div className="panel-head">
        <div><h2>Role permissions</h2><p>Tick the sections each role can open. Super Admin always has everything except this page.</p></div>
        <div className="tools">
          <button className="btn btn-outline btn-sm" disabled={busy} onClick={() => save(true)}><Ic n="refresh" />Defaults</button>
          <button className="btn btn-primary" disabled={busy || !dirty} onClick={() => save(false)}><Ic n="check" />Save permissions</button>
        </div>
      </div>
      <div className="table-wrap">
        <table className="matrix">
          <thead><tr><th>Section</th><th>Super Admin</th>{d.editable.map(r => <th key={r}>{ROLE_LABEL[r]}</th>)}</tr></thead>
          <tbody>
            {d.sections.map(s => (
              <tr key={s}>
                <td className="t"><Ic n={SECTIONS[s]?.icon || 'file'} /> {label(s)}</td>
                <td><span className="chk on locked" aria-label="Always">✓</span></td>
                {d.editable.map(r => (
                  <td key={r}>
                    <label className={`chk${roles[r].includes(s) ? ' on' : ''}${s === 'dashboard' ? ' locked' : ''}`}>
                      <input type="checkbox" checked={roles[r].includes(s)} disabled={s === 'dashboard'} onChange={() => toggle(r, s)} aria-label={`${ROLE_LABEL[r]}: ${label(s)}`} />
                      {roles[r].includes(s) ? '✓' : ''}
                    </label>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function UserAccess({ u, d, onClose, onSaved }) {
  const toast = useToast();
  const custom = Array.isArray(u.sections);
  const [useCustom, setUseCustom] = useState(custom);
  const [list, setList] = useState(custom ? u.sections : (d.roles[u.role] || []));
  const all = ['developer', 'super_admin'].includes(u.role);
  const save = async () => {
    try { await post(`admin/access/users/${u.id}`, { sections: useCustom ? list : null }); toast('Access saved'); onSaved(); onClose(); }
    catch (e) { toast(e.message, 'err'); }
  };
  return (
    <Modal open onClose={onClose} title={`Access for ${u.name}`} labelledBy="ua-title"
      actions={<><button className="btn btn-ghost" onClick={onClose}>Cancel</button><button className="btn btn-primary" onClick={save} disabled={all}>Save</button></>}>
      {all ? <p className="note info">{ROLE_LABEL[u.role]} accounts can open every section.</p> : <>
        <Switch checked={useCustom} onChange={v => { setUseCustom(v); if (!v) setList(d.roles[u.role] || []); }} label={useCustom ? 'Personal access (overrides the role)' : `Same as the ${ROLE_LABEL[u.role]} role`} />
        <div className="chips" style={{ marginTop: 12 }}>
          {d.sections.map(s => (
            <button key={s} type="button" className={`chip${list.includes(s) ? ' on' : ''}`} disabled={!useCustom} aria-pressed={list.includes(s)}
              onClick={() => setList(l => l.includes(s) ? l.filter(x => x !== s) : [...l, s])}>{list.includes(s) && <Ic n="check" />}{label(s)}</button>
          ))}
        </div>
      </>}
    </Modal>
  );
}

function Assign({ d, onDone }) {
  const toast = useToast();
  const people = d.users.filter(u => +u.active);
  const [from, setFrom] = useState('unassigned');
  const [to, setTo] = useState('');
  const [what, setWhat] = useState('both');
  const src = from === 'unassigned' ? d.unassigned : (() => { const u = d.users.find(x => String(x.id) === String(from)); return u ? { leads: u.open_leads, tours: u.open_tours } : { leads: 0, tours: 0 }; })();
  const count = (what !== 'tours' ? src.leads : 0) + (what !== 'leads' ? src.tours : 0);
  const go = async () => {
    try { const r = await post('admin/access/reassign', { from, to, what }); toast(`Moved ${r.moved.leads} lead(s) and ${r.moved.tours} tour(s)`); onDone(); }
    catch (e) { toast(e.message, 'err'); }
  };
  return (
    <div className="card panel">
      <div className="panel-head"><div><h2>Assign work</h2><p>Move open leads and upcoming tours from one person (or the unassigned queue) to another.</p></div></div>
      <div className="assign-row">
        <label className="fld"><span>From</span><select value={from} onChange={e => setFrom(e.target.value)}>
          <option value="unassigned">Unassigned queue ({d.unassigned.leads} leads, {d.unassigned.tours} tours)</option>
          {d.users.map(u => <option key={u.id} value={u.id}>{u.name} ({u.open_leads} leads, {u.open_tours} tours)</option>)}</select></label>
        <span className="assign-arrow" aria-hidden="true"><Ic n="right" /></span>
        <label className="fld"><span>To</span><select value={to} onChange={e => setTo(e.target.value)}>
          <option value="">Choose a person…</option>
          {people.filter(u => String(u.id) !== String(from)).map(u => <option key={u.id} value={u.id}>{u.name} · {ROLE_LABEL[u.role]}</option>)}</select></label>
        <label className="fld"><span>What</span><select value={what} onChange={e => setWhat(e.target.value)}>
          <option value="both">Leads and tours</option><option value="leads">Leads only</option><option value="tours">Tours only</option></select></label>
        <button className="btn btn-primary" disabled={!to || !count} onClick={go}><Ic n="swap" />Assign {count || ''}</button>
      </div>
    </div>
  );
}

export default function Access() {
  const { user } = useAdmin();
  const toast = useToast();
  const [d, setD] = useState(null);
  const [edit, setEdit] = useState(null);
  const [q, setQ] = useState('');
  const load = () => get('admin/access').then(setD).catch(e => toast(e.message, 'err'));
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useLive('users', load); useLive('leads', load); useLive('tours', load);
  const all = useMemo(() => d?.users || [], [d]);
  const sorted = useMemo(() => all.filter(u => matchRow({ name: u.name, email: u.email, role: ROLE_LABEL[u.role] || u.role, active: +u.active ? 'active' : 'off inactive' }, q)), [all, q]);
  if (!d) return <Loading />;

  const saveUser = async (u, body, msg) => {
    try { await post(`admin/access/users/${u.id}`, body); toast(msg); load(); } catch (e) { toast(e.message, 'err'); }
  };
  const reset = async u => {
    if (!(await confirmDialog({ title: `Reset ${u.name}'s password?`, message: 'A new temporary password is created and their current password stops working straight away.', confirmLabel: 'Create new password', danger: true }))) return;
    try { const r = await post(`admin/access/users/${u.id}/password`, {}); alertDialog({ title: `New temporary password for ${r.name}`, message: 'Share it privately (in person or by phone) and ask them to change it after logging in. It is not shown again.', copy: r.temp_password, tone: 'ok', icon: 'key', confirmLabel: 'Done' }); }
    catch (e) { toast(e.message, 'err'); }
  };

  return (
    <>
      <div className="note info"><Ic n="shield" /><div>This page and the Developer role are only visible to you. Other staff never see the Developer account in Users & Roles, staff lists or the activity log.</div></div>
      <div className="card panel">
        <div className="panel-head"><div><h2>People</h2><p>{q ? `${sorted.length} of ${all.length}` : all.length} staff accounts · change a role, give personal access, reset a password, or switch an account off</p></div>
          <div className="tools"><TableSearch value={q} onChange={setQ} placeholder="Search staff…" /></div></div>
        {q && !sorted.length && <p className="muted small">Nothing matches “{q}”.</p>}
        <div className="table-wrap">
          <table className="stack">
            <thead><tr><th>Person</th><th>Role</th><th>Access</th><th>Open work</th><th>Active</th><th><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>
              {sorted.map(u => {
                const self = u.id === user.id;
                return (
                  <tr key={u.id}>
                    <td data-label="Person"><div className="t">{u.name}{self && <span className="tag ok" style={{ marginLeft: 6 }}>you</span>}</div><div className="s">{u.email}</div></td>
                    <td data-label="Role">
                      <select className="inline" value={u.role} disabled={self} aria-label={`Role of ${u.name}`} onChange={e => saveUser(u, { role: e.target.value }, `${u.name} is now ${ROLE_LABEL[e.target.value]}`)}>
                        {Object.entries(ROLE_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
                    </td>
                    <td data-label="Access">{['developer', 'super_admin'].includes(u.role) ? <span className="tag ok">everything</span>
                      : Array.isArray(u.sections) ? <span className="tag warn" title={u.sections.map(label).join(', ')}>personal · {u.sections.length} sections</span>
                        : <span className="tag viewing">role · {(d.roles[u.role] || []).length} sections</span>}</td>
                    <td data-label="Open work"><span className="s">{u.open_leads} leads · {u.open_tours} tours</span></td>
                    <td data-label="Active"><Switch checked={+u.active} disabled={self} onChange={v => saveUser(u, { active: v }, v ? `${u.name} can sign in` : `${u.name} is switched off`)} aria-label={`${u.name} active`} /></td>
                    <td className="actions-cell"><div className="actions">
                      <button className="icon-btn" onClick={() => setEdit(u)} aria-label={`Access for ${u.name}`} title="Choose sections"><Ic n="grid" /></button>
                      <button className="icon-btn" onClick={() => reset(u)} aria-label={`Reset password for ${u.name}`} title="Reset password"><Ic n="key" /></button>
                    </div></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="muted small" style={{ marginTop: 10 }}>Add new staff in System › Users & Roles; they appear here straight away.</p>
      </div>
      <Assign d={d} onDone={load} />
      <Matrix d={d} onSaved={load} />
      {edit && <UserAccess u={edit} d={d} onClose={() => setEdit(null)} onSaved={load} />}
    </>
  );
}

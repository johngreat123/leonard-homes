/* Assign property handlers in bulk: who receives each property's enquiries and tours and contacts its owner. */
import { useEffect, useMemo, useState } from 'react';
import { get, post } from '../shared/api';
import { Empty, Modal, confirmDialog, useToast } from '../shared/ui';
import { Ic } from './ui';
import Loading from './Loading';

const TYPE = { sale: 'Sale', rent: 'Rent', airbnb: 'Airbnb', land: 'Land' };

export default function HandlersModal({ onClose, onSaved }) {
  const toast = useToast();
  const [d, setD] = useState(null);
  const [edits, setEdits] = useState({});
  const [show, setShow] = useState('none');
  const [q, setQ] = useState('');
  const [bulk, setBulk] = useState('');
  const [busy, setBusy] = useState(false);
  const load = () => get('admin/properties/handlers').then(r => { setD(r); setEdits({}); }).catch(e => { toast(e.message, 'err'); onClose(); });
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const value = r => (r.id in edits ? edits[r.id] : r.handler_id ?? '');
  const rows = useMemo(() => {
    if (!d) return [];
    const s = q.trim().toLowerCase();
    return d.rows.filter(r => (show === 'all' || !r.handler_id) && (!s || `${r.title} ${r.location} ${r.member_name || ''}`.toLowerCase().includes(s)));
  }, [d, show, q]);
  const changed = d ? d.rows.filter(r => r.id in edits && String(edits[r.id]) !== String(r.handler_id ?? '')) : [];
  const unassigned = d ? d.rows.filter(r => !r.handler_id).length : 0;
  const staffName = id => d?.staff.find(s => +s.id === +id)?.name;

  const save = async () => {
    setBusy(true);
    try {
      const r = await post('admin/properties/handlers', { rows: changed.map(x => ({ id: x.id, handler_id: edits[x.id] })) });
      toast(`${r.updated} propert${r.updated === 1 ? 'y' : 'ies'} updated${r.moved ? ` · ${r.moved} open request${r.moved === 1 ? '' : 's'} passed to the new handlers` : ''}`);
      onSaved?.(); load();
    } catch (e) { toast(e.message, 'err'); }
    setBusy(false);
  };
  const auto = async () => {
    if (!(await confirmDialog({ title: 'Auto-assign handlers?', message: `Each of the ${unassigned} properties without a handler goes to the staff member with the fewest properties. Open requests nobody has picked up move with them.`, confirmLabel: `Assign ${unassigned} properties`, tone: 'info', icon: 'users' }))) return;
    setBusy(true);
    try { const r = await post('admin/properties/handlers', { auto: true }); toast(`${r.updated} propert${r.updated === 1 ? 'y' : 'ies'} assigned automatically`); onSaved?.(); load(); }
    catch (e) { toast(e.message, 'err'); }
    setBusy(false);
  };
  const applyBulk = () => { if (!bulk) return; setEdits(x => ({ ...x, ...Object.fromEntries(rows.filter(r => !r.handler_id).map(r => [r.id, bulk])) })); };

  return (
    <Modal open onClose={onClose} title="Property handlers" size="lg"
      actions={<>
        <span className="muted small" style={{ marginRight: 'auto' }}>{changed.length ? `${changed.length} unsaved change${changed.length === 1 ? '' : 's'}` : ''}</span>
        <button className="btn btn-ghost" onClick={onClose}>Close</button>
        <button className="btn btn-primary" disabled={busy || !changed.length} onClick={save}><Ic n="check" />{busy ? 'Saving…' : 'Save changes'}</button>
      </>}>
      {!d ? <Loading bare rows={6} /> : (
        <>
          <p className="muted small" style={{ marginTop: 0 }}>The handler receives every enquiry and tour request for the property and is the person who contacts the owner. Open requests nobody has picked up move to the new handler.</p>
          <div className="hd-staff">{d.staff.length ? d.staff.map(s => (
            <span key={s.id} className={`hd-person${+s.id === +d.suggested ? ' next' : ''}`} title={+s.id === +d.suggested ? 'Next in line for automatic assignment' : ''}>
              <i>{s.name[0].toUpperCase()}</i>{s.name}<small>{s.role.replace('_', ' ')} · {s.load} propert{s.load === 1 ? 'y' : 'ies'}</small>
            </span>)) : <span className="muted small">No staff yet: add agents in Users &amp; Roles.</span>}</div>

          <div className="filter-row hd-tools">
            <div className="seg" role="group" aria-label="Show">
              <button aria-pressed={show === 'none'} onClick={() => setShow('none')}>No handler ({unassigned})</button>
              <button aria-pressed={show === 'all'} onClick={() => setShow('all')}>All ({d.rows.length})</button>
            </div>
            <label className="search"><Ic n="search" /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Search properties…" aria-label="Search properties" /></label>
            <button className="btn btn-outline btn-sm" disabled={busy || !unassigned || !d.suggested} onClick={auto} title={d.suggested ? '' : 'Add agents or choose a fallback person in Site Settings'}><Ic n="refresh" />Auto-assign all unassigned</button>
          </div>
          {show === 'none' && unassigned > 0 && (
            <div className="hd-bulk">
              <span>Give all {rows.length} shown to</span>
              <select value={bulk} onChange={e => setBulk(e.target.value)} aria-label="Handler for all shown"><option value="">Choose…</option>{d.staff.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
              <button className="btn btn-ghost btn-sm" disabled={!bulk} onClick={applyBulk}>Apply</button>
            </div>
          )}

          {!rows.length ? <Empty icon="check">{show === 'none' ? 'Every property has a handler.' : 'No properties match.'}</Empty> : (
            <div className="table-wrap"><table className="stack hd-table">
              <thead><tr><th>Property</th><th>Listed by</th><th>Open requests</th><th>Handled by</th></tr></thead>
              <tbody>{rows.map(r => {
                const v = value(r), dirty = String(v) !== String(r.handler_id ?? '');
                return (
                  <tr key={r.id} className={dirty ? 'hd-dirty' : ''}>
                    <td data-label="Property"><div className="t">{r.title}</div><div className="s">{TYPE[r.type] || r.type} · {r.location || 'No location'}{r.status !== 'available' ? ` · ${r.status}` : ''}</div></td>
                    <td data-label="Listed by">{r.posted_by === 'member' ? <><span className="tag viewing">owner</span> <span className="s">{r.member_name}</span></> : <span className="tag">staff</span>}</td>
                    <td data-label="Open requests">{r.open_leads ? <span className="tag warn">{r.open_leads} unassigned</span> : <span className="s">—</span>}</td>
                    <td data-label="Handled by">
                      <select className="inline hd-select" value={v} onChange={e => setEdits(x => ({ ...x, [r.id]: e.target.value }))} aria-label={`Handler for ${r.title}`}>
                        <option value="">No handler</option>{d.staff.map(s => <option key={s.id} value={s.id}>{s.name} ({s.load})</option>)}
                      </select>
                      {dirty && <div className="s">was: {r.handler_id ? staffName(r.handler_id) : 'nobody'}</div>}
                    </td>
                  </tr>
                );
              })}</tbody>
            </table></div>
          )}
        </>
      )}
    </Modal>
  );
}

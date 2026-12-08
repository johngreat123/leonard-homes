/* Listings for Review (Phase 3): preview, approve, reject with a reason, request changes. */
import { useEffect, useState } from 'react';
import { ago, get, money, post, TYPE_LABEL } from '../shared/api';
import { Empty, Modal, Switch, useToast } from '../shared/ui';
import Loading from './Loading';
import { Ic } from './ui';
import { PhotoVideo } from './Crud';
import { useLive } from './context';

const TABS = [['pending', 'Waiting'], ['changes_requested', 'Changes requested'], ['rejected', 'Rejected'], ['approved', 'Approved']];

export default function Review() {
  const toast = useToast();
  const [tab, setTab] = useState('pending');
  const [d, setD] = useState(null);
  const [view, setView] = useState(null);
  const [decide, setDecide] = useState(null);   // { p, action }
  const [reason, setReason] = useState('');
  const [featured, setFeatured] = useState(false);
  const [busy, setBusy] = useState(false);
  const load = () => get('admin/review?status=' + tab).then(setD).catch(e => toast(e.message, 'err'));
  useEffect(() => { setD(null); load(); }, [tab]); // eslint-disable-line react-hooks/exhaustive-deps
  useLive('review', () => load(), [tab]);

  const go = async () => {
    setBusy(true);
    try {
      await post(`admin/review/${decide.p.id}`, { action: decide.action, reason, featured });
      toast({ approve: 'Approved: now live on the website', reject: 'Listing rejected', changes: 'Changes requested' }[decide.action]);
      setDecide(null); setView(null); setReason(''); load();
    } catch (e) { toast(e.message, 'err'); }
    setBusy(false);
  };
  const ask = (p, action) => { setDecide({ p, action }); setReason(''); setFeatured(false); };

  return (
    <div className="card panel">
      <div className="tabs" role="tablist">
        {TABS.map(([k, l]) => <button key={k} className="tab" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{l}{d?.counts?.[k] ? <span className="n">{d.counts[k]}</span> : null}</button>)}
      </div>
      {!d ? <Loading bare /> : !d.rows.length ? <Empty icon="shield">{tab === 'pending' ? 'All caught up. New member listings appear here instantly.' : 'Nothing here.'}</Empty> : d.rows.map(p => (
        <div className="listing-card" key={p.id}>
          {p.cover_thumb ? <img src={p.cover_thumb} alt="" /> : <div />}
          <div>
            <h3>{p.title}</h3>
            <div className="muted small">{TYPE_LABEL[p.type]}{p.category ? ` · ${p.category}` : ''} · {p.location} · {money(p.price, p.type)} · {p.images.length} photos · {p.video ? 'video tour' : 'no video'}</div>
            <div className="small" style={{ marginTop: 6 }}><Ic n="users" style={{ width: 14, height: 14, verticalAlign: -2 }} /> {p.member_name} ({p.member_type}) {p.member_verified ? <span className="tag ok">verified</span> : <span className="tag warn">not verified</span>} · submitted {ago(p.submitted_at)}</div>
            {p.review_reason && <p className="small" style={{ color: 'var(--warn)', marginTop: 4 }}>Note sent: {p.review_reason}</p>}
          </div>
          <div className="acts">
            <button className="btn btn-outline btn-sm" onClick={() => setView(p)}><Ic n="eye" />Preview</button>
            {tab !== 'approved' && <button className="btn btn-ok btn-sm" onClick={() => ask(p, 'approve')}><Ic n="check" />Approve</button>}
            <button className="btn btn-warn btn-sm" onClick={() => ask(p, 'changes')}>Request changes</button>
            <button className="btn btn-danger btn-sm" onClick={() => ask(p, 'reject')}>Reject</button>
          </div>
        </div>
      ))}

      <Modal open={!!view} onClose={() => setView(null)} title={view?.title || ''} size="lg" labelledBy="rv-title"
        actions={view && <>
          <button className="btn btn-ghost" onClick={() => setView(null)}>Close</button>
          <button className="btn btn-warn" onClick={() => ask(view, 'changes')}>Request changes</button>
          <button className="btn btn-danger" onClick={() => ask(view, 'reject')}>Reject</button>
          {view.review_status !== 'approved' && <button className="btn btn-primary" onClick={() => ask(view, 'approve')}>Approve</button>}
        </>}>
        {view && (
          <>
            <div className="photos" style={{ marginTop: 0 }}>{view.images.map(i => <a key={i.id} className="photo" href={i.src} target="_blank" rel="noopener"><img src={i.thumb} alt="" /></a>)}</div>
            <div className="review-list" style={{ marginTop: 14 }}>
              {[['Price', money(view.price, view.type)], ['Type', `${TYPE_LABEL[view.type]} ${view.category || ''}`], ['Location', view.location], ['Map', view.map_query || '—'],
                ['Beds / baths', `${view.beds || '–'} / ${view.baths || '–'}`], ['Size', view.size || '–'], ['Furnishing', view.furnishing || '–'],
                ['Member', `${view.member_name} · ${view.member_phone} · ${view.member_email}`]].map(([k, v]) => <div key={k}><small>{k}</small>{v}</div>)}
            </div>
            {view.youtube && <div className="fld" style={{ marginTop: 14 }}><span className="fl">YouTube video from the owner</span><a href={`https://youtu.be/${view.youtube}`} target="_blank" rel="noopener"><img src={`https://i.ytimg.com/vi/${view.youtube}/mqdefault.jpg`} alt="YouTube video" style={{ width: 280, maxWidth: '100%', borderRadius: 10 }} /></a></div>}
            <PhotoVideo id={view.id} video={view.video} photos={view.images.length} onMade={v => setView(x => x && { ...x, video: v })} />
            <p style={{ whiteSpace: 'pre-line', margin: '14px 0' }}>{view.description}</p>
            {view.features?.length > 0 && <p><b>Features:</b> {view.features.join(', ')}</p>}
          </>
        )}
      </Modal>

      <Modal open={!!decide} onClose={() => setDecide(null)} labelledBy="dc-title"
        title={decide ? { approve: `Approve "${decide.p.title}"?`, reject: `Reject "${decide.p.title}"`, changes: `Request changes to "${decide.p.title}"` }[decide.action] : ''}
        actions={<><button className="btn btn-ghost" onClick={() => setDecide(null)}>Cancel</button><button className="btn btn-primary" disabled={busy} onClick={go}>{busy ? 'Saving…' : 'Confirm'}</button></>}>
        {decide?.action === 'approve'
          ? <><p className="muted">The listing goes live on the website straight away and the member is notified.</p><Switch checked={featured} onChange={setFeatured} label="Also feature it on the homepage" /></>
          : <div className="fld"><label><span className="fl">Reason (sent to the member)</span>
              <textarea value={reason} onChange={e => setReason(e.target.value)} rows={4} autoFocus placeholder={decide?.action === 'changes' ? 'e.g. Please add clearer photos of the living room and the exact location.' : 'e.g. We could not verify ownership of this property.'} /></label></div>}
      </Modal>
    </div>
  );
}

/* Skeleton placeholder shown while a section loads (instead of plain "Loading…").
 * <Loading /> = a whole panel; <Loading bare /> = rows only, for use inside an existing panel. */
const Rows = ({ n }) => Array.from({ length: n }, (_, i) => (
  <div key={i} className="skel-row"><i className="skel dot" /><div><i className="skel w60" /><i className="skel w35" /></div><i className="skel w15" /></div>
));

export default function Loading({ rows = 5, kpis = false, bare = false, label = 'Loading…' }) {
  if (bare) return <div className="skel-bare" role="status" aria-busy="true"><span className="sr-only">{label}</span><Rows n={rows} /></div>;
  return (
    <div className="skel-wrap" role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">{label}</span>
      {kpis && <div className="kpis">{[0, 1, 2, 3].map(i => <div key={i} className="card kpi skel-kpi"><i className="skel" /><i className="skel w40" /><i className="skel w70" /></div>)}</div>}
      <div className="card panel">
        <div className="skel-head"><i className="skel w30" /><i className="skel w20 btn" /></div>
        <Rows n={rows} />
      </div>
    </div>
  );
}

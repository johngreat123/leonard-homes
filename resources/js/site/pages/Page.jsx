/* Custom pages (/p/slug) and legal pages (/privacy, /cookies, /terms). Updates live when an admin edits them. */
import { useEffect, useState } from 'react';
import { useLocation, useParams } from 'react-router-dom';
import { fmtDate, get } from '../../shared/api';
import { useReveal } from '../../shared/hooks';
import Blocks from '../Blocks';
import { useSite } from '../SiteContext';
import NotFound from './NotFound';
import { PageHero } from './shared';

export default function Page() {
  const params = useParams();
  const loc = useLocation();
  const slug = params.slug || loc.pathname.replace(/^\//, '');
  const { on } = useSite();
  const [state, setState] = useState({ page: null, error: null, v: 0 });
  useEffect(() => {
    let off = false;
    get(`pages/${slug}`).then(page => !off && setState(s => ({ ...s, page, error: null })))
      .catch(error => !off && setState(s => ({ ...s, page: null, error })));
    return () => { off = true; };
  }, [slug, state.v]);
  useEffect(() => on('page_updated', d => d.slug === slug && setState(s => ({ ...s, v: s.v + 1 }))), [on, slug]);
  useEffect(() => { if (state.page) document.title = `${state.page.title} | Leonards Homes`; }, [state.page]);
  const ref = useReveal([state.page]);

  if (state.error) return <NotFound />;
  const p = state.page;
  if (!p) return <div className="container" style={{ padding: '80px 0' }}><div className="skeleton" style={{ minHeight: 300 }} /></div>;

  if (p.type === 'legal') {
    return (
      <div ref={ref}>
        <PageHero title={p.title} crumb={p.title} />
        <section className="section" style={{ paddingTop: 50 }}>
          <div className="container legal-wrap">
            <span className="updated">Last updated: {fmtDate(p.updated_at)}</span>
            <article className="prose" dangerouslySetInnerHTML={{ __html: p.body }} />
          </div>
        </section>
      </div>
    );
  }
  const first = p.sections[0];
  return (
    <div ref={ref}>
      {first?.type !== 'hero' && <PageHero title={p.title} crumb={p.title} />}
      <Blocks sections={p.sections} />
    </div>
  );
}

import { Link } from 'react-router-dom';
import { asset } from '../../shared/api';
import { Icon } from '../../shared/icons';
import Carousel, { useIsMobile } from '../../shared/Carousel';
import { useSite } from '../SiteContext';

export const ServiceCard = ({ s }) => (
  <div className="service" data-reveal="">
    <div className="ico"><Icon name={s.icon} strokeWidth={1.8} /></div>
    <h3>{s.title}</h3><p>{s.description}</p>
  </div>
);

function Member({ m }) {
  const ini = (m.name || '').split(/\s+/).map(w => w[0]).slice(0, 2).join('');
  return (
    <div className="member" data-reveal="">
      <div className="ph">
        <div className="initials" aria-hidden="true">{ini}</div>
        {m.src && <img loading="lazy" src={asset(m.src)} alt={`${m.name}, ${m.role || ''}`} onError={e => e.currentTarget.remove()} />}
      </div>
      <div className="meta"><h3>{m.name}</h3><span className="role">{m.role}</span>{m.bio && <p>{m.bio}</p>}</div>
    </div>
  );
}

/** Team: grid on larger screens, carousel on phones (Phase 1). */
export function TeamGrid({ team }) {
  const mobile = useIsMobile();
  if (!team.length) return null;
  if (mobile && team.length > 1) return <Carousel className="card-carousel" label="Our team" items={team} arrows={false} autoplay={5000} renderItem={m => <Member m={m} />} />;
  return <div className="team">{team.map(m => <Member key={m.id} m={m} />)}</div>;
}

function Dev({ d }) {
  const { openLightbox } = useSite();
  return (
    <div className="dev-card" data-reveal="zoom">
      <img loading="lazy" src={asset(d.src)} alt={d.name} className="zoomable" onClick={() => openLightbox([{ src: d.src, alt: d.name }])} />
      <div className="cap glass"><span>{d.category}</span><h3>{d.name}</h3></div>
    </div>
  );
}

/** Developments: grid, or carousel on phones (Phase 1). */
export function DevGrid({ items }) {
  const mobile = useIsMobile();
  if (!items?.length) return null;
  if (mobile && items.length > 1) return <Carousel className="card-carousel" label="Our developments" items={items} arrows={false} autoplay={5000} renderItem={d => <Dev d={d} />} />;
  return <div className="grid-3">{items.map(d => <Dev key={d.id} d={d} />)}</div>;
}

export function PageHero({ title, text, image, crumb }) {
  return (
    <section className="page-hero">
      {image && <img className="bg" src={asset(image)} alt="" fetchpriority="high" />}
      <span className="blob b1" aria-hidden="true" />
      <div className="container">
        <nav className="crumbs glass" aria-label="Breadcrumb"><Link to="/">Home</Link><span aria-hidden="true">/</span><span aria-current="page">{crumb || title}</span></nav>
        <h1><span className="grad-text">{title}</span></h1>
        {text && <p>{text}</p>}
      </div>
    </section>
  );
}

export function useTitle(t) {
  if (typeof document !== 'undefined' && t) document.title = t;
}

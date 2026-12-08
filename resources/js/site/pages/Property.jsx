/* Property detail page (Phase 1): gallery carousel, specs, map, Book a Tour, Enquire, share, similar. */
import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { asset, money, STATUS_LABEL, TYPE_LABEL } from '../../shared/api';
import { Icon, WaIcon } from '../../shared/icons';
import Carousel, { track } from '../../shared/Carousel';
import { useReveal } from '../../shared/hooks';
import { CompanyContact, MapEmbed, PropertyGrid, SafetyNotice } from '../components';
import { useApi, useSite } from '../SiteContext';
import NotFound from './NotFound';

/** YouTube video that only loads YouTube when the visitor presses play (privacy + speed). */
function YouTube({ id, title }) {
  const [play, setPlay] = useState(false);
  return (
    <div className="video-frame">
      {play
        ? <iframe src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`} title={title} allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen />
        : <button type="button" className="video-ph" style={{ backgroundImage: `url(https://i.ytimg.com/vi/${id}/hqdefault.jpg)` }} onClick={() => { setPlay(true); track('video_play', { src: 'youtube' }); }} aria-label={`Play ${title}`}><span><Icon name="play" /></span></button>}
    </div>
  );
}

export default function Property() {
  const { id } = useParams();
  const { data, error, loading } = useApi(`properties/${id}`);
  const { on, openTour, openEnquiry, openLightbox, flash, settings } = useSite();
  const [p, setP] = useState(null);
  const [slide, setSlide] = useState(0);
  const [copied, setCopied] = useState(false);
  const car = useRef(null);
  const ref = useReveal([p?.id]);

  useEffect(() => { if (data) setP(data); }, [data]);
  useEffect(() => {
    if (p) document.title = `${p.title} ${p.location ? 'in ' + p.location : ''} | Leonards Homes`;
  }, [p]);
  useEffect(() => on('property_status', d => {
    if (String(d.id) !== String(id)) return;
    setP(x => x && ({ ...x, status: d.status }));
    if (['sold', 'rented', 'reserved'].includes(d.status)) flash(`This property was just marked ${STATUS_LABEL[d.status].toLowerCase()}.`);
  }), [on, id, flash]);

  if (error?.status === 404) return <NotFound text="This property is no longer available. It may have been sold or removed." />;
  if (loading || !p) return <div className="container pd-top"><div className="skeleton" style={{ minHeight: 420 }} /></div>;

  const images = p.images?.length ? p.images : [];
  const closed = ['sold', 'rented'].includes(p.status);
  const pageUrl = location.href.split('#')[0];
  const share = `https://wa.me/?text=${encodeURIComponent(`${p.title} (${money(p.price, p.type)}) on Leonards Homes: ${pageUrl}`)}`;
  const copy = async () => {
    try { await navigator.clipboard.writeText(pageUrl); } catch (e) {
      const t = document.createElement('textarea'); t.value = pageUrl; document.body.append(t); t.select(); document.execCommand('copy'); t.remove();
    }
    setCopied(true); track('click_copy_link', {}, { pid: p.id }); setTimeout(() => setCopied(false), 2000);
  };
  const specs = [['Price', money(p.price, p.type)], ['Bedrooms', p.beds], ['Bathrooms', p.baths], ['Size', p.size], ['Furnishing', p.furnishing], ['Type', p.category || TYPE_LABEL[p.type]], ['Status', STATUS_LABEL[p.status]]].filter(x => x[1]);

  return (
    <div ref={ref} data-pid={p.id}>
      <section className="container pd-top">
        <nav className="crumbs" aria-label="Breadcrumb" style={{ padding: 0 }}>
          <Link to="/">Home</Link><span aria-hidden="true">/</span><Link to={`/properties?type=${p.type}`}>{TYPE_LABEL[p.type]}</Link><span aria-hidden="true">/</span><span aria-current="page">{p.title}</span>
        </nav>
        <div className="pd-head">
          <div>
            <span className="eyebrow">{TYPE_LABEL[p.type]}{p.category ? ` • ${p.category}` : ''}</span>
            <h1>{p.title}</h1>
            {p.location && <div className="loc" style={{ marginTop: 6 }}><Icon name="pin" />{p.location}</div>}
          </div>
          <div className="pd-price">{money(p.price, p.type)}</div>
        </div>

        <div className="pd-grid">
          <div>
            {closed && <div className="closed-banner" role="status">This property has been {p.status}. See similar properties below.</div>}
            {images.length > 0 && (
              <>
                <Carousel ref={car} className="gallery" label={`Photos of ${p.title}`} items={images} counter autoplay={5000} onChange={setSlide}
                  renderItem={(im, i, { near }) => near ? (
                    <img src={asset(im.src)} srcSet={im.thumb && im.thumb !== im.src ? `${asset(im.thumb)} 400w, ${asset(im.src)} 1600w` : undefined}
                      sizes="(max-width:1080px) 100vw, 760px" alt={im.alt || `${p.title}, photo ${i + 1}`}
                      loading={i === 0 ? 'eager' : 'lazy'} fetchpriority={i === 0 ? 'high' : 'auto'} width={im.width || 1600} height={im.height || 1000}
                      onClick={() => openLightbox(images, i)} />
                  ) : null} />
                {images.length > 1 && (
                  <div className="thumbs" role="group" aria-label="Choose a photo">
                    {images.map((im, i) => (
                      <button type="button" key={im.id || i} aria-label={`Photo ${i + 1}`} aria-current={i === slide ? 'true' : 'false'} onClick={() => car.current?.go(i)}>
                        <img src={asset(im.thumb || im.src)} alt="" loading="lazy" />
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}

            <div className="specs">{specs.map(([k, v]) => <div className="spec" key={k}><small>{k}</small><b>{v}</b></div>)}</div>

            {p.description && <div className="pd-section" data-reveal=""><h2>About this property</h2><p className="pd-desc">{p.description}</p></div>}
            {p.features?.length > 0 && <div className="pd-section" data-reveal=""><h2>Features</h2><ul className="feature-list">{p.features.map(f => <li key={f}>{f}</li>)}</ul></div>}
            {p.youtube && <div className="pd-section" data-reveal=""><h2>Video tour</h2><YouTube id={p.youtube} title={`Video tour of ${p.title}`} /></div>}
            {p.video && <div className="pd-section" data-reveal=""><h2>{p.youtube ? 'Photo video' : 'Video tour'}</h2>
              <div className="pd-video"><video controls preload="none" playsInline muted poster={p.video_poster ? asset(p.video_poster) : undefined} src={asset(p.video)} /></div></div>}
            {p.map_query && <div className="pd-section" data-reveal=""><h2>Location</h2><MapEmbed query={p.map_query} title={`Map of ${p.location || p.title}`} /></div>}
          </div>

          <aside className="pd-side">
            <div className="pd-card glass">
              <h3>Interested?</h3>
              <p className="muted">Visit in person or join a video call tour.</p>
              {!closed && <button type="button" className="btn btn-primary" data-track="click_book_tour" onClick={() => openTour(p)}><Icon name="calendar" />Book a Tour</button>}
              <button type="button" className="btn btn-outline" data-track="click_enquire" onClick={() => openEnquiry(p)}><Icon name="mail" />Enquire</button>
              {settings.whatsapp && <a className="btn btn-wa" href={`https://wa.me/${settings.whatsapp}?text=${encodeURIComponent(`Hello Leonards Homes, I'm interested in "${p.title}" (${pageUrl}).`)}`} target="_blank" rel="noopener noreferrer"><WaIcon />WhatsApp us</a>}
              {settings.phone1 && <a className="btn btn-glass" href={'tel:' + settings.phone1.replace(/\s/g, '')}><Icon name="phone" />Call {settings.phone1}</a>}
            </div>
            <div className="pd-card glass">
              <h3>Share</h3>
              <div className="share-row">
                <a className="btn btn-outline btn-sm" href={share} target="_blank" rel="noopener noreferrer" data-track="click_share"><WaIcon />WhatsApp</a>
                <button type="button" className="btn btn-outline btn-sm" onClick={copy} aria-live="polite"><Icon name="link" />{copied ? 'Copied!' : 'Copy link'}</button>
              </div>
              <p className="posted" style={{ marginTop: 14 }}><Icon name="shield" size={18} />Marketed by Leonards Homes: our sales team handles viewings and negotiation {p.verified && <span className="verified"><Icon name="check" size={12} />Verified</span>}</p>
            </div>
            <SafetyNotice />
          </aside>
        </div>
      </section>

      <section className="section" id="enquire" style={{ paddingTop: 40 }}>
        <div className="container">
          <div className="enq-band" data-reveal="">
            <div className="enq-band-text">
              <span className="eyebrow">Questions about this property?</span>
              <h2>Talk to the Leonards Homes sales team</h2>
              <p>Ask about the price, documents, viewing times or anything else. Our team handles every enquiry, viewing and offer.</p>
              <div className="enq-band-acts">
                <button type="button" className="btn btn-primary" data-track="click_enquire" onClick={() => openEnquiry(p)}><Icon name="mail" />Make an enquiry</button>
                {!closed && <button type="button" className="btn btn-outline" data-track="click_book_tour" onClick={() => openTour(p)}><Icon name="calendar" />Book a Tour</button>}
              </div>
            </div>
            <CompanyContact property={p} />
          </div>
        </div>
      </section>

      {/* Phones: the main actions stay at the bottom of the screen */}
      <div className="pd-mobilebar" role="group" aria-label="Contact Leonards Homes about this property">
        <button type="button" className="btn btn-outline" data-track="click_enquire" onClick={() => openEnquiry(p)}><Icon name="mail" />Enquire</button>
        {!closed && <button type="button" className="btn btn-primary" data-track="click_book_tour" onClick={() => openTour(p)}><Icon name="calendar" />Book a Tour</button>}
        {settings.whatsapp && <a className="btn btn-wa pd-mb-wa" href={`https://wa.me/${settings.whatsapp}?text=${encodeURIComponent(`Hello Leonards Homes, I'm interested in "${p.title}" (${pageUrl}).`)}`} target="_blank" rel="noopener noreferrer" aria-label="WhatsApp Leonards Homes" data-track="click_whatsapp"><WaIcon /></a>}
      </div>

      {p.similar?.length > 0 && (
        <section className="section tint" style={{ paddingTop: 60 }}>
          <div className="container">
            <div className="section-head"><span className="eyebrow">You may also like</span><h2>Similar <span className="grad-text">properties</span></h2></div>
            <PropertyGrid items={p.similar} label="Similar properties" />
          </div>
        </section>
      )}
    </div>
  );
}

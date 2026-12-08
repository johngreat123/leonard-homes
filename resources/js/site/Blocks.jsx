/* Renders page-builder sections (Admin > Pages). Rich text arrives already sanitised by the server. */
import { useEffect, useState } from 'react';
import { asset, get } from '../shared/api';
import { Icon, WaIcon } from '../shared/icons';
import Carousel from '../shared/Carousel';
import { CountUp, useReveal } from '../shared/hooks';
import { sanitize } from '../shared/sanitize';
import { EnquiryForm, MapEmbed, OwnerForm, PropertyGrid, TourForm } from './components';
import { SmartLink } from './Menu';
import { useSite } from './SiteContext';
import { ServiceCard, TeamGrid } from './pages/shared';

const Head = ({ d }) => (d.heading || d.subtitle) ? (
  <div className="blk-head">{d.heading && <h2>{d.heading}</h2>}{d.subtitle && <p className="muted">{d.subtitle}</p>}</div>
) : null;

function Hero({ d }) {
  const imgs = d.images?.length ? d.images : d.image ? [{ src: d.image, alt: '' }] : [];
  const copy = (
    <div className="container"><div className="hero-copy">
      <nav className="crumbs" aria-label="Breadcrumb"><SmartLink href="/">Home</SmartLink><span aria-hidden="true">/</span><span aria-current="page">{d.title}</span></nav>
      {d.title && <h1>{d.title}</h1>}
      {d.subtitle && <p className="lead">{d.subtitle}</p>}
      {d.button_label && d.button_url && <div className="actions"><SmartLink href={d.button_url} className="btn btn-primary">{d.button_label}<Icon name="arrow" /></SmartLink></div>}
    </div></div>
  );
  if (imgs.length > 1) {
    return <Carousel label={d.title || 'Slideshow'} items={imgs} autoplay={6000} renderItem={(im, i, { near }) => (
      <div className="hero-slide">{near && <img className="bg" src={asset(im.src)} alt={im.alt || ''} loading={i ? 'lazy' : 'eager'} />}{copy}</div>
    )} />;
  }
  return <div className="hero-slide">{imgs[0] && <img className="bg" src={asset(imgs[0].src)} alt="" fetchpriority="high" />}{copy}</div>;
}

function Video({ d }) {
  const [play, setPlay] = useState(false);
  if (d.file) {
    return <div className="video-frame"><video controls preload="none" playsInline poster={d.poster ? asset(d.poster) : undefined} src={asset(d.file)} /></div>;
  }
  if (!d.youtube) return null;
  return (
    <div className="video-frame">
      {play
        ? <iframe src={`https://www.youtube-nocookie.com/embed/${d.youtube}?autoplay=1&rel=0`} title={d.heading || 'Video'} allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen />
        : <button type="button" className="video-ph" style={{ backgroundImage: `url(https://i.ytimg.com/vi/${d.youtube}/hqdefault.jpg)` }} onClick={() => setPlay(true)} aria-label={`Play video${d.heading ? ': ' + d.heading : ''}`}><span><Icon name="play" /></span></button>}
    </div>
  );
}

function Remote({ query, children }) {
  const [data, setData] = useState(null);
  const { contentVersion } = useSite();
  useEffect(() => { get('blocks?' + query).then(setData).catch(() => setData({})); }, [query, contentVersion]);
  return children(data);
}

function Block({ b, preview }) {
  const { openLightbox, settings = {} } = useSite();
  const d = b.data || {}, s = b.style || {};
  const html = h => ({ __html: preview ? sanitize(h) : h });
  let inner;
  switch (b.type) {
    case 'hero': return <Hero d={d} />;
    case 'richtext':
      inner = <div className="rt-wrap"><Head d={d} /><div className="prose" dangerouslySetInnerHTML={html(d.html)} /></div>; break;
    case 'image_text':
      inner = (
        <div className={`it-grid ${d.image_side === 'right' ? 'right' : ''}`}>
          <div className="it-img">{d.image && <img src={asset(d.image)} alt="" loading="lazy" />}</div>
          <div><Head d={d} /><div className="prose" dangerouslySetInnerHTML={html(d.html)} />
            {d.button_label && d.button_url && <p style={{ marginTop: 20 }}><SmartLink href={d.button_url} className="btn btn-primary">{d.button_label}</SmartLink></p>}</div>
        </div>); break;
    case 'gallery':
      inner = <><Head d={d} />{d.images?.length > 0 && <Carousel className="gal" label={d.heading || 'Gallery'} items={d.images} counter autoplay={5000}
        renderItem={(im, i, { near }) => near ? <img src={asset(im.src)} alt={im.alt || ''} loading="lazy" onClick={() => openLightbox(d.images, i)} /> : null} />}</>; break;
    case 'property_grid':
      inner = <><Head d={d} /><Remote query={`grid=1&type=${d.type || ''}&location=${encodeURIComponent(d.location || '')}&limit=${d.limit || 6}`}>
        {r => <PropertyGrid items={r?.properties} loading={!r} />}</Remote></>; break;
    case 'services':
      inner = <><Head d={d} /><Remote query="services=1">{r => <div className="grid-3">{(r?.services || []).map(x => <ServiceCard key={x.id} s={x} />)}</div>}</Remote></>; break;
    case 'team':
      inner = <><Head d={d} /><Remote query="team=1">{r => <TeamGrid team={r?.team || []} />}</Remote></>; break;
    case 'stats':
      inner = <><Head d={d} /><div className="stat-row">{(d.items || []).map((x, i) => <div className="stat" key={i}><b><CountUp value={x.value} suffix={x.suffix} /></b><span>{x.label}</span></div>)}</div></>; break;
    case 'faq':
      inner = <><Head d={d} /><div className="faq">{(d.items || []).map((x, i) => <details key={i}><summary>{x.q}</summary><div className="prose" dangerouslySetInnerHTML={html(x.a)} /></details>)}</div></>; break;
    case 'cta':
      inner = (
        <div className="cta-box">
          <h2>{d.title}</h2>{d.text && <p>{d.text}</p>}
          <div className="cta-actions">
            {d.button_label && <SmartLink href={d.button_url || '#'} className="btn btn-ink">{d.button_label}<Icon name="arrow" /></SmartLink>}
            {settings.phone1 && <a className="btn btn-ghost-light" href={`tel:${settings.phone1.replace(/\s/g, '')}`} data-track="click_call"><Icon name="phone" />Call us</a>}
            {settings.whatsapp && <a className="btn btn-ghost-light" href={`https://wa.me/${settings.whatsapp}`} target="_blank" rel="noopener noreferrer" data-track="click_whatsapp"><WaIcon />WhatsApp</a>}
          </div>
        </div>); break;
    case 'contact':
      inner = (
        <div className="contact-grid">
          <aside className="contact-card">
            <span className="eyebrow">Contact us</span>
            <h2>{d.side_title || 'Talk to our team'}</h2>
            <p>{d.side_text || 'Send us a message and an agent will get back to you quickly. Prefer to talk? Call or WhatsApp us.'}</p>
            <ul>
              {settings.phone1 && <li><a href={`tel:${settings.phone1.replace(/\s/g, '')}`}><span className="ci"><Icon name="phone" /></span><span><small>Call</small>{settings.phone1}{settings.phone2 ? ` · ${settings.phone2}` : ''}</span></a></li>}
              {settings.whatsapp && <li><a href={`https://wa.me/${settings.whatsapp}`} target="_blank" rel="noopener noreferrer" data-track="click_whatsapp"><span className="ci"><WaIcon /></span><span><small>WhatsApp</small>Chat with us</span></a></li>}
              {settings.email && <li><a href={`mailto:${settings.email}`}><span className="ci"><Icon name="mail" /></span><span><small>Email</small>{settings.email}</span></a></li>}
              {settings.address && <li><div><span className="ci"><Icon name="pin" /></span><span><small>Office</small>{settings.address}</span></div></li>}
            </ul>
          </aside>
          <EnquiryForm heading={d.heading || 'Send an enquiry'} interest={d.interest} id={`form-${b.id}`} />
        </div>); break;
    case 'owner_form':
      inner = (
        <div className="contact-grid">
          <aside className="contact-card owner-card">
            <span className="eyebrow">{d.eyebrow || 'For property owners'}</span>
            <h2>{d.side_title || 'Let us sell, rent or manage it for you'}</h2>
            <p>{d.side_text || 'Tell us about your property and our team will call you with a free valuation and a plan.'}</p>
            <ul className="owner-points">
              {(d.points?.length ? d.points : ['Free valuation and advice', 'Professional photos, video and listing', 'Verified buyers and tenants only', 'We negotiate and handle the paperwork']).map((p, i) =>
                <li key={i}><span className="ci"><Icon name="check" /></span><span>{p}</span></li>)}
            </ul>
            {settings.whatsapp && <a className="btn btn-ghost-light" href={`https://wa.me/${settings.whatsapp}?text=${encodeURIComponent('Hello Leonards Homes, I would like you to sell / rent / manage my property.')}`} target="_blank" rel="noopener noreferrer" data-track="click_whatsapp"><WaIcon />Or WhatsApp us</a>}
          </aside>
          <OwnerForm heading={d.heading || 'Tell us about your property'} service={d.service} id={`form-${b.id}`} />
        </div>); break;
    case 'tour':
      inner = <div style={{ maxWidth: 680, margin: s.align === 'center' ? '0 auto' : undefined, textAlign: 'left' }}>{(d.heading || d.text) && <div className="blk-head">{d.heading && <h2>{d.heading}</h2>}{d.text && <p className="muted">{d.text}</p>}</div>}<TourForm inline /></div>; break;
    case 'video':
      inner = <><Head d={d} /><Video d={d} /></>; break;
    case 'map':
      inner = <><Head d={d} />{d.query && <MapEmbed query={d.query} title={d.heading || 'Map'} />}</>; break;
    case 'spacer':
      return <div className={`spacer-${d.size || 'medium'}${s.mobile === false ? ' hide-mobile' : ''}${s.desktop === false ? ' hide-desktop' : ''}`} aria-hidden="true">{d.divider && <div className="divider" />}</div>;
    default: return null;
  }
  return <div className="container">{inner}</div>;
}

export default function Blocks({ sections = [], preview = false }) {
  const ref = useReveal([sections]);
  return (
    <div ref={ref}>
      {sections.map(b => {
        const s = b.style || {};
        if (b.type === 'spacer') return <Block key={b.id} b={b} preview={preview} />;
        const cls = ['blk', `blk-${b.type}`, `bg-${s.background || 'white'}`, `sp-${s.spacing || 'medium'}`, `al-${s.align || 'left'}`,
          s.mobile === false && 'hide-mobile', s.desktop === false && 'hide-desktop', b.type === 'hero' && 'hero'].filter(Boolean).join(' ');
        const style = s.background === 'image' && s.bg_image ? { backgroundImage: `url("${asset(s.bg_image)}")` } : undefined;
        return (
          <section key={b.id} id={s.anchor || undefined} className={cls} style={style} data-reveal={b.type === 'hero' ? undefined : (s.animation === 'none' ? 'none' : s.animation === 'slide' ? 'slide' : s.animation === 'zoom' ? 'zoom' : '')}>
            <Block b={b} preview={preview} />
          </section>
        );
      })}
    </div>
  );
}

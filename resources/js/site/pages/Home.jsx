import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { asset } from '../../shared/api';
import { Icon } from '../../shared/icons';
import Carousel, { track } from '../../shared/Carousel';
import { CountUp, useReveal } from '../../shared/hooks';
import { EnquiryForm, MapEmbed, PropertyGrid, SectionHead } from '../components';
import { SmartLink } from '../Menu';
import { useApi, useSite } from '../SiteContext';
import { DevGrid, ServiceCard, useTitle } from './shared';

const tel = v => 'tel:' + String(v || '').replace(/\s/g, '');

function HeroSlider({ slides }) {
  const { openTour } = useSite();
  if (!slides.length) return <section className="hero"><div className="skeleton" style={{ position: 'absolute', inset: 0, borderRadius: 0 }} /></section>;
  return (
    <section className="hero" aria-label="Highlights">
      <span className="blob b1" aria-hidden="true" />
      <Carousel label="Highlights" items={slides} autoplay={6500} renderItem={(s, i, { near }) => (
        <div className="hero-slide">
          {near && <img className="bg kenburns" src={asset(s.src)} alt="" loading={i === 0 ? 'eager' : 'lazy'} fetchpriority={i === 0 ? 'high' : 'auto'} decoding="async" />}
          <div className="container">
            <div className="hero-copy">
              <span className="eyebrow">Real Estate • Construction • Property Management</span>
              {i === 0 ? <h1><span className="grad-text">{s.title}</span></h1> : <h2><span className="grad-text">{s.title}</span></h2>}
              {s.subtitle && <p className="lead">{s.subtitle}</p>}
              <div className="actions">
                {s.button_label && s.button_url && <SmartLink href={s.button_url} className="btn btn-primary">{s.button_label}<Icon name="arrow" /></SmartLink>}
                <button type="button" className="btn btn-glass" data-track="click_book_tour" onClick={() => openTour(null)}><Icon name="calendar" />Book a Tour</button>
              </div>
            </div>
          </div>
        </div>
      )} />
    </section>
  );
}

function SearchBox({ locations }) {
  const nav = useNavigate();
  const [mode, setMode] = useState('sale');
  const submit = e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget));
    const q = new URLSearchParams({ type: mode });
    Object.entries(f).forEach(([k, v]) => v && q.set(k, v));
    track('search', Object.fromEntries(q));
    nav('/properties?' + q.toString());
  };
  return (
    <div className="search glass" data-reveal="">
      <div className="tabs" role="tablist" aria-label="What are you looking for?">
        {[['sale', 'Buy'], ['rent', 'Rent'], ['airbnb', 'Airbnb'], ['land', 'Land']].map(([k, l]) => (
          <button key={k} type="button" role="tab" className="tab" aria-selected={mode === k} onClick={() => setMode(k)}>{l}</button>
        ))}
      </div>
      <form onSubmit={submit}>
        <label className="field"><span>Location</span>
          <select name="location"><option value="">Any location</option>{locations.map(l => <option key={l}>{l}</option>)}</select></label>
        <label className="field"><span>Property type</span>
          <select name="category"><option value="">Any type</option>{['House', 'Townhouse', 'Apartment', 'Studio', 'Land', 'Commercial', 'Hostel'].map(c => <option key={c}>{c}</option>)}</select></label>
        <label className="field"><span>Bedrooms</span>
          <select name="beds"><option value="">Any</option>{[1, 2, 3, 4, 5].map(b => <option key={b} value={b}>{b}+</option>)}</select></label>
        <label className="field"><span>Budget</span>
          <select name="max"><option value="">No limit</option><option value="500000">Under GHS 500k</option><option value="1000000">Under GHS 1M</option><option value="3000000">Under GHS 3M</option><option value="10000000">Under GHS 10M</option></select></label>
        <button className="btn btn-primary" type="submit"><Icon name="search" />Search</button>
      </form>
    </div>
  );
}

export default function Home() {
  useTitle('Leonards Homes | Real Estate, Construction & Property Management in Accra');
  const { settings: s, on, openTour } = useSite();
  const { data, loading } = useApi('home');
  const [filter, setFilter] = useState('all');
  const [props, setProps] = useState([]);
  const [locations, setLocations] = useState([]);
  useEffect(() => { if (data) setProps(data.properties); }, [data]);
  // A property marked sold/rented updates here without a refresh
  useEffect(() => on('property_status', d => setProps(ps => ps.map(p => p.id === d.id ? { ...p, status: d.status } : p).filter(p => p.status !== 'hidden'))), [on]);
  useEffect(() => { setLocations([...new Set((data?.properties || []).map(p => p.location).filter(Boolean))].slice(0, 20)); }, [data]);
  const list = useMemo(() => filter === 'all' ? props : props.filter(p => p.type === filter), [props, filter]);
  const ref = useReveal([data]);

  return (
    <div ref={ref}>
      <HeroSlider slides={data?.slides || []} />

      <section className="search-wrap">
        <div className="container">
          <SearchBox locations={locations} />
          <div className="stats">
            <div className="stat" data-reveal=""><b><CountUp value={data?.counts?.listings || 0} /></b><span>Properties available</span></div>
            <div className="stat" data-reveal=""><b><CountUp value={data?.developments?.length || 0} /></b><span>Completed developments</span></div>
            <div className="stat" data-reveal=""><b><CountUp value={data?.services?.length || 0} /></b><span>Real estate services</span></div>
            <div className="stat" data-reveal=""><b>24/7</b><span>WhatsApp enquiries</span></div>
          </div>
        </div>
      </section>

      <section className="section" id="properties">
        <div className="container">
          <SectionHead eyebrow="Featured Properties" title="Homes" accent="ready for you" text="Handpicked homes for sale, rent and short stays, verified by our team." />
          <div className="filters" role="tablist" aria-label="Filter properties">
            {[['all', 'All'], ['sale', 'For Sale'], ['rent', 'For Rent'], ['airbnb', 'Airbnb']].map(([k, l]) => (
              <button key={k} type="button" role="tab" className="tab" aria-selected={filter === k} onClick={() => { setFilter(k); track('search', { quick_filter: k }); }}>{l}</button>
            ))}
          </div>
          <PropertyGrid items={list} loading={loading} label="Featured properties" />
          <p style={{ textAlign: 'center', marginTop: 34 }}><Link to={filter === 'all' ? '/properties' : `/properties?type=${filter}`} className="btn btn-outline">See all properties<Icon name="arrow" /></Link></p>
        </div>
      </section>

      <section className="section tint" id="services">
        <div className="container">
          <SectionHead eyebrow="What We Do" title="Everything property," accent="under one roof" text="Whether you want to invest, buy, rent, build or manage, our team handles every step." />
          <div className="grid-3">{(data?.services || []).map(x => <ServiceCard key={x.id} s={x} />)}</div>
        </div>
      </section>

      <section className="section" id="airbnb">
        <div className="container split">
          <div className="media-stack" data-reveal="left">
            <img className="main" loading="lazy" src={asset(data?.slides?.[1]?.src || s.about_image1)} alt="Furnished short-stay apartment managed by Leonards Homes" />
            <img className="float" loading="lazy" src={asset(data?.properties?.find(p => p.type === 'airbnb')?.cover_thumb || s.about_image2)} alt="" />
            <div className="chip glass"><i><Icon name="key" /></i><div><b>Fully</b><small>managed stays</small></div></div>
          </div>
          <div data-reveal="right">
            <span className="eyebrow">Airbnb &amp; Hostels</span>
            <h2>Short stays and hostels, <span className="grad-text">fully managed</span></h2>
            <p>Stay in comfort, or let us turn your property into a steady income. We handle listings, guests, cleaning and maintenance.</p>
            <ul className="ticks">
              <li>Furnished, serviced units in prime Accra locations</li>
              <li>Executive hostel accommodation for students and professionals</li>
              <li>Owner reports on bookings and earnings</li>
              <li>Professional cleaning and fumigation between stays</li>
            </ul>
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
              <Link to="/properties?type=airbnb" className="btn btn-primary">See Airbnb Properties</Link>
              <Link to="/p/airbnb-letting" className="btn btn-outline">List your unit</Link>
            </div>
          </div>
        </div>
      </section>

      <section className="section tint-strong" id="developments">
        <span className="blob b2" aria-hidden="true" />
        <div className="container" style={{ position: 'relative' }}>
          <SectionHead eyebrow="Our Developments" title="Completed" accent="projects" text="Proven delivery across public, private and hospitality projects." />
          <DevGrid items={data?.developments} />
        </div>
      </section>

      {s.owner_cta_enabled !== '0' && (
        <section className="section owner-band" id="sell-with-us" aria-labelledby="owner-band-title">
          <div className="container">
            <div className="owner-band-box" data-reveal="zoom">
              <div className="ob-text">
                <span className="eyebrow">For property owners</span>
                <h2 id="owner-band-title">{s.owner_cta_title || 'Own a property in Accra? Let us sell, rent or manage it.'}</h2>
                <p>{s.owner_cta_text || 'Free valuation, professional photos and video, verified buyers and tenants. Our team negotiates and handles the paperwork, so you never deal with strangers.'}</p>
                <Link to="/p/list-your-property#owner-form" className="btn btn-ink" data-track="click_owner_cta">Get a free valuation<Icon name="arrow" /></Link>
              </div>
              <div className="ob-cards">
                {[['Sell my property', 'Sell', 'home', 'Market value, serious buyers, safe paperwork'], ['Rent out my property', 'Rent out', 'key', 'Vetted tenants, rent collection, inspections'],
                  ['Property management', 'Manage', 'tool', 'Maintenance, cleaning, owner reports'], ['Airbnb / short-let management', 'Airbnb', 'city', 'Listings, guests, cleaning, earnings']].map(([svc, t, ic, d]) => (
                  <Link key={svc} className="ob-card" to={`/p/list-your-property?service=${encodeURIComponent(svc)}#owner-form`}>
                    <i><Icon name={ic} /></i><b>{t}</b><small>{d}</small>
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}

      <section className="section">
        <div className="container">
          <SectionHead eyebrow="How It Works" title="From first consultation" accent="to your keys" />
          <div className="steps">
            {[['Consultation', 'Tell us what you want to buy, rent, build or manage.'], ['Plan & Design', 'Our architects and designers shape the right plan and budget.'],
              ['Build or Source', 'We build with quality materials or find the right property.'], ['Handover', 'We hand you the keys, and can keep managing it for you.']]
              .map(([t, p], i) => <div className="step" data-reveal="" key={t}><div className="num">{i + 1}</div><h3>{t}</h3><p>{p}</p></div>)}
          </div>
        </div>
      </section>

      <section className="cta">
        <div className="container">
          <div className="cta-box" data-reveal="zoom">
            <h2>Own property? Advertise it for free.</h2>
            <p>List your home, land or Airbnb with Leonards Homes and reach serious buyers and tenants.</p>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap', position: 'relative' }}>
              <Link to="/account/post" className="btn btn-ink" data-track="click_advertise">List Your Property</Link>
              <button type="button" className="btn btn-glass" data-track="click_book_tour" onClick={() => openTour(null)}>Book a Tour</button>
            </div>
          </div>
        </div>
      </section>

      <section className="section tint" id="contact">
        <div className="container contact-grid">
          <div data-reveal="left">
            <span className="eyebrow">Contact Us</span>
            <h2 style={{ fontSize: 'clamp(1.8rem,3.4vw,2.5rem)', marginBottom: 24 }}>Let's talk about <span className="grad-text">your property</span></h2>
            {s.address && <div className="info"><div className="ico"><Icon name="pin" /></div><div><b>Office</b><span>{s.address}</span></div></div>}
            <div className="info"><div className="ico"><Icon name="phone" /></div><div><b>Phone</b>{s.phone1 && <a href={tel(s.phone1)}>{s.phone1}</a>}<br />{s.phone2 && <a href={tel(s.phone2)}>{s.phone2}</a>}</div></div>
            {s.email && <div className="info"><div className="ico"><Icon name="mail" /></div><div><b>Email</b><a href={`mailto:${s.email}`}>{s.email}</a></div></div>}
            <MapEmbed query={s.address || 'Otinshie, East Legon, Accra'} title="Leonards Homes office location" />
          </div>
          <div data-reveal="right"><EnquiryForm /></div>
        </div>
      </section>
    </div>
  );
}

import { Link } from 'react-router-dom';
import { asset } from '../../shared/api';
import { Icon } from '../../shared/icons';
import { CountUp, useReveal } from '../../shared/hooks';
import { SectionHead } from '../components';
import { useApi, useSite } from '../SiteContext';
import { DevGrid, PageHero, TeamGrid, useTitle } from './shared';

export default function About() {
  useTitle('About Us | Leonards Homes, Building Dreams, One Brick at a Time');
  const { settings: s } = useSite();
  const { data } = useApi('about');
  const ref = useReveal([data, s.vision]);
  const icons = ['target', 'home', 'key', 'build'];
  return (
    <div ref={ref}>
      <PageHero title={s.about_title || 'Building Dreams, One Brick at a Time'} crumb="About Us" image={s.about_image1}
        text="A community-focused real estate and construction firm, committed to exceptional service and craftsmanship." />

      <section className="section">
        <div className="container split">
          <div className="media-stack" data-reveal="left">
            {s.about_image1 && <img className="main" loading="lazy" src={asset(s.about_image1)} alt="A Leonards Homes project" />}
            {s.about_image2 && <img className="float" loading="lazy" src={asset(s.about_image2)} alt="" />}
            <div className="chip glass"><i><Icon name="build" /></i><div><b>Consult</b><small>to keys</small></div></div>
          </div>
          <div data-reveal="right">
            <span className="eyebrow">About Leonards Homes</span>
            <h2>Not your typical <span className="grad-text">real estate company</span></h2>
            <p>{s.about_intro}</p>
            <ul className="ticks">
              <li>Engineers, architects, designers, interior decorators and artists on one team</li>
              <li>Modern technology and quality materials on every project</li>
              <li>With you from your first consultation to the moment we hand you the keys</li>
            </ul>
            <Link to="/#contact" className="btn btn-primary">Start Your Project<Icon name="arrow" /></Link>
          </div>
        </div>
      </section>

      <section className="section tint-strong">
        <span className="blob b1" aria-hidden="true" />
        <div className="container" style={{ position: 'relative' }}>
          <SectionHead eyebrow="Why We Exist" title="Our vision &" accent="mission" />
          <div className="vm">
            <div className="glass" data-reveal="left"><div className="ico"><Icon name="eye" /></div><h3>Our Vision</h3><p>{s.vision}</p></div>
            <div className="glass" data-reveal="right"><div className="ico"><Icon name="target" /></div><h3>Our Mission</h3><p>{s.mission}</p></div>
          </div>
          <div className="stats" style={{ marginTop: 44 }}>
            <div className="stat" data-reveal=""><b><CountUp value={data?.developments?.length || 0} /></b><span>Completed developments</span></div>
            <div className="stat" data-reveal=""><b><CountUp value={data?.services || 0} /></b><span>Real estate services</span></div>
            <div className="stat" data-reveal=""><b><CountUp value={data?.team?.length || 0} /></b><span>Team leaders</span></div>
            <div className="stat" data-reveal=""><b>360°</b><span>Buy, rent, build &amp; manage</span></div>
          </div>
        </div>
      </section>

      <section className="section tint">
        <div className="container">
          <SectionHead eyebrow="The Leonards Values" title="What drives us to" accent="exceed expectations" />
          <div className="values">
            {(data?.values || []).map((v, i) => (
              <div className="value" data-reveal="" key={v.id}><span className="n" aria-hidden="true">0{i + 1}</span>
                <div className="ico"><Icon name={icons[i % 4]} /></div><h3>{v.title}</h3><p>{v.description}</p></div>
            ))}
          </div>
        </div>
      </section>

      {data?.methods?.length > 0 && (
        <section className="section">
          <div className="container">
            <SectionHead eyebrow="How We Work" title="Capabilities that" accent="deliver results" />
            <div className="how">
              {data.methods.map(m => <div className="how-item" data-reveal="" key={m.id}>{m.image && <img loading="lazy" src={asset(m.image)} alt="" />}<div><h3>{m.title}</h3><p>{m.description}</p></div></div>)}
            </div>
          </div>
        </section>
      )}

      <section className="section tint">
        <div className="container">
          <SectionHead eyebrow="Meet Our Team" title="The people behind" accent="your home" text="Experienced professionals dedicated to delivering the finest results." />
          <TeamGrid team={data?.team || []} />
        </div>
      </section>

      <section className="section tint-strong">
        <div className="container">
          <SectionHead eyebrow="Our Developments" title="Completed" accent="projects" />
          <DevGrid items={data?.developments} />
        </div>
      </section>

      <section className="cta">
        <div className="container">
          <div className="cta-box" data-reveal="zoom">
            <h2>Ready to build your dream home?</h2>
            <p>Talk to the community-minded experts at Leonards Homes today.</p>
            <Link to="/#contact" className="btn btn-ink">Contact Us</Link>
          </div>
        </div>
      </section>
    </div>
  );
}

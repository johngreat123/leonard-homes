/* ==========================================================
   Leonards Homes — public site behaviour + rendering
   ========================================================== */
(function () {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  const ICONS = {
    home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    build: '<path d="M2 20h20M5 20V10l7-6 7 6v10"/><path d="M9 20v-6h6v6"/>',
    map: '<path d="M3 7l6-3 6 3 6-3v13l-6 3-6-3-6 3z"/><path d="M9 4v13M15 7v13"/>',
    key: '<circle cx="8" cy="15" r="4"/><path d="M10.8 12.2L20 3M17 6l3 3M14 9l2 2"/>',
    tool: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z"/>',
    city: '<path d="M3 21h18M5 21V8h6v13M13 21V3h6v18M8 11h0M8 14h0M16 7h0M16 10h0M16 13h0"/>',
    eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>'
  };
  const icon = n => `<svg viewBox="0 0 24 24">${ICONS[n] || ICONS.home}</svg>`;
  const pin = '<svg viewBox="0 0 24 24" fill="none" stroke-width="2"><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/></svg>';
  const bed = '<svg viewBox="0 0 24 24" fill="none" stroke-width="1.8"><path d="M3 18V7M3 13h18v5M21 18v-3a3 3 0 0 0-3-3h-7v6"/><circle cx="7" cy="10" r="2"/></svg>';
  const sofa = '<svg viewBox="0 0 24 24" fill="none" stroke-width="1.8"><path d="M4 12V8a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v4"/><path d="M2 12a2 2 0 0 1 4 0v3h12v-3a2 2 0 0 1 4 0v6H2z"/></svg>';
  const arrow = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
  const typeLabel = { sale: 'For Sale', rent: 'For Rent', airbnb: 'Airbnb', land: 'Land' };

  /* ---------- Shared behaviour ---------- */
  function chrome() {
    const header = $('.site-header'), top = $('.to-top'), bar = $('.progress');
    const onScroll = () => {
      header && header.classList.toggle('scrolled', scrollY > 10);
      top && top.classList.toggle('show', scrollY > 700);
      if (bar) bar.style.width = (scrollY / (document.documentElement.scrollHeight - innerHeight) * 100) + '%';
    };
    addEventListener('scroll', onScroll, { passive: true }); onScroll();
    top && (top.onclick = () => scrollTo({ top: 0, behavior: 'smooth' }));

    const burger = $('.burger'), menu = $('.menu');
    if (burger) {
      burger.onclick = () => { const o = menu.classList.toggle('open'); burger.classList.toggle('open', o); burger.setAttribute('aria-expanded', o); };
      $$('a', menu).forEach(a => a.addEventListener('click', () => { menu.classList.remove('open'); burger.classList.remove('open'); burger.setAttribute('aria-expanded', false); }));
    }
    const y = $('#year'); if (y) y.textContent = new Date().getFullYear();
    document.addEventListener('lh:demo', () => $('.demo-flag')?.classList.add('show'));

    // Lightbox (delegated, works for rendered content too)
    const lb = $('.lightbox'), lbImg = lb && $('img', lb);
    if (lb) {
      document.addEventListener('click', e => {
        const img = e.target.closest('[data-zoom] img');
        if (img) { lbImg.src = img.src; lbImg.alt = img.alt; lb.classList.add('open'); }
      });
      const close = () => lb.classList.remove('open');
      $('button', lb).onclick = close;
      lb.onclick = e => { if (e.target === lb) close(); };
      addEventListener('keydown', e => e.key === 'Escape' && close());
    }
  }

  // Reveal on scroll (call again after rendering)
  const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(en => {
    if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
  }), { threshold: .12, rootMargin: '0px 0px -40px 0px' }) : null;
  function reveal(root = document) {
    $$('[data-reveal]:not(.in)', root).forEach((el, i) => {
      el.style.transitionDelay = (el.dataset.delay || (i % 4) * 90) + 'ms';
      io ? io.observe(el) : el.classList.add('in');
    });
  }

  // 3D tilt on cards (pointer devices only)
  function tilt(root = document) {
    if (!matchMedia('(hover:hover) and (pointer:fine)').matches) return;
    $$('[data-tilt]', root).forEach(el => {
      el.addEventListener('mousemove', e => {
        const r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
        el.style.transform = `perspective(900px) rotateY(${x * 6}deg) rotateX(${-y * 6}deg) translateY(-6px)`;
      });
      el.addEventListener('mouseleave', () => el.style.transform = '');
    });
  }

  // Count-up numbers
  function counters(root = document) {
    $$('[data-count]', root).forEach(el => {
      const end = parseFloat(el.dataset.count), suffix = el.dataset.suffix || '';
      const run = () => {
        const t0 = performance.now(), dur = 1400;
        const step = t => { const p = Math.max(0, Math.min((t - t0) / dur, 1)); el.textContent = Math.round(end * (1 - Math.pow(1 - p, 3))) + suffix; if (p < 1) requestAnimationFrame(step); };
        requestAnimationFrame(step);
        setTimeout(() => el.textContent = end + suffix, dur + 200); // guarantees the final number
      };
      const r = el.getBoundingClientRect();
      if (!io || (r.top < innerHeight && r.bottom > 0)) return run();
      new IntersectionObserver((es, o) => { if (es[0].isIntersecting) { run(); o.disconnect(); } }).observe(el);
    });
  }

  // Fill company settings into any element with data-set="key"
  function applySettings(s) {
    $$('[data-set]').forEach(el => {
      const k = el.dataset.set, v = s[k]; if (!v) return;
      if (el.dataset.attr) el.setAttribute(el.dataset.attr, (el.dataset.prefix || '') + v);
      else el.textContent = v;
    });
    $$('[data-tel]').forEach(el => { const v = s[el.dataset.tel]; if (v) { el.href = 'tel:' + v.replace(/\s/g, ''); el.textContent = v; } });
    $$('[data-social]').forEach(el => { const v = s[el.dataset.social]; v ? el.href = v : el.remove(); });
    const wa = $('.wa'); if (wa && s.whatsapp) wa.href = `https://wa.me/${s.whatsapp}?text=${encodeURIComponent('Hello Leonards Homes, I would like to enquire about a property.')}`;
    $$('[data-bg]').forEach(el => { const v = s[el.dataset.bg]; if (v) el.style.backgroundImage = `url("${v}")`; });
  }

  /* ---------- Renderers ---------- */
  const R = {
    properties(list) {
      return list.map(p => `
        <article class="card" data-type="${esc(p.type)}" data-reveal data-tilt>
          <div class="card-img" data-zoom>
            <img loading="lazy" src="${esc(p.image)}" alt="${esc(p.title)} in ${esc(p.location)}">
            <span class="badge ${esc(p.type)}">${typeLabel[p.type] || esc(p.type)}</span>
            <span class="price-tag">${p.price ? 'GHS ' + Number(p.price).toLocaleString() : 'Price on request'}</span>
          </div>
          <div class="card-body">
            <h3>${esc(p.title)}</h3>
            <div class="loc">${pin}${esc(p.location)}</div>
            <div class="feats">
              ${p.beds ? `<span>${bed}${esc(p.beds)} Beds</span>` : ''}
              ${p.furnishing ? `<span>${sofa}${esc(p.furnishing)}</span>` : ''}
            </div>
            <a href="#contact" class="card-link" data-enquire="${esc(p.title)}">${p.type === 'airbnb' ? 'Book this stay' : 'Enquire now'} ${arrow}</a>
          </div>
        </article>`).join('');
    },
    services(list) {
      return list.map(s => `
        <div class="service" data-reveal>
          <div class="ico">${icon(s.icon)}</div>
          <h3>${esc(s.title)}</h3><p>${esc(s.description)}</p>
        </div>`).join('');
    },
    developments(list) {
      return list.map(d => `
        <div class="dev-card" data-zoom data-reveal="zoom">
          <img loading="lazy" src="${esc(d.image)}" alt="${esc(d.name)}">
          <div class="cap glass"><span>${esc(d.category)}</span><h3>${esc(d.name)}</h3></div>
        </div>`).join('');
    },
    team(list) {
      return list.map(m => {
        const ini = m.name.split(/\s+/).map(w => w[0]).slice(0, 2).join('');
        return `
        <div class="member" data-reveal>
          <div class="ph">${m.photo ? `<img loading="lazy" src="${esc(m.photo)}" alt="${esc(m.name)}, ${esc(m.role)}" onerror="this.remove()">` : ''}<div class="initials">${esc(ini)}</div></div>
          <div class="meta"><h3>${esc(m.name)}</h3><span class="role">${esc(m.role)}</span>${m.bio ? `<p>${esc(m.bio)}</p>` : ''}</div>
        </div>`;
      }).join('');
    },
    values(list) {
      return list.map((v, i) => `
        <div class="value" data-reveal><span class="n">0${i + 1}</span>
          <div class="ico">${icon(['target', 'home', 'key', 'build'][i % 4])}</div>
          <h3>${esc(v.title)}</h3><p>${esc(v.description)}</p></div>`).join('');
    },
    methods(list) {
      return list.map(m => `
        <div class="how-item" data-reveal>
          <img loading="lazy" src="${esc(m.image)}" alt="">
          <div><h3>${esc(m.title)}</h3><p>${esc(m.description)}</p></div>
        </div>`).join('');
    }
  };

  function fill(sel, html) { const el = $(sel); if (el) { el.innerHTML = html; reveal(el); tilt(el); } }

  /* ---------- Property filters + search ---------- */
  function filters() {
    const tabs = $$('.filters .tab');
    tabs.forEach(t => t.onclick = () => {
      tabs.forEach(x => x.classList.remove('active')); t.classList.add('active');
      const f = t.dataset.filter;
      $$('#propertyGrid .card').forEach(c => c.classList.toggle('hide', f !== 'all' && c.dataset.type !== f));
    });
    const sTabs = $$('.search .tab');
    sTabs.forEach(t => t.onclick = () => { sTabs.forEach(x => x.classList.remove('active')); t.classList.add('active'); });
    const form = $('#searchForm');
    form && (form.onsubmit = e => {
      e.preventDefault();
      const mode = $('.search .tab.active').dataset.mode;
      ($(`.filters .tab[data-filter="${mode}"]`) || $('.filters .tab[data-filter="all"]')).click();
      $('#properties').scrollIntoView({ behavior: 'smooth' });
    });
    document.addEventListener('click', e => {
      const a = e.target.closest('[data-enquire]'); if (!a) return;
      const msg = $('#fMsg'), prop = $('#fProperty');
      if (msg) msg.value = `I'm interested in: ${a.dataset.enquire}. Please send me more details.`;
      if (prop) prop.value = a.dataset.enquire;
    });
  }

  /* ---------- Enquiry form -> leads table ---------- */
  function enquiry() {
    const form = $('#enquiryForm'); if (!form) return;
    form.onsubmit = async e => {
      e.preventDefault();
      const note = $('#formNote'), btn = $('button[type=submit]', form);
      const data = Object.fromEntries(new FormData(form));
      btn.disabled = true; btn.textContent = 'Sending...';
      note.className = 'notice';
      try {
        await LH.sendLead(data);
        note.textContent = 'Thank you! Our team will contact you shortly.'; note.className = 'notice ok';
        form.reset();
      } catch (err) {
        note.textContent = err.message || 'Something went wrong. Please call or WhatsApp us.'; note.className = 'notice err';
      }
      btn.disabled = false; btn.textContent = 'Send Enquiry';
    };
  }

  /* ---------- Boot ---------- */
  document.addEventListener('DOMContentLoaded', async () => {
    chrome(); reveal(); tilt(); counters(); filters(); enquiry();
    const page = document.body.dataset.page;
    const d = await LH.page(page);
    applySettings(d.settings || {});
    if (page === 'home') {
      fill('#propertyGrid', R.properties((d.properties || []).filter(p => +p.featured)));
      fill('#serviceGrid', R.services(d.services || []));
      fill('#devGrid', R.developments(d.developments || []));
      const c = $('#statDevs'); if (c) { c.dataset.count = (d.developments || []).length; counters(c.parentElement); }
      const l = $('#statListings'); if (l) { l.dataset.count = (d.properties || []).length; counters(l.parentElement); }
    }
    if (page === 'about') {
      fill('#valueGrid', R.values(d.values || []));
      fill('#methodGrid', R.methods(d.methods || []));
      fill('#teamGrid', R.team(d.team || []));
      fill('#devGrid', R.developments(d.developments || []));
      const c = $('#statDevs'); if (c) { c.dataset.count = (d.developments || []).length; counters(c.parentElement); }
      const t = $('#statTeam'); if (t) { t.dataset.count = (d.team || []).length; counters(t.parentElement); }
    }
  });
})();

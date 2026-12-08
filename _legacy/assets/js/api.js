/* ==========================================================
   Leonards Homes — data layer
   Every page loads its content from the PHP API (MySQL).
   If the API cannot be reached (e.g. the file is opened directly
   without XAMPP), it falls back to DEMO data so the design still works.
   ========================================================== */
(function () {
  const script = document.currentScript;
  const BASE = (script && script.dataset.api) || 'api/';
  const IMG = 'https://leonardshomes.com/wp-content/uploads/';

  const DEMO = {
    settings: {
      company_name: 'Leonards Homes',
      phone1: '+233 30 254 4708',
      phone2: '+233 57 482 5365',
      whatsapp: '233574825365',
      email: 'info@leonardshomes.com',
      address: 'Behind Ahobrase Plaza, Klu Nye Adjeley Street, Otinshie, East Legon, Accra',
      facebook: 'https://web.facebook.com/profile.php?id=100090012108903',
      instagram: 'https://www.instagram.com/leonardshomeslimited/',
      youtube: 'https://www.youtube.com/@leonardshomes',
      tiktok: 'https://www.tiktok.com/@leonardshomes',
      hero_title: 'Your dream home, built and delivered with care.',
      hero_subtitle: 'Buy, rent, build or manage property in Ghana with a community-focused team of engineers, architects, designers and property experts, from your first consultation to the day we hand you the keys.',
      hero_image: IMG + '2025/02/lhl-devt-site.jpg',
      about_title: 'Building Dreams, One Brick at a Time',
      about_intro: 'Leonards Homes is a community-focused real estate and construction firm committed to delivering exceptional service and craftsmanship. Using modern technologies and quality materials, our team of engineers, architects, designers, interior decorators and artists partners with you every step of the way, from your first consultation to the moment we hand you the keys.',
      about_image1: IMG + '2025/01/WhatsApp-Image-2025-01-06-at-10.44.53_b1666ee5.jpg',
      about_image2: IMG + '2025/01/WhatsApp-Image-2025-01-06-at-10.44.53_57455aa3.jpg',
      vision: 'To be a leading community-focused real estate and construction company, building sustainable homes and developments that last for generations and help people and families thrive.',
      mission: "To turn our clients' dream homes into reality by combining advanced technology, innovative design and high-quality craftsmanship, while building community and trust on every project."
    },
    properties: [
      { id: 1, title: '4.5-Bedroom Townhouse', type: 'sale', location: 'Gated estate, East Legon', price: '', beds: '4.5', baths: '', size: '', furnishing: 'Semi-furnished', featured: 1, image: IMG + 'classified-listing/2025/02/IMG-20250131-WA0051.jpg', description: 'Semi-furnished townhouse in a secure gated estate.' },
      { id: 2, title: '4-Bedroom House', type: 'sale', location: 'East Legon, Accra', price: '', beds: '4', baths: '', size: '', furnishing: 'Semi-furnished', featured: 1, image: IMG + 'classified-listing/2025/02/IMG-20250131-WA0045.jpg', description: 'Semi-furnished family house in East Legon.' },
      { id: 3, title: 'Family Home (sample)', type: 'rent', location: 'Accra', price: '', beds: '3', baths: '', size: '', furnishing: '', featured: 1, image: IMG + 'classified-listing/2025/02/IMG-20250131-WA0040.jpg', description: 'Sample listing — edit in the admin dashboard.' },
      { id: 4, title: 'Short-Stay Apartment (sample)', type: 'airbnb', location: 'Accra', price: '', beds: '2', baths: '', size: '', furnishing: 'Furnished', featured: 1, image: IMG + 'classified-listing/2025/02/IMG-20250131-WA0036.jpg', description: 'Sample listing — edit in the admin dashboard.' },
      { id: 5, title: 'Modern Apartment (sample)', type: 'rent', location: 'Accra', price: '', beds: '2', baths: '', size: '', furnishing: 'Furnished', featured: 1, image: IMG + 'classified-listing/2025/02/IMG-20250131-WA0048.jpg', description: 'Sample listing — edit in the admin dashboard.' },
      { id: 6, title: 'Serviced Studio (sample)', type: 'airbnb', location: 'Accra', price: '', beds: '1', baths: '', size: '', furnishing: 'Furnished', featured: 1, image: IMG + 'classified-listing/2025/02/IMG-20250131-WA0034.jpg', description: 'Sample listing — edit in the admin dashboard.' }
    ],
    services: [
      { id: 1, title: 'Property Sales & Rentals', icon: 'home', description: 'Residential and commercial properties, from single-family homes to townhouses, ready to move into.' },
      { id: 2, title: 'Custom Builds & Construction', icon: 'build', description: 'Engineers, architects and designers bring your dream home to life with quality craftsmanship.' },
      { id: 3, title: 'Land Acquisition & Registration', icon: 'map', description: 'Verified land with full support through documentation and registration.' },
      { id: 4, title: 'Airbnb & Hostel Services', icon: 'key', description: 'Comfortable short stays and executive hostel accommodation, fully managed.' },
      { id: 5, title: 'Property Management', icon: 'tool', description: 'Cleaning, fumigation, furnishing and maintenance that keep your property in top condition.' },
      { id: 6, title: 'Development Projects', icon: 'city', description: 'Sustainable solutions for government, private and international development projects.' }
    ],
    developments: [
      { id: 1, name: 'Agenda 111', category: 'Government project', image: IMG + '2025/02/lhl-devt-site.jpg' },
      { id: 2, name: 'Serwaa Heights Executive Hostel', category: 'Hospitality', image: IMG + '2025/02/IMG-20250131-WA0024.jpg' },
      { id: 3, name: 'Private Residential Development', category: 'Residential', image: IMG + 'classified-listing/2025/02/IMG-20250131-WA0050.jpg' }
    ],
    team: [
      { id: 1, name: 'Riffath-Yakub Abubakar', role: 'Head, Business Development', photo: IMG + '2025/02/Riffath-Yakub-1.jpg', bio: 'Drives growth by finding new business opportunities, building partnerships and maintaining stakeholder relationships.' },
      { id: 2, name: 'Prosper Amewuzah', role: 'Head, Logistics & Procurement', photo: IMG + '2025/02/Prosper.jpg', bio: 'Over seven years of experience overseeing supply chain, procurement, logistics, compliance and supplier relationships.' },
      { id: 3, name: 'Patricia Ayirebi', role: 'Property Management Administrator', photo: IMG + '2025/02/patricia-leonardshomes.jpg', bio: '' },
      { id: 4, name: 'Belinda A. Bukari', role: 'Administrator, Logistics & Procurement', photo: IMG + '2024/11/Belinda-scaled.jpg', bio: 'Supports administrative functions across logistics and procurement.' }
    ],
    values: [
      { id: 1, title: 'Quality Craftsmanship', description: 'Every home is built with care, the right materials and attention to detail.' },
      { id: 2, title: 'Community First', description: 'We build homes and developments that help people and families thrive.' },
      { id: 3, title: 'Trust & Integrity', description: 'Honest advice and transparent dealings on every project.' },
      { id: 4, title: 'Innovation', description: 'Modern technology and design that deliver more value to our clients.' }
    ],
    methods: [
      { id: 1, title: 'Construction & Civil Works', image: IMG + '2022/02/civil-works.png', description: 'From foundations to finishing, delivered by our engineers and site teams.' },
      { id: 2, title: 'Procurement & Supply', image: IMG + '2022/02/procurement.png', description: 'Reliable sourcing of quality building materials, on time and on budget.' }
    ],
    leads: [
      { id: 1, name: 'Sample Lead', phone: '+233 20 000 0000', email: '', interest: 'Buying', property: '4-Bedroom House', message: 'Demo lead — real leads appear here from the website form.', status: 'new', created_at: '2026-11-28 10:15:00' }
    ]
  };

  let demo = false;
  const clone = o => JSON.parse(JSON.stringify(o));

  async function request(path, options = {}) {
    const res = await fetch(BASE + path, { credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, ...options });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(data.error || 'Request failed'), { status: res.status, data });
    return data;
  }

  function markDemo() {
    demo = true;
    document.dispatchEvent(new CustomEvent('lh:demo'));
  }

  window.LH = {
    get isDemo() { return demo; },
    DEMO,

    /* Public: one call per page */
    async page(name) {
      try {
        if (location.protocol === 'file:') throw new Error('file');
        return await request('public.php?page=' + encodeURIComponent(name));
      } catch (e) {
        markDemo();
        return clone(DEMO);
      }
    },

    /* Public: website enquiry form -> leads table */
    async sendLead(lead) {
      try {
        if (location.protocol === 'file:') throw new Error('file');
        return await request('lead.php', { method: 'POST', body: JSON.stringify(lead) });
      } catch (e) {
        if (e.status && e.status !== 404) throw e;
        markDemo();
        DEMO.leads.unshift({ id: Date.now(), status: 'new', created_at: new Date().toISOString().slice(0, 19).replace('T', ' '), ...lead });
        return { ok: true, demo: true };
      }
    },

    /* Admin */
    admin: {
      csrf: '',
      async me() {
        try {
          if (location.protocol === 'file:') throw new Error('file');
          const r = await request('auth.php?action=me');
          this.csrf = r.csrf || '';
          return r;
        } catch (e) {
          if (e.status === 401) return { user: null };
          markDemo();
          return { user: null, demo: true };
        }
      },
      async login(email, password) {
        if (demo) return { user: { name: 'Demo Admin', email, role: 'super_admin' } };
        const r = await request('auth.php?action=login', { method: 'POST', body: JSON.stringify({ email, password }) });
        this.csrf = r.csrf || '';
        return r;
      },
      async logout() { if (!demo) await request('auth.php?action=logout', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': this.csrf } }); },
      async list(entity) {
        if (demo) return { rows: clone(entity === 'settings' ? DEMO.settings : DEMO[entity] || []) };
        return request('admin.php?entity=' + entity);
      },
      async save(entity, data) {
        if (demo) {
          if (entity === 'settings') { Object.assign(DEMO.settings, data); return { ok: true }; }
          const list = DEMO[entity];
          if (data.id) Object.assign(list.find(r => r.id == data.id), data);
          else list.unshift({ ...data, id: Date.now(), created_at: new Date().toISOString().slice(0, 19).replace('T', ' ') });
          return { ok: true };
        }
        return request('admin.php?entity=' + entity, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': this.csrf }, body: JSON.stringify({ action: 'save', data }) });
      },
      async remove(entity, id) {
        if (demo) { const l = DEMO[entity]; l.splice(l.findIndex(r => r.id == id), 1); return { ok: true }; }
        return request('admin.php?entity=' + entity, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': this.csrf }, body: JSON.stringify({ action: 'delete', id }) });
      }
    }
  };

  /* Small helpers shared by pages */
  window.esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
})();

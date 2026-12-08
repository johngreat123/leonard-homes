/* Admin sections + permissions.
 * The server (app/Support/Perms.php) decides what each user can open and sends the list as user.sections;
 * this only shapes the menu. "access" (Access & Roles) is for the hidden developer account only. */
export const can = (user, key) => {
  if (key === 'access') return !!user?.developer;
  if (key === 'payments') key = 'tours';   // Payments page = tour booking fees: same permission as Tour Bookings
  const p = user?.sections || [];
  return p.includes('*') || p.includes(key);
};
export const ROLE_LABEL = { developer: 'Developer', super_admin: 'Super Admin', manager: 'Manager', agent: 'Agent', marketing: 'Marketing' };
export const PAY_STATUS = ['not_required', 'unpaid', 'pending', 'paid', 'failed', 'refunded', 'waived'];

const TYPES = ['sale', 'rent', 'airbnb', 'land'];
const CATS = ['', 'House', 'Townhouse', 'Apartment', 'Studio', 'Land', 'Commercial', 'Hostel'];
export const LEAD_STATUS = ['new', 'contacted', 'viewing', 'closed', 'lost'];
export const TOUR_STATUS = ['requested', 'confirmed', 'completed', 'cancelled', 'no_show'];

/* fields: [name, label, type, options, required]  types: text,email,number,textarea,select,switch,image,video,staff,date */
export const SECTIONS = {
  dashboard: { label: 'Dashboard', icon: 'dash', group: 'Overview', crumb: 'Your website at a glance' },
  analytics: { label: 'Analytics', icon: 'chart', group: 'Overview', crumb: 'Visitors, sources and conversions (consent-based)' },
  leads: { label: 'Leads & Enquiries', one: 'lead', icon: 'inbox', group: 'Sales', crumb: 'Enquiries from the website', badge: 'leads', title: 'name',
    fields: [['name', 'Name', 'text', null, true], ['phone', 'Phone', 'text', null, true], ['email', 'Email', 'email'], ['interest', 'Interest', 'select', ['Buying', 'Renting', 'Airbnb / Hostel', 'Land', 'Custom build', 'Property management', 'Listing my property']],
      ['property', 'Property'], ['status', 'Status', 'select', LEAD_STATUS], ['assigned_to', 'Assigned to', 'staff'], ['message', 'Message', 'textarea']] },
  tours: { label: 'Tour Bookings', one: 'tour', icon: 'calendar', group: 'Sales', crumb: 'Requested property tours', badge: 'tours', title: 'name',
    fields: [['name', 'Name', 'text', null, true], ['phone', 'Phone', 'text', null, true], ['email', 'Email', 'email'], ['property_title', 'Property'],
      ['tour_date', 'Date', 'date', null, true], ['time_slot', 'Time (e.g. 10:00)', 'text', null, true], ['tour_type', 'Type', 'select', ['in_person', 'video']],
      ['status', 'Status', 'select', TOUR_STATUS], ['assigned_to', 'Assigned agent', 'staff'],
      ['note', 'Note', 'textarea']] },   // booking fee: Payment button (note required)
  payments: { label: 'Payments', icon: 'wallet', group: 'Sales', crumb: 'Tour booking fees: every payment, attempt and refund' },
  properties: { label: 'Properties', one: 'property', icon: 'home', group: 'Sales', crumb: 'Listings on the website', title: 'title',
    fields: [['title', 'Title', 'text', null, true], ['type', 'Listing type', 'select', TYPES], ['category', 'Property type', 'select', CATS], ['location', 'Location'],
      ['price', 'Price (GHS)', 'number'], ['status', 'Status', 'select', ['available', 'reserved', 'sold', 'rented', 'hidden']], ['review_status', 'On the website (owner listings)', 'select', ['approved', 'pending', 'changes_requested', 'rejected']], ['handler_id', 'Handled by (receives its enquiries and tours)', 'staff'], ['beds', 'Bedrooms'], ['baths', 'Bathrooms'],
      ['size', 'Size'], ['furnishing', 'Furnishing'], ['featured', 'Show on homepage', 'switch'], ['map_query', 'Map address'], ['description', 'Description', 'textarea'],
      ['features', 'Features (one per line)', 'textarea'], ['youtube', 'YouTube video link (optional)'], ['meta_title', 'SEO title'], ['meta_description', 'SEO description', 'textarea']] },
  review: { label: 'Listings for Review', icon: 'shield', group: 'Sales', crumb: 'Member listings waiting for approval', badge: 'review' },
  members: { label: 'Members', one: 'member', icon: 'users', group: 'Sales', crumb: 'Owners, agents and developers who post listings', title: 'name',
    fields: [['name', 'Name', 'text', null, true], ['phone', 'Phone'], ['type', 'Type', 'select', ['owner', 'agent', 'developer', 'buyer']], ['verified', 'Verified', 'switch'], ['active', 'Active (can log in)', 'switch']] },
  notifications: { label: 'Notifications', icon: 'bell', group: 'Marketing', crumb: 'Send announcements and offers to owners and buyers' },
  promotions: { label: 'Promotions', icon: 'megaphone', group: 'Marketing', crumb: 'Popup banners on the website and member dashboard' },
  slides: { label: 'Homepage Slides', one: 'slide', icon: 'image', group: 'Content', crumb: 'Hero slider on the homepage', title: 'title',
    fields: [['title', 'Headline', 'text', null, true], ['subtitle', 'Text', 'textarea'], ['image', 'Image', 'image'], ['button_label', 'Button label'], ['button_url', 'Button link (/path or https://)'], ['sort_order', 'Order', 'number'], ['active', 'Visible', 'switch']] },
  pages: { label: 'Pages', icon: 'file', group: 'Content', crumb: 'Custom pages built with blocks' },
  menus: { label: 'Menus', icon: 'menu', group: 'Content', crumb: 'Header, mobile and footer menus' },
  developments: { label: 'Developments', one: 'development', icon: 'city', group: 'Content', crumb: 'Completed projects', title: 'name',
    fields: [['name', 'Project name', 'text', null, true], ['category', 'Category'], ['sort_order', 'Order', 'number'], ['active', 'Visible', 'switch'], ['image', 'Image', 'image']] },
  services: { label: 'Services', one: 'service', icon: 'grid', group: 'Content', crumb: 'Services on the homepage', title: 'title',
    fields: [['title', 'Title', 'text', null, true], ['icon', 'Icon', 'select', ['home', 'build', 'map', 'key', 'tool', 'city']], ['sort_order', 'Order', 'number'], ['active', 'Visible', 'switch'], ['description', 'Description', 'textarea']] },
  team: { label: 'Team', one: 'team member', icon: 'users', group: 'About page', crumb: 'Team on the About page', title: 'name',
    fields: [['name', 'Full name', 'text', null, true], ['role', 'Role'], ['sort_order', 'Order', 'number'], ['active', 'Visible', 'switch'], ['photo', 'Photo', 'image'], ['bio', 'Short bio', 'textarea']] },
  values: { label: 'Values', one: 'value', icon: 'star', group: 'About page', crumb: 'The Leonards Values', title: 'title',
    fields: [['title', 'Title', 'text', null, true], ['sort_order', 'Order', 'number'], ['description', 'Description', 'textarea']] },
  methods: { label: 'How We Work', one: 'capability', icon: 'tool', group: 'About page', crumb: 'Capabilities on the About page', title: 'title',
    fields: [['title', 'Title', 'text', null, true], ['sort_order', 'Order', 'number'], ['image', 'Icon / image', 'image'], ['description', 'Description', 'textarea']] },
  media: { label: 'Media Library', icon: 'image', group: 'Design', crumb: 'WebP images and compressed videos' },
  appearance: { label: 'Appearance', icon: 'palette', group: 'Design', crumb: 'Logo, colours, fonts and style' },
  legal: { label: 'Legal Pages', icon: 'shield', group: 'Design', crumb: 'Privacy, cookies and terms' },
  users: { label: 'Users & Roles', one: 'user', icon: 'shield', group: 'System', crumb: 'Who can sign in, and what they can do', title: 'name',
    fields: [['name', 'Name', 'text', null, true], ['email', 'Email', 'email', null, true], ['role', 'Role', 'select', ['super_admin', 'manager', 'agent', 'marketing']], ['active', 'Active', 'switch']] },
  settings: { label: 'Site Settings', icon: 'cog', group: 'System', crumb: 'Contact details, tours, booking fee, privacy' },
  activity: { label: 'Activity Log', icon: 'clock', group: 'System', crumb: 'Who changed what' },
  access: { label: 'Access & Roles', icon: 'key', group: 'Developer', crumb: 'Role permissions, user access and work assignment' },
};

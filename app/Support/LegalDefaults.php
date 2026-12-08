<?php

namespace App\Support;

/**
 * Starting text for the legal pages, written for Leonards Homes Limited (Accra, Ghana).
 * DRAFT: have a lawyer review before publishing. Editable in Admin > Legal Pages.
 */
class LegalDefaults
{
    public const COMPANY = 'Leonards Homes Limited';
    public const ADDRESS = 'Behind Ahobrase Plaza, Klu Nye Adjeley Street, Otinshie, East Legon, Accra, Ghana';
    public const EMAIL = 'info@leonardshomes.com';
    public const PHONE = '+233 30 254 4708';

    public static function pages(): array
    {
        return [
            ['slug' => 'privacy', 'title' => 'Privacy Policy', 'body' => self::privacy(),
             'meta_description' => 'How Leonards Homes Limited collects, uses and protects your personal data under Ghana\'s Data Protection Act, 2012 (Act 843).'],
            ['slug' => 'cookies', 'title' => 'Cookie Policy', 'body' => self::cookies(),
             'meta_description' => 'The cookies the Leonards Homes website uses, why, for how long, and how to change your choice.'],
            ['slug' => 'terms', 'title' => 'Terms of Use', 'body' => self::terms(),
             'meta_description' => 'The terms for using the Leonards Homes website and listing property with us.'],
        ];
    }

    public static function privacy(): string
    {
        $c = self::COMPANY; $a = self::ADDRESS; $e = self::EMAIL; $p = self::PHONE;
        return <<<HTML
<p>This Privacy Policy explains how <strong>{$c}</strong> ("Leonards Homes", "we", "us") collects, uses, stores and shares personal data when you use our website, contact us, book a property tour, create a member account or list a property. We process personal data in line with Ghana's <strong>Data Protection Act, 2012 (Act 843)</strong>.</p>
<h2>1. Who we are</h2>
<p>{$c} is a real estate, construction and property management company. Our office is at {$a}. We are the data controller for the personal data described here. Contact: <a href="mailto:{$e}">{$e}</a>, {$p}.</p>
<h2>2. What we collect</h2>
<ul>
<li><strong>Enquiries:</strong> your name, phone/WhatsApp number, email address, the property or service you are interested in and your message.</li>
<li><strong>Tour bookings:</strong> your name, phone, email, the property, your preferred date and time, tour type (in person or video call) and any note.</li>
<li><strong>Member accounts:</strong> your name, phone, email, account type (owner, agent or developer), a securely hashed password, and the dates you registered and last signed in.</li>
<li><strong>Property listings:</strong> the details, location, price and photos you submit, and messages about the review of your listing.</li>
<li><strong>Website analytics (only if you accept analytics cookies):</strong> pages you view, time on page, how far you scroll, clicks on buttons such as "Book a Tour", "Enquire", WhatsApp and phone links, search filters used, the website or campaign that brought you here (referrer and UTM tags), your device type, browser and operating system, a random anonymous visitor ID, and your approximate location (country, region and city).</li>
<li><strong>Cookie choices:</strong> the choice you made in our cookie banner, the date and the policy version (we do not store your IP address with it).</li>
</ul>
<h2>3. How we work out your approximate location</h2>
<p>When analytics is on, we look up your country, region and city from your IP address <strong>on our own server</strong> using the MaxMind GeoLite2 database. Your IP address is <strong>not</strong> sent to any third-party service for this. We then store only a shortened ("anonymised") IP address with the last block set to zero (for example 102.176.45.0). Storing full IP addresses is switched off by default; if it is ever switched on for security reasons, full IP addresses are deleted automatically after 30 days.</p>
<h2>4. Why we use your data, and our legal basis</h2>
<ul>
<li><strong>To answer enquiries and arrange tours</strong>: to take steps you ask for before entering into a contract, and our legitimate interest in responding to customers.</li>
<li><strong>To run member accounts and publish listings</strong>: to perform our agreement with you (our Terms of Use).</li>
<li><strong>To review listings and prevent fraud</strong>: our legitimate interest in keeping the website safe and accurate, and our legal obligations.</li>
<li><strong>Website analytics</strong>: your consent, which you can withdraw at any time through "Cookie settings" at the bottom of every page.</li>
<li><strong>Security and essential cookies</strong>: our legitimate interest in keeping the website secure and working.</li>
</ul>
<h2>5. How long we keep it</h2>
<ul>
<li>Enquiries and tour bookings: up to 24 months after our last contact with you, unless they lead to a sale, rental or management agreement (then as long as the law requires for business records).</li>
<li>Member accounts and listings: while your account is open, and up to 12 months after you close it.</li>
<li>Raw analytics events: 13 months. After that we keep only monthly totals that do not identify anyone.</li>
<li>Full IP addresses (only if enabled): 30 days. Cookie consent records: 24 months.</li>
</ul>
<h2>6. Who we share it with</h2>
<p>We do not sell your personal data. We share it only with:</p>
<ul>
<li>our staff and agents who need it to help you;</li>
<li>the owner, agent or developer of a property you enquire about or book a tour for, where that listing was posted by a member;</li>
<li>service providers who host our website and email on our behalf, under confidentiality obligations;</li>
<li>WhatsApp, if you choose to contact us through it (WhatsApp's own privacy policy then applies);</li>
<li>authorities, where the law requires it.</li>
</ul>
<p>Some service providers may store data outside Ghana. Where that happens we take reasonable steps to make sure your data is protected to the standard Act 843 requires.</p>
<h2>7. How we protect it</h2>
<p>We use encrypted connections (HTTPS), hashed passwords, access limited by staff role, security tokens on every form, checks on uploaded photos, and regular deletion of data we no longer need. No system is perfectly secure, so please contact us at once if you think your account has been misused.</p>
<h2>8. Your rights</h2>
<p>Under Act 843 you can ask us to:</p>
<ul>
<li><strong>access</strong> the personal data we hold about you;</li>
<li><strong>correct</strong> data that is wrong or incomplete;</li>
<li><strong>delete</strong> data we no longer have a reason to keep;</li>
<li><strong>object</strong> to, or ask us to stop, processing (including withdrawing analytics consent at any time).</li>
</ul>
<p>Email <a href="mailto:{$e}">{$e}</a>. We will reply within 21 days. You may also complain to Ghana's Data Protection Commission.</p>
<h2>9. Children</h2>
<p>Our services are for adults. We do not knowingly collect data from anyone under 18.</p>
<h2>10. Changes</h2>
<p>We may update this policy. The "Last updated" date at the top shows when it last changed. Important changes will be shown on the website.</p>
<h2>11. Contact</h2>
<p>{$c}, {$a}. Email: <a href="mailto:{$e}">{$e}</a>. Phone: {$p}.</p>
HTML;
    }

    public static function cookies(): string
    {
        $c = self::COMPANY; $e = self::EMAIL;
        return <<<HTML
<p>This Cookie Policy explains the cookies used on the {$c} website. A cookie is a small text file saved in your browser. We use only <strong>first-party</strong> cookies (set by our own website). Analytics cookies are used <strong>only after you accept them</strong>.</p>
<h2>Your choices</h2>
<p>When you first visit, a banner lets you choose <strong>Accept all</strong>, <strong>Reject non-essential</strong> or <strong>Customise</strong>. Your choice is remembered for 6 months. You can change it at any time with the <strong>Cookie settings</strong> link at the bottom of every page.</p>
<h2>Cookies we use</h2>
<table>
<thead><tr><th>Name</th><th>Purpose</th><th>Duration</th><th>Type</th></tr></thead>
<tbody>
<tr><td>lh_session</td><td>Keeps the website secure and makes forms (enquiries, tour bookings) work.</td><td>Until you close the browser, or 2 hours</td><td>Essential</td></tr>
<tr><td>XSRF-TOKEN</td><td>Security token that protects forms against cross-site request forgery.</td><td>2 hours</td><td>Essential</td></tr>
<tr><td>lh_member</td><td>Keeps you signed in to your member account (only if you sign in).</td><td>2 hours</td><td>Essential</td></tr>
<tr><td>lh_staff</td><td>Keeps Leonards Homes staff signed in to the admin dashboard.</td><td>2 hours</td><td>Essential</td></tr>
<tr><td>lh_consent</td><td>Remembers your cookie choice so we don't ask again.</td><td>6 months</td><td>Essential</td></tr>
<tr><td>lh_vid</td><td>Random anonymous visitor ID, used to count unique visitors.</td><td>13 months</td><td>Analytics</td></tr>
<tr><td>lh_sid</td><td>Random anonymous session ID, used to group the pages you view in one visit.</td><td>30 minutes after your last page view</td><td>Analytics</td></tr>
</tbody>
</table>
<h2>What our analytics records</h2>
<p>If you accept analytics, we record the pages you view, time on page, scroll depth, clicks on property cards and on "Book a Tour", "Enquire", WhatsApp and phone links, carousel use, search filters, when forms are started and sent, the referring website and UTM campaign tags, and your device type, browser and operating system. We look up your approximate location (country, region, city) on our own server with the MaxMind GeoLite2 database and store only an anonymised IP address (last block zeroed). No analytics data is sent to Google Analytics, Facebook or any other third party.</p>
<h2>Embedded content</h2>
<p>Some pages show a Google Map or a YouTube video. When you view these, Google or YouTube may set their own cookies under their own policies. We use YouTube's privacy-enhanced mode (youtube-nocookie.com) where possible.</p>
<h2>Blocking cookies in your browser</h2>
<p>You can also block or delete cookies in your browser settings. If you block essential cookies, forms and sign-in will not work.</p>
<h2>Contact</h2>
<p>Questions: <a href="mailto:{$e}">{$e}</a>. See also our <a href="/privacy">Privacy Policy</a>.</p>
HTML;
    }

    public static function terms(): string
    {
        $c = self::COMPANY; $a = self::ADDRESS; $e = self::EMAIL;
        return <<<HTML
<p>These Terms of Use apply to the website of <strong>{$c}</strong> ("Leonards Homes", "we", "us"), {$a}. By using the website or creating a member account you agree to these terms. If you do not agree, please do not use the website.</p>
<h2>1. Using the website</h2>
<ul>
<li>You may use the website to find property, contact us, book tours and, with a member account, advertise property.</li>
<li>You must not misuse the website: no attempts to break its security, overload it, scrape it in bulk, upload harmful files, or use it for anything unlawful.</li>
<li>Website content (text, photos, logos and design) belongs to {$c} or its licensors. You may not copy it for commercial use without our written permission.</li>
</ul>
<h2>2. Member accounts</h2>
<ul>
<li>You must give accurate details and keep your password secret. You are responsible for activity on your account.</li>
<li>We may suspend or close an account that breaks these terms or is used for fraud.</li>
</ul>
<h2>3. Rules for listing property</h2>
<p>When you post a property you confirm that:</p>
<ul>
<li><strong>the information is accurate</strong>, including price, location, size, features and availability, and you will update it or mark it sold/rented when it changes;</li>
<li><strong>you own the property or have the owner's written authority</strong> to advertise it, and you can show proof if we ask;</li>
<li><strong>the photos are of the actual property</strong> and you have the right to use them;</li>
<li>the listing is <strong>not fraudulent or misleading</strong>: no fake properties, no requests for deposits or "viewing fees" before a verified viewing, no duplicated listings and no content that is offensive or unlawful.</li>
</ul>
<p>All listings are reviewed before they appear. <strong>We may refuse, edit for format, suspend or remove any listing at any time</strong>, and report suspected fraud to the authorities.</p>
<h2>4. No guarantee of listing accuracy</h2>
<p>Listings posted by members are their responsibility. Even listings we review may contain errors. Information on the website is for general guidance and is not an offer or a contract. Always inspect the property and check title documents (for example with the Lands Commission) before paying any money. Never pay money to anyone you have not verified.</p>
<h2>5. Limitation of liability</h2>
<p>To the extent the law allows, Leonards Homes is not liable for any loss arising from: reliance on listing information, dealings between you and other members, the website being unavailable, or links to other websites. Nothing in these terms limits liability that cannot be limited under the laws of Ghana.</p>
<h2>6. Privacy</h2>
<p>How we handle personal data is explained in our <a href="/privacy">Privacy Policy</a> and <a href="/cookies">Cookie Policy</a>.</p>
<h2>7. Changes to these terms</h2>
<p>We may change these terms. The "Last updated" date shows the latest version. Continuing to use the website after a change means you accept the new terms.</p>
<h2>8. Governing law</h2>
<p>These terms are governed by <strong>the laws of the Republic of Ghana</strong>, and the courts of Ghana have jurisdiction over any dispute.</p>
<h2>9. Contact</h2>
<p>Email <a href="mailto:{$e}">{$e}</a> or visit our office at {$a}.</p>
HTML;
    }
}

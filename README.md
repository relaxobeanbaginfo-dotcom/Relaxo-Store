# Relaxo store

## Visitor report, best sellers, hide, details (v38)

- Admin → Visitor report: ads or organic, time on the site, orders, and who left at checkout. Needs `supabase/v9_visitors.sql` run once. Ads must use the URL parameters shown on that page.
- Admin → Best sellers: chosen and ordered by hand. Products can be hidden, and have typed Materials and Product details.

## Admin page and areas (v36)

- The admin has its own page: **https://relaxobeanbag.com/admin** (`admin.html`). The store no longer links to it or loads its code. Old `/#/admin/...` links forward to it.
- `bd-areas.js`: unions, post office areas and well-known town areas for "Find your area", loaded only when a customer uses the search. Unions and post offices are open data (MIT) from github.com/nuhil/bangladesh-geocode.

## Sizes, checkout and invoice update (v35)

- Products can have sizes (and colours), each with its own price and stock: Admin → Products → Edit → "Customer chooses a size".
  Needs `supabase/v8_size_prices.sql` run once, so the server accepts each size's price.
- Product cards open a "Select options" sheet; adding to the cart shows an animated card at the top.
- Checkout marks the missing field and moves to it. "Find your area" searches every district, upazila and city thana in English or Bangla.
- Admin → Orders shows the full address, photo, size, colour and totals. New A4 invoice (print or save as PDF).
- `logo-wide.png`, `logo-full.png` (print) and `icons/mark.png` have clear backgrounds. The old `.jpg` files are no longer used.

## Security update (v33)

- `_headers`: HTTPS-only (HSTS), no framing by other sites, camera/mic/location blocked.
- `404.html`: real "not found" page. Old addresses from the previous website (`/shop`, `/faqs`, `/contact-us`, `/terms-conditions`, `/delivery-info` …) open the matching page of this store.
- `supabase/v7_security.sql`: order tracking needs the full mobile number, and wrong tries are limited. Already run on the live database.
- www.relaxobeanbag.com redirects to relaxobeanbag.com (Cloudflare → Rules → Redirect Rules).

## Facebook ad tools (v31)

**Owner, do this once:** Supabase → SQL Editor → New query → paste all of `supabase/v6_growth.sql` → Run.
Until then the new pages still work, but landing offer prices, free delivery on landing pages, incomplete orders,
view counts, the Conversions API and real Steadfast booking stay off.

| Feature | Where in Admin |
|---|---|
| Ad landing pages: product, offer price, photos, video, benefits, countdown, reviews, FAQ, add-ons, order form on the page. Short links `/l/page-name` | Facebook ads → Landing pages |
| Facebook Pixel (ViewContent, AddToCart, InitiateCheckout, Purchase, Search) and Conversions API from the server, same event ID so orders count once | Facebook ads → Pixel and ad results |
| Ad source on every order (Facebook ad, campaign, landing page) and a 30-day results table | Orders, Pixel and ad results |
| Incomplete orders: mobile typed, order not placed. Call or WhatsApp in one tap | Facebook ads → Incomplete orders |
| Fake-order check badge on each order; optional no-COD for risky numbers (checked by the server) | Orders, Features on/off |
| Real Steadfast booking and delivery status (keys kept in the database, Owner/Manager only) | Store settings → Steadfast, Orders |
| Feature switches: landing pages, incomplete orders, fake-order check, risky COD, WhatsApp button, live chat, wishlist, compare | Website and setup → Features on/off |

New files: `admin-growth.js` (admin tabs), `_redirects` (short `/l/…` links on Cloudflare Pages), `supabase/v6_growth.sql`.

---

## Original demo notes

A working demo of the Scale package and every selected add-on, built as plain HTML, CSS and JavaScript.
All products, prices, customers, orders, reviews, policies and contact details are **sample data**.
Nothing is sent, charged or delivered. Data is stored in the browser only.

## Run it

No build step. Serve the folder with any static server, then open the address it prints:

```
cd relaxo-store-demo
python3 -m http.server 8080
```

Open http://localhost:8080. Opening `index.html` directly from disk also works for most screens, but the
service worker (install/offline) needs a server.

To reset all demo data, open **Admin → Backup and migration → Reset demo data**.

## Staff admin

Open **Admin** from the footer, pick a role, and enter. No password is checked in the demo.

| Role | Tabs |
|---|---|
| Owner | All tabs, including staff and backup |
| Manager | All except staff and backup |
| Inventory | Dashboard, orders, products, import, purchase orders, POS |
| Support | Dashboard, orders, returns, reviews and B2B, live chat inbox |

## Feature map

Status key: **Working** = fully runs in the demo. **Simulated** = the screen and flow work, but the external
service is not connected (nothing is sent). **Needs owner** = needs the owner's account or a live backend.

### Package: Scale

| Feature | Where | Status |
|---|---|---|
| Mobile-friendly design | All screens, responsive grid | Working |
| Product catalog and search | Shop, search box, filters, sort, pagination | Working |
| Shopping cart | Cart page, quantity, remove, stock checks | Working |
| Secure checkout | Checkout form validation (Bangladeshi mobile numbers, address, stock) | Working in test mode. HTTPS and a server-side order API are needed for production |
| Online payments | bKash and Nagad options marked test mode; card option shows "gateway not connected" | Simulated. Needs owner merchant accounts |
| Delivery and pickup | Home delivery by area (Dhaka / outside Dhaka), store pickup at no fee | Working |
| Customer accounts | Demo sign-in, orders list, points, business status | Simulated. Real accounts need a backend and password handling |
| Coupons and promotions | WELCOME10, FLAT200, FREESHIP; admin coupon creation and on/off | Working |
| Product reviews | Review form on product pages; admin approval | Working |
| Sales analytics | Dashboard KPIs, revenue chart, top products, low stock | Working |
| Search engine basics | Page titles, meta descriptions, product structured data, sitemap generator | Working. See the SEO note below |
| Contact and support pages | Contact page; footer links; placeholder details | Working. Details are placeholders |
| Inventory workflow | Stock per colour option, purchase orders that add stock on receipt | Working |
| Social and marketplace links | Footer and contact page placeholders | Needs owner (real links) |
| Email and order automation | Order confirmation and shipping update logged | Simulated. Needs an email provider |
| AI content assistant setup | AI tools tab: description, FAQ and summary drafts | Simulated template text, not an AI model. Needs an AI provider on the server |

### Add-ons

| Add-on | Where | Status |
|---|---|---|
| Wishlists and saved items | Save buttons, wishlist page | Working |
| Product comparison | Compare checkbox (up to 3), compare page | Working |
| Product variants and bundles | Colour options on each bean bag; four bundles with a 10% bundle price | Working |
| Wholesale and B2B portal | Business page; approval in admin; 15% off from 10 units; PO payment option | Working in demo. Owner approves terms and payment setup |
| Gift cards | Buy a card, check balance, use at checkout; admin issue | Working. Card sales need the owner's payment setup |
| Installable web app (PWA) | Manifest, service worker, install button | Working. Icons are placeholders made from the logo |
| Performance optimisation | Pagination (24 per page), no heavy frameworks, one stylesheet and small scripts | Partly. Load and speed tests on the real host are still needed |
| Cash on delivery | Checkout option | Working |
| Store pickup and local delivery | Pickup at checkout with a pickup point list; zone-based fees | Working. Real courier dispatch needs the courier account |
| Shipment tracking | Track order page with status timeline | Working in demo. Live courier status needs the courier API |
| Returns and exchange requests | Returns page; admin steps (requested, approved, received, refunded) | Working. Refund money movement needs the payment setup |
| Social sign-in | Google and Facebook buttons | Simulated. Needs an OAuth app registered by the owner |
| Live chat or support inbox | Chat widget with automatic demo replies; admin inbox with staff replies and draft button | Working in demo. Real chat needs a live service or staff team |
| Loyalty and rewards | 1 point per ৳100; 2 points redeem ৳1 at checkout | Working. The points rule is a demo rule for the owner to confirm |
| Campaign landing pages | Two sample campaign pages | Working. Copy is placeholder |
| Review collection and moderation | Review requests appear in admin; approve or reject | Working. Automatic review emails are off by default |
| Advanced SEO and structured data | Product schema, sitemap generator | Partly. See the SEO note below |
| Advanced analytics dashboard | Dashboard and conversion funnel | Partly. Shows events from this browser only |
| Conversion event tracking | Events for views, add to cart, checkout, purchase and search | Working in demo. Real tracking needs the owner's analytics account |
| Reports and data exports | CSV exports: orders, sales by day, customers, products | Working |
| Bulk product import and export | CSV import with per-row errors; CSV export | Working. Use this to load 100+ real products |
| Purchase orders and suppliers | Suppliers, purchase orders, receive to add stock | Working |
| In-person POS connection | POS tab records a cash sale and prints a receipt on screen | Simulated. Needs the POS device and vendor SDK |
| Staff roles and permissions | Four roles with tab-level access | Working in demo. Real access control must run on the server |
| Security and backup setup | JSON backup download and restore | Partly. Real backups need the owner's hosting backup plan |
| Existing store data migration | Migration steps, CSV import | Partly. Each old store needs its own mapping |
| Email platform integration | Templates, log, on/off switches | Simulated |
| Custom API and webhooks | Add webhook, test send, delivery log | Simulated. Nothing is sent to any URL |
| AI shopping assistant | Chat bot answers a few keywords only | Not built. Needs an AI provider and product search |
| AI support reply drafts | Draft reply button in the chat inbox | Simulated template text |

## Important notes before any real use

1. **Hash links and SEO.** The demo uses `#/…` links. Search engines treat these as one page, so product pages
   will not rank separately. Production should use clean paths such as `/product/classic-bean-bag-m` with
   server-side rendering or prerendering. The sitemap tab lists the clean paths.
2. **Data and security.** All state lives in `localStorage`, so each browser has its own copy. Real orders,
   customers and payments need a server with a database, server-side price and stock checks, and authenticated
   staff access. Keys and secrets must never go in these files.
3. **Payments.** bKash, Nagad and card options only show test mode. Connect the owner's sandbox first, then live.
4. **Fonts.** English uses Poppins (Google Fonts). Bangla uses Li Ador Noirrit VR Bold. Place the licensed file at
   `fonts/li-ador-noirrit-vr-bold.woff2` (or `.ttf`). Check the license allows web use. Without it, Bangla text
   falls back to Hind Siliguri.
5. **Policies and copy.** Shipping, returns, privacy and terms are marked DRAFT. The owner must approve them.
6. **Catalog size.** The demo has 58 sample products with 154 sellable colour options. For 100+ real products,
   use Admin → Import and export.

## Files

- `index.html`: page shell
- `styles.css`: layout, colours (from the logo), type
- `data.js`: sample catalog, coupons, shipping, orders and policies
- `app.js`: storefront, cart, checkout, account, chat, routing
- `admin.js`: staff admin with role-based tabs
- `manifest.json`, `sw.js`, `icons/`: installable app
- `logo.jpg`: client logo, used as given

## Editing the store without code (owner guide)

Open **Staff admin** (link in the store footer, or add `#/admin` to the address). It works on a phone.

| I want to… | Go to |
|---|---|
| Add a product with photos | Products → **+ Add product** (5 steps: photos, name and category, price, colours and stock, description) |
| Change a price or stock | Products → change the price in the list, or tap **Edit** |
| Change homepage posters | Easy editor → Homepage posters (title, text, button, colour, photo, order) |
| Change the offer bar | Easy editor → Top offer bar |
| Hide a homepage section | Easy editor → Homepage sections |
| Change phone, email, address, Facebook, WhatsApp | Easy editor → Contact details and footer |
| Add, rename, reorder or delete categories | Categories |
| Answer customers | Live chat (red number shows new messages) |
| Set online / offline for chat | Live chat → "You are online" switch |

## Production notes for the new features
- **Live chat:** the demo is live between browser tabs on one computer. The live store needs a real-time server
  connection (WebSocket) so staff phones and customers on any device see messages instantly, plus a staff
  notification (browser push or SMS) for new chats.
- **Photos:** the demo shrinks photos and keeps them in the browser (about 5 MB total). The live store uploads
  them to server storage or a CDN, so there is no limit in practice.
- **Admin sign-in:** the demo has no password. The live store needs staff accounts with passwords and the same roles.

## Speed and caching (v39)

- `functions/index.js` runs at Cloudflare and puts the shop data and first banner inside the home page. `functions/img/` serves shop photos from our own address. If they stop, the store still loads the normal way.
- `app.js`, `styles.css`, `backend.js`, `data.js`, `bd-geo.js` and `bd-areas.js` are kept by browsers for a year. After changing one, publish it first, then raise `?v=NN` in `index.html`, `admin.html`, `app.js` and `sw.js` in a second push. This way nobody keeps an old file under the new number.
- Photos added in the admin are saved in two sizes (`name.w.webp` and `name.w-s.webp`).
- Review photos need `supabase/v10_review_photos.sql`.

## Busy days on the free plan (v43)

- Cloudflare's free plan allows 100,000 counted requests a day. Only `/`, `/l/...`, `/db/...` and `/img/...` count. Files and `/p/` photos are free and without a limit. A normal visit uses about 4, so roughly 25,000 visits a day.
- `tools/photos.mjs` copies shop photos to `/p/` and lists them in `photos.js`. GitHub runs it twice an hour (`.github/workflows/photos.yml`). New photos show through `/img/` until then. If GitHub pauses the schedule after 60 quiet days, open Actions and enable it again.
- Over the limit, the store opens without the functions and talks to Supabase directly (needs "Fail open" in Cloudflare → relaxo-store → Settings → Runtime).
- Run `supabase/v12_more_visitors.sql` once.

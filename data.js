/* Relaxo demo data. ALL products, prices, customers, orders, reviews and policies here are SAMPLE data.
   Replace with the owner's approved catalog and policy text before any real use. */
(function (global) {
  'use strict';

  const slugify = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

  const COLOR_HEX = { Navy: '#1D2B4F', Sand: '#D9C8A9', Forest: '#3E6B5C', Charcoal: '#3A3F48', Mustard: '#E0A030' };
  const COLORS = Object.keys(COLOR_HEX);

  const CATEGORIES = [
    { slug: 'bean-bags', name: 'Bean bags', nameBn: 'বিন ব্যাগ' },
    { slug: 'covers', name: 'Covers', nameBn: 'কভার' },
    { slug: 'refills', name: 'Refills', nameBn: 'রিফিল' },
    { slug: 'accessories', name: 'Accessories', nameBn: 'অ্যাকসেসরি' },
    { slug: 'bundles', name: 'Bundles', nameBn: 'বান্ডেল' },
  ];

  const MODELS = [
    { key: 'Classic', base: 2990 }, { key: 'Reading', base: 3390 }, { key: 'Gaming', base: 3790 },
    { key: 'Kids', base: 2490 }, { key: 'Lounge', base: 4290 }, { key: 'Office', base: 3190 },
  ];
  const SIZES = [{ k: 'S', d: 0 }, { k: 'M', d: 500 }, { k: 'L', d: 1000 }, { k: 'XL', d: 1600 }];
  const STEPS = ['Placed', 'Confirmed', 'Packed', 'Shipped', 'Delivered'];

  const products = [];
  let seq = 0;
  const nextId = () => 'P' + String(++seq).padStart(4, '0');

  // 24 bean bags: 6 models x 4 sizes, each with 5 colour options (120 sellable options)
  MODELS.forEach((m) => SIZES.forEach((s) => {
    const id = nextId();
    const name = `${m.key} bean bag, ${s.k}`;
    products.push({
      id, slug: slugify(name), name, category: 'bean-bags', price: m.base + s.d,
      compareAt: seq % 3 === 0 ? m.base + s.d + 400 : null,
      rating: 4 + (seq % 10) / 10, reviewCount: seq % 17,
      tags: [slugify(m.key), slugify(s.k)],
      description: `Sample copy for the ${m.key} bean bag, size ${s.k}. Replace with approved product copy.`,
      variants: COLORS.map((c, i) => ({ id: `${id}-${slugify(c)}`, label: c, hex: COLOR_HEX[c], stock: 3 + ((seq + i) % 12) })),
      bestSeller: seq % 9 === 0,
    });
  }));

  // 20 covers: 5 colours x 4 sizes
  COLORS.forEach((c) => SIZES.forEach((s) => {
    const id = nextId();
    const name = `${c} replacement cover, ${s.k}`;
    products.push({
      id, slug: slugify(name), name, category: 'covers', price: 990 + s.d, compareAt: null,
      rating: 4.6, reviewCount: seq % 11, tags: [slugify(c)],
      description: 'Sample copy: washable outer cover. Replace with approved copy.',
      variants: [{ id: `${id}-std`, label: 'Standard', hex: COLOR_HEX[c], stock: 8 + (seq % 6) }],
      bestSeller: false,
    });
  }));

  // 4 refills and 6 accessories
  [
    ['Refill 1 kg', 'refills', 390], ['Refill 2 kg', 'refills', 690], ['Refill 5 kg', 'refills', 1490],
    ['Premium refill 2 kg', 'refills', 890], ['Washable zip cover', 'accessories', 650], ['Carry bag', 'accessories', 350],
    ['Foot stool', 'accessories', 1290], ['Pillow insert', 'accessories', 540], ['Cleaning kit', 'accessories', 420],
    ['Gift wrap', 'accessories', 120],
  ].forEach(([name, category, price]) => {
    const id = nextId();
    products.push({
      id, slug: slugify(name), name, category, price, compareAt: null, rating: 4.4, reviewCount: seq % 5,
      tags: [category], description: `Sample copy for ${name}. Replace with approved product copy.`,
      variants: [{ id: `${id}-std`, label: 'Standard', hex: '#D9C8A9', stock: 20 }], bestSeller: false,
    });
  });

  // 4 bundles, priced 10% below the items added together
  [
    ['Reading starter bundle', ['Reading bean bag, M', 'Navy replacement cover, M']],
    ['Gaming room bundle', ['Gaming bean bag, L', 'Charcoal replacement cover, L', 'Refill 5 kg']],
    ['Kids corner bundle', ['Kids bean bag, S', 'Sand replacement cover, S']],
    ['Office refill bundle', ['Office bean bag, M', 'Refill 2 kg']],
  ].forEach(([name, parts]) => {
    const items = parts.map((n) => products.find((p) => p.name === n)).filter(Boolean);
    const sum = items.reduce((a, p) => a + p.price, 0);
    const id = nextId();
    products.push({
      id, slug: slugify(name), name, category: 'bundles', price: Math.round((sum * 0.9) / 10) * 10, compareAt: sum,
      rating: 4.7, reviewCount: 3, tags: ['bundle'],
      description: `Sample bundle: ${items.map((p) => p.name).join(', ')}. Bundle price is 10% below the items added together.`,
      bundleItems: items.map((p) => p.id),
      variants: [{ id: `${id}-std`, label: 'Bundle', hex: '#1D2B4F', stock: 6 }],
      bestSeller: false,
    });
  });

  const CAMPAIGNS = [
    { slug: 'winter-comfort', title: 'Winter comfort', text: 'Sample campaign copy. Replace with approved campaign text.', category: 'bean-bags' },
    { slug: 'kids-corner', title: 'Kids corner', text: 'Sample campaign copy for the kids range.', tag: 'kids' },
  ];

  const POLICIES = {
    shipping: { title: 'Shipping and delivery', body: [
      'We deliver all over Bangladesh through our courier partners. Orders inside Dhaka usually arrive in about 1 day, and orders outside Dhaka in 2 to 3 days.',
      'Delivery charges, if any, are shown at checkout before you place the order. When a free delivery offer is running, it is shown on the site and applied automatically.',
      'Our team calls to confirm each order before it is sent. Please keep your phone on so the rider can reach you.',
      'Check the parcel in front of the rider. If anything is damaged or wrong, tell us on the same day with photos and we will replace it.',
    ] },
    returns: { title: 'Returns and exchanges', body: ['See the refund and returns policy.'] },
    privacy: { title: 'Privacy policy', body: [
      'We collect only what we need to deliver your order and support you: your name, mobile number, delivery address, email if you give it, and the messages you send us.',
      'We use these details to process and deliver orders, verify payments, answer questions and send updates about your order. We do not sell your information.',
      'We share delivery details only with our courier partner, and payment details only as needed to confirm your payment.',
      'Your saved items and cart are kept in your own browser. You can clear them any time by clearing your browser data.',
      'To see, correct or delete the information we hold about you, contact us by phone, WhatsApp or email.',
    ] },
    terms: { title: 'Terms and conditions', body: [
      'By placing an order on this website you agree to these terms.',
      'Prices are in Bangladeshi Taka and include VAT where it applies. We may change prices at any time, but the price you see at checkout is the price you pay.',
      'An order is confirmed after our team calls or messages you. We may cancel an order if a product is out of stock, the price was shown in error, or we cannot verify the order or payment. Any payment made for a cancelled order is returned in full.',
      'For bKash, Nagad or Rocket payments, the order is processed after we verify your transaction ID.',
      'Product photos are as accurate as possible, but colour and texture can look slightly different on different screens.',
      'Returns and exchanges follow our refund and returns policy.',
    ] },
  };


  const iso = (day) => new Date(Date.UTC(2026, 10, day)).toISOString().slice(0, 10);

  function sampleOrders(list) {
    const out = [];
    for (let i = 0; i < 12; i++) {
      const p = list[(i * 7) % list.length];
      const qty = 1 + (i % 3);
      const status = ['Placed', 'Shipped', 'Delivered', 'Delivered'][i % 4];
      const idx = STEPS.indexOf(status);
      const day = 15 + i;
      const subtotal = p.price * qty;
      const shipping = i % 2 ? 60 : 120;
      out.push({
        id: 'RB' + (1001 + i), createdAt: iso(day), channel: 'Web',
        customer: { name: `Sample customer ${i + 1}`, phone: '0170000' + String(i).padStart(4, '0'), email: `sample${i + 1}@example.com`, zone: i % 2 ? 'Dhaka' : 'Outside Dhaka', address: 'Sample address, placeholder' },
        delivery: 'Delivery', pickupPoint: null,
        items: [{ productId: p.id, variantId: p.variants[0].id, name: p.name, label: p.variants[0].label, qty, unit: p.price }],
        subtotal, discount: 0, shipping, codFee: 0, giftUsed: 0, loyaltyUsed: 0, total: subtotal + shipping,
        payment: i % 3 ? 'Cash on delivery' : 'bKash (test)', paymentStatus: i % 3 ? 'Due on delivery' : 'Paid (test)',
        status, timeline: STEPS.slice(0, idx + 1).map((s, k) => ({ status: s, at: iso(day + k) })), poNumber: null,
      });
    }
    return out;
  }

  function seed() {
    const prods = JSON.parse(JSON.stringify(products));
    return {
      version: 1,
      products: prods,
      orders: sampleOrders(prods),
      coupons: [
        { code: 'WELCOME10', type: 'percent', value: 10, min: 0, active: true },
        { code: 'FLAT200', type: 'fixed', value: 200, min: 2000, active: true },
        { code: 'FREESHIP', type: 'ship', value: 0, min: 0, active: true },
      ],
      shipping: [
        { zone: 'Dhaka', fee: 60, eta: '1 day' },
        { zone: 'Outside Dhaka', fee: 120, eta: '2–3 days' },
      ],
      pickupPoints: [
        { id: 'PK1', name: 'Sample pickup point A', address: 'placeholder address, Dhaka' },
        { id: 'PK2', name: 'Sample pickup point B', address: 'placeholder address, Chattogram' },
      ],
      codFee: 0,
      reviews: [
        { id: 'R1', productId: prods[0].id, author: 'Sample customer A', rating: 5, text: 'Sample approved review text.', status: 'approved', at: iso(20) },
        { id: 'R2', productId: prods[10].id, author: 'Sample customer B', rating: 4, text: 'Sample pending review text.', status: 'pending', at: iso(28) },
      ],
      returns: [],
      giftCards: [],
      chat: [],
      suppliers: [{ id: 'S1', name: 'Sample supplier A', contact: 'placeholder contact' }],
      purchaseOrders: [],
      emailTemplates: [
        { key: 'order_confirmation', name: 'Order confirmation', enabled: true },
        { key: 'shipping_update', name: 'Shipping update', enabled: true },
        { key: 'review_request', name: 'Review request after delivery', enabled: false },
        { key: 'abandoned_cart', name: 'Abandoned cart reminder', enabled: false },
      ],
      emailLog: [],
      webhooks: [{ id: 'W1', url: 'https://example.com/sample-webhook', event: 'order.created', active: true }],
      webhookLog: [],
      events: [],
      staff: [
        { id: 'U1', name: 'Nazmul Hasan', email: 'relaxobeanbaginfo@gmail.com', role: 'Owner' },
        { id: 'U2', name: 'Sample inventory staff', role: 'Inventory' },
        { id: 'U3', name: 'Sample support agent', role: 'Support' },
      ],
      cart: [],
      cartCoupon: '',
      wishlist: [],
      compare: [],
      account: { loggedIn: false, name: '', email: '', business: false, pending: false, businessName: '', licence: '', points: 0 },
    };
  }

  global.RELAXO_DATA = { CATEGORIES, CAMPAIGNS, POLICIES, COLOR_HEX, STEPS, seed, productCount: products.length };
})(window);

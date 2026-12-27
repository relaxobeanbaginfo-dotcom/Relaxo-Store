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
    shipping: {
      title: 'Shipping and delivery', updated: '2 December 2026',
      intro: 'How we deliver your bean bag, how long it takes and what to do when it arrives.',
      points: [['All over Bangladesh', 'We deliver to every district through trusted courier partners.'], ['1 to 3 days', 'About 1 day inside Dhaka and 2 to 3 days outside Dhaka.'], ['Check before you accept', 'Open and check the parcel in front of the rider.']],
      sections: [
        { h: 'Where we deliver', p: ['We deliver to home and office addresses in all 64 districts of Bangladesh. Please give a full address with house, road, area, thana and district, and a mobile number that is switched on.'] },
        { h: 'Delivery time', p: ['Orders inside Dhaka usually arrive within 1 working day of confirmation. Orders outside Dhaka usually arrive within 2 to 3 working days.', 'Busy sale periods, public holidays, bad weather or strikes can add a day or two. We will tell you if your order is delayed.'] },
        { h: 'Delivery charge', p: ['The delivery charge, if any, is shown at checkout before you place the order, and is included in the total you pay. When a free delivery offer is running, it is applied automatically.'] },
        { h: 'Order confirmation', p: ['After you order, our team calls or messages you to confirm the order and address. For bKash, Nagad or Rocket payments, your order is confirmed once the payment is verified.', 'If we cannot reach you after two tries, we may hold the order until we hear from you.'] },
        { h: 'When your parcel arrives', p: ['Please open and check the parcel in front of the rider. If anything is damaged, missing or not what you ordered, tell the rider and contact us the same day with photos. We will arrange a replacement at no cost.', 'Bean bags are packed compressed. Shake and fluff the bag for a few minutes and give it a few hours to reach its full shape.'] },
        { h: 'Tracking your order', p: ['You can see your order status any time on the Track order page with your order number and mobile number, or in My account. When your order is handed to the courier, you will see the courier tracking code there.'] },
      ],
    },
    returns: { title: 'Refund and returns policy', updated: '2 December 2026', intro: 'What you can return or exchange, and how to ask.', points: [], sections: [] },
    privacy: {
      title: 'Privacy policy', updated: '2 December 2026',
      intro: 'What information we collect when you shop with us, why we need it, and how we keep it safe.',
      points: [['Only what we need', 'Your name, number, address and order details.'], ['Never sold', 'We do not sell or rent your information to anyone.'], ['Your choice', 'Ask us any time to see, correct or delete your details.']],
      sections: [
        { h: 'Information we collect', p: ['When you order or create an account, we collect your name, mobile number, delivery address, email address (if you give one), the items you order and how you pay. For bKash, Nagad or Rocket payments we also keep the number you paid from and the transaction ID.', 'When you use live chat or the contact form, we keep your messages so we can reply.', 'Your cart and saved items are kept in your own browser on your device.', 'We count visits with a random number: which pages were opened, for how long, and whether the visit came from an ad. If you order or start an order, we can link that visit to it.'] },
        { h: 'How we use it', p: ['To process, confirm and deliver your orders; to verify payments; to answer your questions; and to send you updates about your order by phone, SMS, WhatsApp or email.', 'We may also use order totals and counts, without names, to understand which products sell best.'] },
        { h: 'Who we share it with', p: ['We share your name, number, address and the cash amount to collect only with the courier who delivers your order. We do not share your information with anyone else unless the law requires it.'] },
        { h: 'Your account and password', p: ['Your account uses your mobile number and a password you choose. Passwords are stored in a scrambled form that our staff cannot read. Keep your password private, and never share a bKash, Nagad or Rocket PIN or OTP with anyone, including us.'] },
        { h: 'How long we keep it', p: ['We keep order records for as long as needed for delivery, returns, warranty and our accounts. You can ask us to delete your account at any time; we will keep only what the law requires.'] },
        { h: 'Your rights', p: ['You can ask to see the information we hold about you, to correct it, or to delete it. Contact us by phone, WhatsApp or email and we will help within a few working days.'] },
        { h: 'Changes to this policy', p: ['If we change this policy, we will update the date at the top of this page.'] },
      ],
    },
    terms: {
      title: 'Terms and conditions', updated: '2 December 2026',
      intro: 'The simple rules for buying from our website. By placing an order, you agree to them.',
      points: [['Fair prices', 'The price at checkout is the price you pay.'], ['Confirmed orders', 'We call or message you before sending your order.'], ['Help when needed', 'Damaged or wrong items are replaced.']],
      sections: [
        { h: 'About these terms', p: ['These terms apply to every order placed on this website. Please read them together with our shipping, returns and privacy policies.'] },
        { h: 'Prices and payment', p: ['All prices are in Bangladeshi Taka (Tk) and include VAT where it applies. Prices and offers can change at any time, but the total shown at checkout is the amount you pay.', 'You can pay cash on delivery, or by bKash, Nagad or Rocket using Send Money to our number. For these payments, your order is processed after we verify your transaction ID.'] },
        { h: 'Orders and confirmation', p: ['After you place an order, we call or message you to confirm it. We may cancel an order if a product is out of stock, a price was shown by mistake, the address cannot be reached, or the order or payment cannot be verified. If you have already paid for a cancelled order, we return the full amount.'] },
        { h: 'Products and photos', p: ['We show products as accurately as we can. Colours and textures can look slightly different on different screens, and sizes may vary by a small amount because bean bags are hand-filled.'] },
        { h: 'Delivery', p: ['Delivery times are estimates. Please check your parcel in front of the rider and report any damage or wrong items on the same day.'] },
        { h: 'Returns and refunds', p: ['Returns and exchanges follow our refund and returns policy, which you can read from the link at the bottom of every page.'] },
        { h: 'Your account', p: ['You are responsible for keeping your account password private. Contact us straight away if you think someone else has used your account.'] },
        { h: 'Contact', p: ['For any question about an order or these terms, contact us using the details below. These terms follow the laws of Bangladesh.'] },
      ],
    },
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

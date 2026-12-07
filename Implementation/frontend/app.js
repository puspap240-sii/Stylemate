const app = document.getElementById('app');
const state = {
  user: null,
  cart: { items: [], count: 0, subtotal: 0, shippingFee: 0, total: 0 },
  photoCart: [],
  categories: [],
  filters: { q: '', category: '', size: '', gender: '', minPrice: '', maxPrice: '', sort: 'featured' },
  editProduct: null,
  editCategory: null,
  editOutfit: null,
  toast: '',
  lastRecommendations: null,
  pendingCart: null
};
let renderSequence = 0;

const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const money = value => currency.format(Number(value || 0));
const esc = value => String(value == null ? '' : value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const closetPieces = [
  { name: 'Everyday jacket', category: 'Outerwear · Fall', price: 126, image: '/uploads/everyday-jacket.jpg' },
  { name: 'Soft knit', category: 'Knitwear · Winter', price: 138, image: '/uploads/sweater.jpg' },
  { name: 'Dark denim jeans', category: 'Bottoms · All season', price: 92, image: '/uploads/jeans.jpg' },
  { name: 'Everyday sneakers', category: 'Shoes · Spring', price: 110, image: '/uploads/sneaker.jpg' },
  { name: 'Long coat', category: 'Outerwear · Winter', price: 168, image: '/uploads/long-coat.jpg' },
  { name: 'Shoulder bag', category: 'Accessories · All season', price: 78, image: '/uploads/bag.jpg' },
  { name: 'Red argyle cardigan', category: 'Knitwear · Fall', price: 58, image: '/uploads/img_8442.jpg' },
  { name: 'Grey button cardigan', category: 'Knitwear · Winter', price: 62, image: '/uploads/img_8443.jpg' },
  { name: 'Black top and dark denim', category: 'Everyday · All season', price: 74, image: '/uploads/img_8444.jpg' },
  { name: 'Black jacket and green scarf', category: 'Outerwear · Fall', price: 98, image: '/uploads/img_8445.jpg' },
  { name: 'Blue top and olive skirt', category: 'Everyday · Fall', price: 84, image: '/uploads/img_8446.jpg' },
  { name: 'Navy knit and black skirt', category: 'Knitwear · Fall', price: 96, image: '/uploads/img_8447.jpg' },
  { name: 'Grey knit and wide-leg trousers', category: 'Everyday · Fall', price: 89, image: '/uploads/img_8448.jpg' },
  { name: 'Blue stripe shirt and dark denim', category: 'Tops · All season', price: 76, image: '/uploads/img_8449.jpg' },
  { name: 'Brown Mary Jane shoes', category: 'Shoes · All season', price: 68, image: '/uploads/img_8450.webp' },
  { name: 'Olive sneakers', category: 'Shoes · All season', price: 74, image: '/uploads/img_8451.webp' },
  { name: 'Black leather tote', category: 'Accessories · All season', price: 72, image: '/uploads/img_8452.avif' },
  { name: 'Brown shoulder bag', category: 'Accessories · All season', price: 79, image: '/uploads/img_8453.jpg' },
  { name: 'Black buckle shoes', category: 'Shoes · All season', price: 82, image: '/uploads/img_8454.avif' },
  { name: 'Charcoal coat', category: 'Outerwear · Winter', price: 148, image: '/uploads/img_8441.webp' },
  { name: 'Black sneakers', category: 'Shoes · All season', price: 88, image: '/uploads/img_8455.jpg' }
];
const starterLooks = [
  { name: 'Easy layers, made yours.', occasion: 'Everyday', style: 'Layered', description: 'A black jacket and green scarf for a relaxed day out.', image: '/uploads/img_8445.jpg' },
  { name: 'Soft lines for the workday', occasion: 'Work', style: 'Modern classic', description: 'A soft knit with an easy, wide-leg shape.', image: '/uploads/img_8448.jpg' },
  { name: 'Blue stripes for the weekend', occasion: 'Weekend', style: 'Casual', description: 'A familiar shirt and dark denim, ready to go.', image: '/uploads/img_8449.jpg' },
  { name: 'A little color, a lot of comfort', occasion: 'Everyday', style: 'Relaxed', description: 'A bright cardigan with simple dark layers.', image: '/uploads/img_8442.jpg' },
  { name: 'A softer evening', occasion: 'Evening', style: 'Modern classic', description: 'A navy knit and a long skirt for dinner plans.', image: '/uploads/img_8447.jpg' },
  { name: 'A green touch for fall', occasion: 'Everyday', style: 'Relaxed', description: 'An easy blue layer with an olive skirt.', image: '/uploads/img_8446.jpg' }
];
const photoCartStorageKey = 'stylemate-photo-cart';
function readPhotoCart() {
  try {
    const rows = JSON.parse(localStorage.getItem(photoCartStorageKey) || '[]');
    return Array.isArray(rows) ? rows.filter(row => Number.isInteger(Number(row.id)) && closetPieces[Number(row.id)]).map(row => ({ id: Number(row.id), quantity: Math.max(1, Math.floor(Number(row.quantity) || 1)) })) : [];
  } catch { return []; }
}
function savePhotoCart(rows) {
  state.photoCart = rows;
  localStorage.setItem(photoCartStorageKey, JSON.stringify(rows));
}
function photoCartCount() { return state.photoCart.reduce((count, item) => count + item.quantity, 0); }
state.photoCart = readPhotoCart();

const isLocalImage = url => /^\/uploads\/[A-Za-z0-9_.-]+\.(?:jpe?g|png|webp|avif)$/i.test(String(url || ''));

async function api(path, options = {}) {
  const init = { method: options.method || 'GET', credentials: 'same-origin', headers: {} };
  if (options.body instanceof FormData) init.body = options.body;
  else if (options.body !== undefined) {
    init.headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(options.body);
  }
  const response = await fetch('/api' + path, init);
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(result.error || 'Something went wrong.');
    error.status = response.status;
    throw error;
  }
  return result;
}

function parseHash() {
  const raw = (location.hash || '#home').slice(1);
  const [path, queryString = ''] = raw.split('?');
  return { parts: path.split('/').filter(Boolean), query: new URLSearchParams(queryString) };
}

function go(path) {
  if (path[0] !== '#') path = '#' + path;
  if (location.hash === path) render();
  else location.hash = path;
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function setToast(message) {
  state.toast = message;
  const node = document.getElementById('toast');
  if (node) {
    node.textContent = message;
    node.classList.add('show');
    window.clearTimeout(setToast.timer);
    setToast.timer = window.setTimeout(() => {
      node.classList.remove('show');
      state.toast = '';
    }, 2600);
  }
}

function image(url, alt, className = '', options = '') {
  if (!isLocalImage(url)) return '<div class="' + esc(className) + ' image-placeholder" role="img" aria-label="' + esc(alt || 'Photo coming soon') + '"><span>Photo coming soon</span></div>';
  return '<img class="' + esc(className) + '" src="' + esc(url) + '" alt="' + esc(alt) + '" loading="lazy" ' + options + '>';
}

function navLink(label, route, active) {
  return '<a class="nav-link ' + (active ? 'is-active' : '') + '" href="#' + route + '" data-route="' + route + '">' + label + '</a>';
}

function header(current) {
  const user = state.user;
  const accountLink = user
    ? '<a class="icon-link account-link" href="#profile" data-route="profile"><span class="user-avatar">' + esc(user.name.slice(0, 1).toUpperCase()) + '</span><span class="account-name">' + esc(user.name.split(' ')[0]) + '</span></a>'
    : '<a class="icon-link account-link" href="#login" data-route="login" aria-label="Sign in"><span class="icon">♙</span><span class="account-name">Sign in</span></a>';
  const core = [['Home','home'],['Shop','shop'],['My Closet','wardrobe'],['Outfit Picks','stylist'],['Style Feed','feed']];
  return '<div class="announcement">A little more considered. A lot more you.</div>' +
    '<header class="site-header"><div class="header-inner wrap">' +
    '<button class="mobile-menu icon-button" data-action="mobile-menu" aria-label="Open menu">☰</button>' +
    '<a class="wordmark" href="#home" data-route="home" aria-label="StyleMate home"><span class="brand-mark">S</span><span>style<span class="wordmark-light">mate</span></span></a>' +
    '<nav class="main-nav" aria-label="Main navigation">' +
    core.map(([label, route]) => navLink(label, route, current === route || (route === 'stylist' && current === 'look'))).join('') +
    (user && user.role === 'admin' ? navLink('Admin', 'admin', current === 'admin') : '') +
    '</nav>' +
    '<div class="header-actions"><button class="icon-button search-button" data-action="open-search" aria-label="Search">⌕</button>' +
    '<a class="icon-button saved-link" href="#favorites" data-route="favorites" aria-label="Saved pieces">♡</a>' + accountLink +
    '<a class="bag-link" href="#cart" data-route="cart"><span>Bag</span><span class="bag-count">' + Number(state.cart.count || 0) + photoCartCount() + '</span></a></div>' +
    '</div></header><div class="mobile-nav" id="mobile-nav">' +
    core.map(([label, route]) => navLink(label, route, current === route)).join('') +
    (user ? navLink('My orders', 'orders', current === 'orders') : '') +
    '</div>';
}

function footer() {
  return '<footer class="site-footer"><div class="wrap footer-grid"><div><a class="wordmark footer-wordmark" href="#home" data-route="home"><span class="brand-mark">S</span><span>style<span class="wordmark-light">mate</span></span></a><p>Find your feel-good fit.<br>Thoughtful pieces, styled your way.</p></div>' +
    '<div><strong>Explore</strong><a href="#shop" data-route="shop">Shop all</a><a href="#inspiration" data-route="inspiration">Outfit ideas</a><a href="#stylist" data-route="stylist">Your stylist</a></div>' +
    '<div><strong>Your StyleMate</strong><a href="#wardrobe" data-route="wardrobe">My wardrobe</a><a href="#favorites" data-route="favorites">Saved pieces</a><a href="#orders" data-route="orders">Orders</a></div>' +
    '<div class="newsletter"><strong>A note from us</strong><p>New edits, styling notes and pieces we think you will love.</p><form data-form="newsletter"><label class="sr-only" for="newsletter-email">Email address</label><input id="newsletter-email" name="email" type="email" placeholder="Your email address" required><button aria-label="Subscribe">→</button></form><small>Demo signup only. No emails are sent.</small></div></div>' +
    '<div class="wrap footer-bottom"><span>© 2026 StyleMate</span><span>Thoughtfully made for your everyday.</span><a href="#profile" data-route="profile">Account & support</a></div></footer>';
}

function shell(current, title = '') {
  app.innerHTML = header(current) + '<main class="page-main" id="page-main" aria-label="' + esc(title || current) + '"><div class="page-loading">A moment…</div></main>' + footer() +
    '<div id="toast" class="toast" role="status" aria-live="polite">' + esc(state.toast) + '</div>';
}

function sectionHeading(eyebrow, title, description = '', link = '') {
  return '<div class="section-heading"><div><p class="eyebrow">' + eyebrow + '</p><h2>' + title + '</h2>' + (description ? '<p class="section-copy">' + description + '</p>' : '') + '</div>' + link + '</div>';
}

function productCard(product, savedIds = []) {
  const saved = savedIds.includes(Number(product.id));
  return '<article class="product-card">' +
    '<a class="product-image-link" href="#product/' + product.id + '" data-route="product/' + product.id + '">' +
    image(product.image_url, product.name, 'product-image') +
    (product.compare_at_price ? '<span class="product-badge">A good find</span>' : '') +
    '</a><button class="save-button ' + (saved ? 'is-saved' : '') + '" data-action="favorite-product" data-id="' + product.id + '" aria-label="' + (saved ? 'Remove from saved pieces' : 'Save piece') + '">' + (saved ? '♥' : '♡') + '</button>' +
    '<div class="product-info"><div class="product-meta"><span>' + esc(product.category_name || product.style || 'StyleMate edit') + '</span><span>' + esc((product.colors || []).slice(0, 2).join(' · ')) + '</span></div>' +
    '<a href="#product/' + product.id + '" data-route="product/' + product.id + '" class="product-name">' + esc(product.name) + '</a>' +
    '<div class="product-price">' + money(product.price) + (product.compare_at_price ? '<del>' + money(product.compare_at_price) + '</del>' : '') + '</div></div></article>';
}

function outfitCard(outfit) {
  return '<article class="look-card"><a href="#look/' + outfit.id + '" data-route="look/' + outfit.id + '" class="look-photo">' +
    image(outfit.cover_image, outfit.name, '') + '<span class="look-arrow">↗</span></a><div class="look-copy"><div class="product-meta"><span>' + esc(outfit.occasion) + '</span><span>' + esc(outfit.style) + '</span></div>' +
    '<a href="#look/' + outfit.id + '" data-route="look/' + outfit.id + '" class="look-title">' + esc(outfit.name) + '</a><p>' + esc(outfit.description) + '</p>' +
    '<button class="text-button" data-action="favorite-outfit" data-id="' + outfit.id + '">♡ Save this look</button></div></article>';
}

function starterLookCard(look) {
  return '<article class="look-card"><div class="look-photo">' + image(look.image, look.name, '') + '</div><div class="look-copy"><div class="product-meta"><span>' + esc(look.occasion) + '</span><span>' + esc(look.style) + '</span></div><strong class="look-title">' + esc(look.name) + '</strong><p>' + esc(look.description) + '</p></div></article>';
}

function productGrid(products, savedIds = []) {
  const pictured = products.filter(p => isLocalImage(p.image_url));
  if (!pictured.length) return '<div class="empty-state"><span class="empty-mark">○</span><h3>No photographed pieces here yet.</h3><p>We will add more when their photos are ready.</p><button class="button button-outline" data-action="clear-filters">Clear filters</button></div>';
  return '<div class="product-grid">' + pictured.map(p => productCard(p, savedIds)).join('') + '</div>';
}

function photoProductGrid(products) {
  if (!products.length) return '<div class="empty-state"><span class="empty-mark">○</span><h3>No pieces match those filters.</h3><p>Try another search or clear the filters.</p><button class="button button-outline" data-action="clear-filters">Clear filters</button></div>';
  return '<div class="product-grid">' + products.map(({ item, index }) => '<article class="product-card"><div class="product-image-link">' + image(item.image, item.name, 'product-image') + '</div><div class="product-info"><div class="product-meta"><span>' + esc(item.category.split(' · ')[0]) + '</span></div><strong class="product-name">' + esc(item.name) + '</strong><div class="product-price">' + money(item.price) + '</div><button class="button button-outline button-wide" data-action="add-photo-to-bag" data-id="' + index + '">Add to bag</button></div></article>').join('') + '</div>';
}

function slugifyCategory(value) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

async function homePage() {
  const { outfits } = await api('/outfits').catch(() => ({ outfits: [] }));
  const picks = outfits.slice(0, 3);
  const today = picks[0];
  const greeting = state.user ? 'Welcome back, ' + esc(state.user.name.split(' ')[0]) + '.' : 'A little inspiration for today.';
  return '<section class="dashboard-intro wrap"><div><p class="eyebrow">Your StyleMate</p><h1>' + greeting + '</h1><p>Make getting dressed feel a little easier.</p></div><a class="button button-clay" href="#stylist" data-route="stylist">Plan an outfit <span>↗</span></a></section>' +
    '<section class="wrap home-dashboard"><div class="today-feature">' + image('/uploads/img_8445.jpg', 'A black jacket with a green scarf', '') + '<div class="today-overlay"><p class="eyebrow">Outfit of the day</p><h2>' + esc(today ? today.name : 'Easy layers, made yours.') + '</h2><p>' + esc(today ? today.description : 'A relaxed combination for the plans you already have.') + '</p><a class="button button-light" href="' + (today ? '#look/' + today.id : '#stylist') + '" data-route="' + (today ? 'look/' + today.id : 'stylist') + '">See the look ↗</a></div></div>' +
    '<aside class="today-pick"><div><p class="eyebrow">Today’s pick</p><h2>Start with what you love.</h2><p>Choose a few wardrobe pieces and StyleMate will help you find a combination for your day.</p></div><a class="pick-link" href="#wardrobe" data-route="wardrobe">Open my closet <span>↗</span></a><a class="pick-link" href="#stylist" data-route="stylist">Get outfit picks <span>↗</span></a></aside></section>' +
    '<section class="wrap home-lower"><div class="home-subsection"><div class="section-heading"><div><p class="eyebrow">Recently added</p><h2>Your closet, at a glance</h2></div><a class="text-link" href="#wardrobe" data-route="wardrobe">Open My Closet ↗</a></div>' +
    '<div class="recent-piece-grid">' + closetPieces.slice(0, 4).map(item => '<a class="recent-piece" href="#wardrobe" data-route="wardrobe">' + image(item.image, item.name, '') + '<span><strong>' + esc(item.name) + '</strong><small>' + esc(item.category) + '</small></span></a>').join('') + '</div></div>' +
    '<div class="home-subsection"><div class="section-heading"><div><p class="eyebrow">Outfit ideas</p><h2>Popular style notes</h2></div><a class="text-link" href="#feed" data-route="feed">Open Style Feed ↗</a></div><div class="home-style-preview">' + starterLooks.slice(0, 3).map(look => '<a href="#feed" data-route="feed">' + image(look.image, look.name, '') + '<strong>' + esc(look.name) + '</strong></a>').join('') + '</div></div></section>';
}

async function shopPage(query) {
  if (query.has('category')) state.filters.category = query.get('category');
  const categories = [...new Set(closetPieces.map(item => item.category.split(' · ')[0]))].map(name => ({ name, slug: slugifyCategory(name) }));
  state.categories = categories;
  const search = state.filters.q.trim().toLowerCase();
  const category = state.filters.category;
  let products = closetPieces.map((item, index) => ({ item, index })).filter(({ item }) => {
    const matchesSearch = !search || (item.name + ' ' + item.category).toLowerCase().includes(search);
    const matchesCategory = !category || slugifyCategory(item.category.split(' · ')[0]) === category;
    const matchesMin = !state.filters.minPrice || item.price >= Number(state.filters.minPrice);
    const matchesMax = !state.filters.maxPrice || item.price <= Number(state.filters.maxPrice);
    return matchesSearch && matchesCategory && matchesMin && matchesMax;
  });
  if (state.filters.sort === 'price-low') products.sort((a, b) => a.item.price - b.item.price);
  else if (state.filters.sort === 'price-high') products.sort((a, b) => b.item.price - a.item.price);
  else if (state.filters.sort === 'name') products.sort((a, b) => a.item.name.localeCompare(b.item.name));
  else if (state.filters.sort === 'newest') products.reverse();
  return '<section class="page-intro wrap"><div><p class="eyebrow">The StyleMate shop</p><h1>Find your <em>feel-good fit.</em></h1><p>Pieces with a point of view. Easy to wear, even easier to make your own.</p></div><div class="page-intro-note"><span>01 — ' + String(closetPieces.length).padStart(2, '0') + '</span><small>THE COLLECTION<br>MADE FOR REAL LIFE</small></div></section>' +
    '<section class="wrap shop-layout"><aside class="shop-aside"><div class="aside-title"><span>Refine your edit</span><button class="text-button" data-action="clear-filters">Clear</button></div>' +
    '<form id="filter-form" class="filter-form" data-form="filters"><label class="filter-label">Search<input name="q" value="' + esc(state.filters.q) + '" placeholder="A piece, a colour…" type="search"></label>' +
    '<label class="filter-label">Category<select name="category"><option value="">Everything</option>' + categories.map(c => '<option value="' + esc(c.slug) + '" ' + (state.filters.category === c.slug ? 'selected' : '') + '>' + esc(c.name) + '</option>').join('') + '</select></label>' +
    '<div class="price-filter"><span class="filter-label">Price, USD</span><div><input name="minPrice" type="number" min="0" placeholder="Min" value="' + esc(state.filters.minPrice) + '"><span>to</span><input name="maxPrice" type="number" min="0" placeholder="Max" value="' + esc(state.filters.maxPrice) + '"></div></div>' +
    '<label class="filter-label">Sort by<select name="sort"><option value="featured">Our edit</option><option value="newest" ' + (state.filters.sort === 'newest' ? 'selected' : '') + '>Just in</option><option value="price-low" ' + (state.filters.sort === 'price-low' ? 'selected' : '') + '>Price: low to high</option><option value="price-high" ' + (state.filters.sort === 'price-high' ? 'selected' : '') + '>Price: high to low</option><option value="name" ' + (state.filters.sort === 'name' ? 'selected' : '') + '>Name</option></select></label>' +
    '<button class="button button-dark filter-submit">Show ' + products.length + ' pieces</button><p class="filter-help">Sample prices. No size or stock options.</p></form></aside>' +
    '<div class="shop-results"><div class="results-top"><span>' + products.length + ' pieces to love</span><span class="results-note">Curated for everyday living</span></div>' + photoProductGrid(products) + '</div></section>';
}

async function productPage(id) {
  const { product } = await api('/products/' + encodeURIComponent(id));
  const related = await api('/products?category=' + encodeURIComponent(product.category_slug) + '&limit=8');
  const relatedProducts = related.products.filter(p => Number(p.id) !== Number(product.id)).slice(0, 4);
  return '<section class="wrap breadcrumb"><a href="#shop" data-route="shop">Shop</a><span>/</span><span>' + esc(product.category_name) + '</span><span>/</span><span>' + esc(product.name) + '</span></section>' +
    '<section class="wrap product-detail"><div class="detail-gallery">' + image(product.image_url, product.name, 'detail-image') + '<span class="image-note">STYLEMATE EDIT — 01</span></div>' +
    '<div class="detail-copy"><p class="eyebrow">' + esc(product.category_name) + ' / ' + esc(product.style) + '</p><h1>' + esc(product.name) + '</h1><div class="detail-price">' + money(product.price) + (product.compare_at_price ? '<del>' + money(product.compare_at_price) + '</del>' : '') + '</div>' +
    '<p class="detail-description">' + esc(product.description) + '</p><div class="detail-colors"><strong>Color</strong><span>' + esc((product.colors || []).join(' · ')) + '</span></div>' +
    '<form data-form="add-cart" data-product-id="' + product.id + '" class="detail-form"><label class="field-label" for="product-size">Choose your size <a href="#profile" data-route="profile">Size guide</a></label><div class="size-options" id="size-options">' + (product.sizes || []).map((size, i) => '<label><input type="radio" name="size" value="' + esc(size) + '" ' + (i === 0 ? 'checked' : '') + '><span>' + esc(size) + '</span></label>').join('') + '</div><button class="button button-dark button-wide" type="submit">Add to bag <span>↗</span></button></form>' +
    '<p class="stock-note">' + (product.stock > 0 ? '✳ Ready to make it yours' : 'Currently out of stock') + '</p><div class="detail-accordions"><details open><summary>Fit & feel</summary><p>Thoughtful proportions, comfortable fabrics and a fit designed for real days. Need help choosing? Ask your StyleMate.</p></details><details><summary>Shipping & returns</summary><p>Complimentary shipping on orders over $100. This demo checkout records an order but does not process a payment.</p></details><details><summary>Care</summary><p>Follow the care label to help your piece stay in rotation for a long time.</p></details></div><button class="text-button detail-save" data-action="favorite-product" data-id="' + product.id + '">♡ Save to my favourites</button></div></section>' +
    '<section class="section-block related-section"><div class="wrap">' + sectionHeading('Pair it your way', 'A few things that go with it', '', '<a href="#shop?category=' + encodeURIComponent(product.category_slug) + '" data-route="shop?category=' + encodeURIComponent(product.category_slug) + '" class="text-link">See all ↗</a>') + productGrid(relatedProducts) + '</div></section>';
}

async function inspirationPage() {
  const { outfits } = await api('/outfits');
  return '<section class="page-intro look-intro wrap"><div><p class="eyebrow">Outfit notes, not rules</p><h1>Ideas for the<br><em>days you actually have.</em></h1><p>Little combinations to help you see your wardrobe differently.</p></div><div class="inspiration-note">A good outfit is one you<br>still feel like yourself in.</div></section>' +
    '<section class="wrap inspiration-grid">' + outfits.map(outfitCard).join('') + '</section>' +
    '<section class="wrap inspiration-cta"><div><p class="eyebrow">Make it your own</p><h2>Want a look made around you?</h2><p>Tell us what you like, where you are going and what is already in your wardrobe.</p></div><a href="#stylist" data-route="stylist" class="button button-dark">Get a styling edit ↗</a></section>';
}

async function feedPage() {
  const { outfits } = await api('/outfits').catch(() => ({ outfits: [] }));
  const stories = outfits.slice(0, 3);
  const sampleStories = starterLooks.slice(0, 3).map((look, index) => '<article class="feed-card"><div class="feed-card-head"><span class="feed-avatar">S</span><div><strong>StyleMate Lookbook</strong><small>' + esc(look.occasion) + ' · ' + esc(look.style) + '</small></div></div><div class="feed-photo">' + image(look.image, look.name, '') + '</div><div class="feed-actions"><button class="feed-action" type="button" disabled>♡ <span>Like</span></button><button class="feed-action" type="button" disabled>▢ <span>Comment</span></button><span class="feed-action">' + (index + 1) + ' / 3</span></div><div class="feed-caption"><strong>' + esc(look.name) + '</strong><p>' + esc(look.description) + '</p></div></article>').join('');
  return '<section class="page-intro simple-intro wrap"><div><p class="eyebrow">Outfit inspiration</p><h1>Style <em>Feed.</em></h1><p>Browse outfit ideas from the StyleMate lookbook and save ones you love.</p></div><a class="button button-clay" href="#favorites" data-route="favorites">Saved looks ↗</a></section>' +
    '<section class="wrap feed-layout"><main><div class="feed-tabs"><button class="feed-tab is-active" type="button">Popular</button><button class="feed-tab" type="button" disabled title="Community posts are not connected">Latest</button><button class="feed-tab" type="button" disabled title="Following is not connected">Following</button></div>' +
    (stories.length ? stories.map((outfit) => '<article class="feed-card"><div class="feed-card-head"><span class="feed-avatar">S</span><div><strong>StyleMate Lookbook</strong><small>' + esc(outfit.occasion) + ' · ' + esc(outfit.style) + '</small></div></div><a href="#look/' + outfit.id + '" data-route="look/' + outfit.id + '" class="feed-photo">' + image(outfit.cover_image, outfit.name, '') + '</a><div class="feed-actions"><button class="feed-action" type="button" disabled title="Community likes are not connected">♡ <span>Like</span></button><button class="feed-action" type="button" disabled title="Community comments are not connected">▢ <span>Comment</span></button><button class="feed-action feed-save" data-action="favorite-outfit" data-id="' + outfit.id + '" type="button">♧ <span>Save</span></button></div><div class="feed-caption"><strong>' + esc(outfit.name) + '</strong><p>' + esc(outfit.description) + '</p><a href="#look/' + outfit.id + '" data-route="look/' + outfit.id + '" class="text-link">View outfit ↗</a></div></article>').join('') : sampleStories) +
    '</main><aside class="feed-aside"><section class="feed-side-card"><p class="eyebrow">Style notes</p><h2>Browse a mood</h2><a href="#stylist" data-route="stylist">Everyday layers</a><a href="#stylist" data-route="stylist">Soft tailoring</a><a href="#stylist" data-route="stylist">Closet refresh</a><a href="#stylist" data-route="stylist">Wear it again</a></section><section class="feed-side-card feed-prompt"><p class="eyebrow">Start with what you own</p><h2>Build your closet.</h2><p>Add your favorite pieces, then use Outfit Picks to get ideas for your day.</p><a class="text-link" href="#wardrobe" data-route="wardrobe">Go to My Closet ↗</a></section></aside></section>';
}

async function lookPage(id) {
  const { outfit } = await api('/outfits/' + encodeURIComponent(id));
  return '<section class="wrap breadcrumb"><a href="#inspiration" data-route="inspiration">Outfit ideas</a><span>/</span><span>' + esc(outfit.occasion) + '</span></section>' +
    '<section class="wrap look-detail"><div class="look-detail-image">' + image(outfit.cover_image, outfit.name, '') + '<span class="image-note">THE STYLEMATE LOOKBOOK</span></div><div class="look-detail-copy"><p class="eyebrow">' + esc(outfit.occasion) + ' / ' + esc(outfit.style) + '</p><h1>' + esc(outfit.name) + '</h1><p class="detail-description">' + esc(outfit.description) + '</p><button class="button button-outline" data-action="favorite-outfit" data-id="' + outfit.id + '">♡ Save this look</button><h3>Pieces in this look</h3><p>Shop the pieces below or make the idea your own.</p>' + productGrid(outfit.products || []) + '</div></section>';
}

async function cartPage() {
  const photoItems = state.photoCart.map(row => Object.assign({}, closetPieces[row.id], { id: row.id, quantity: row.quantity }));
  let accountCart = { items: [], subtotal: 0, shippingFee: 0, total: 0 };
  if (state.user) {
    try { accountCart = await api('/cart'); }
    catch (error) { if (!photoItems.length) throw error; }
    state.cart = Object.assign(accountCart, { count: accountCart.items.reduce((n, item) => n + Number(item.quantity), 0) });
  } else if (!photoItems.length) {
    return authPrompt('Your bag is waiting.', 'Sign in to keep your bag and finish checking out.', 'cart');
  }
  const serverItems = accountCart.items || [];
  const photoSubtotal = photoItems.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const subtotal = Number(accountCart.subtotal || 0) + photoSubtotal;
  const shippingFee = photoItems.length ? 0 : Number(accountCart.shippingFee || 0);
  const total = subtotal + shippingFee;
  const serverRows = serverItems.map(item => '<div class="cart-row">' + image(item.image_url, item.name, 'cart-image') + '<div class="cart-item-copy"><a href="#product/' + item.product_id + '" data-route="product/' + item.product_id + '" class="product-name">' + esc(item.name) + '</a><span>Size ' + esc(item.size) + ' · ' + money(item.price) + '</span><form data-form="cart-update" data-id="' + item.id + '" class="quantity-form"><button type="button" data-action="quantity" data-id="' + item.id + '" data-delta="-1" aria-label="Decrease quantity">−</button><input name="quantity" aria-label="Quantity" type="number" min="1" max="10" value="' + item.quantity + '"><button type="button" data-action="quantity" data-id="' + item.id + '" data-delta="1" aria-label="Increase quantity">+</button><button type="submit" class="sr-only">Update</button></form></div><strong class="cart-line-total">' + money(item.price * item.quantity) + '</strong><button class="remove-button" data-action="remove-cart" data-id="' + item.id + '" aria-label="Remove ' + esc(item.name) + '">×</button></div>').join('');
  const photoRows = photoItems.map(item => '<div class="cart-row">' + image(item.image, item.name, 'cart-image') + '<div class="cart-item-copy"><strong class="product-name">' + esc(item.name) + '</strong><span>' + esc(item.category) + ' · ' + money(item.price) + '</span><span>Quantity ' + item.quantity + '</span></div><strong class="cart-line-total">' + money(item.price * item.quantity) + '</strong><button class="remove-button" data-action="remove-photo-from-bag" data-id="' + item.id + '" aria-label="Remove ' + esc(item.name) + '">×</button></div>').join('');
  const hasItems = serverItems.length + photoItems.length > 0;
  const rows = hasItems ? '<div class="cart-table-head"><span>Piece</span><span>Subtotal</span></div>' + serverRows + photoRows : '<div class="empty-state"><span class="empty-mark">♡</span><h3>Your bag is taking a little breather.</h3><p>Find a piece you love and bring it along.</p><a href="#shop" data-route="shop" class="button button-dark">Explore the shop ↗</a></div>';
  const checkoutAction = photoItems.length ? '<p class="summary-note">These photo products are for bag selection only; checkout is not connected.</p>' : '<a href="#checkout" data-route="checkout" class="button button-dark button-wide">Continue to checkout ↗</a>';
  return '<section class="page-intro simple-intro wrap"><div><p class="eyebrow">Your picks, together</p><h1>Your <em>shopping bag.</em></h1><p>Good choices, all in one place.</p></div></section><section class="wrap cart-layout"><div class="cart-items">' + rows + '</div>' +
    (hasItems ? '<aside class="order-summary"><p class="eyebrow">A little total</p><h2>Order summary</h2><div class="summary-line"><span>Subtotal</span><span>' + money(subtotal) + '</span></div><div class="summary-line"><span>Shipping</span><span>' + (photoItems.length ? 'Not set' : shippingFee ? money(shippingFee) : 'On us') + '</span></div><p class="summary-note">' + (photoItems.length ? 'Sample prices.' : subtotal >= 100 ? 'Complimentary shipping is yours.' : 'Free shipping on orders over $100.') + '</p><div class="summary-total"><span>Total</span><strong>' + money(total) + '</strong></div>' + checkoutAction + (photoItems.length ? '' : '<a href="#shop" data-route="shop" class="continue-link">Keep looking around</a>') + '</aside>' : '') + '</section>';
}

function authPrompt(title, description, next) {
  return '<section class="wrap auth-prompt"><span class="empty-mark">S</span><p class="eyebrow">Your StyleMate account</p><h1>' + title + '</h1><p>' + description + '</p><div class="auth-prompt-actions"><button class="button button-dark" data-action="login-next" data-next="' + esc(next) + '">Sign in ↗</button><a class="button button-outline" href="#register" data-route="register">Create an account</a></div></section>';
}

async function checkoutPage() {
  if (!state.user) return authPrompt('Your bag is waiting.', 'Sign in or create an account before entering your delivery details.', 'checkout');
  const cart = await api('/cart');
  state.cart = Object.assign(cart, { count: cart.items.reduce((n, item) => n + Number(item.quantity), 0) });
  if (!cart.items.length) return '<section class="wrap auth-prompt"><p class="eyebrow">A little pause</p><h1>Your bag is empty.</h1><p>Bring a few favourites together before checkout.</p><a href="#shop" data-route="shop" class="button button-dark">Shop the edit ↗</a></section>';
  return '<section class="page-intro simple-intro wrap"><div><p class="eyebrow">Nearly yours</p><h1>Make it <em>official.</em></h1><p>Delivery details next. Payment is a demo placeholder for this project.</p></div></section>' +
    '<section class="wrap checkout-layout"><form data-form="checkout" class="checkout-form"><div class="form-section"><p class="eyebrow">01 — Delivery details</p><h2>Where should we send it?</h2><div class="form-two"><label>Full name<input name="customerName" value="' + esc(state.user.name) + '" required></label><label>Email address<input type="email" value="' + esc(state.user.email) + '" disabled></label></div><label>Phone number<input name="phone" type="tel" required placeholder="+1 555 000 0000"></label><label>Street address<input name="addressLine" required placeholder="House number and street"></label><div class="form-three"><label>City<input name="city" required></label><label>State / region<input name="region"></label><label>ZIP / postal code<input name="postalCode"></label></div></div>' +
    '<div class="form-section"><p class="eyebrow">02 — Payment</p><h2>Choose how to pay.</h2><label class="radio-choice"><input type="radio" name="paymentMethod" value="demo" checked><span><strong>Demo checkout</strong><small>Creates an order record. No charge is made.</small></span></label><label class="radio-choice"><input type="radio" name="paymentMethod" value="cash_on_delivery"><span><strong>Cash on delivery</strong><small>Demo selection only. No courier is connected.</small></span></label><p class="form-error" id="checkout-error"></p><button class="button button-dark button-wide" type="submit">Place demo order · ' + money(cart.total) + ' ↗</button></div></form>' +
    '<aside class="order-summary checkout-summary"><p class="eyebrow">Your edit</p><h2>In your bag</h2>' + cart.items.map(item => '<div class="checkout-item">' + image(item.image_url, item.name, '') + '<div><strong>' + esc(item.name) + '</strong><small>Size ' + esc(item.size) + ' · Qty ' + item.quantity + '</small></div><span>' + money(item.price * item.quantity) + '</span></div>').join('') +
    '<div class="summary-line"><span>Subtotal</span><span>' + money(cart.subtotal) + '</span></div><div class="summary-line"><span>Shipping</span><span>' + (cart.shippingFee ? money(cart.shippingFee) : 'On us') + '</span></div><div class="summary-total"><span>Total</span><strong>' + money(cart.total) + '</strong></div></aside></section>';
}

function authPage(mode, query) {
  const isRegister = mode === 'register';
  const next = query.get('next') || state.returnTo || 'profile';
  const other = isRegister ? '<span>Already one of us?</span><a href="#login?next=' + encodeURIComponent(next) + '" data-route="login?next=' + encodeURIComponent(next) + '">Sign in</a>' : '<span>New to StyleMate?</span><a href="#register?next=' + encodeURIComponent(next) + '" data-route="register?next=' + encodeURIComponent(next) + '">Create your account</a>';
  return '<section class="auth-layout"><div class="auth-image">' + image('/uploads/img_8448.jpg', 'A grey knit with wide-leg trousers', '') + '<div><p class="eyebrow">Your style, your story</p><h2>Getting dressed<br>can feel <em>good again.</em></h2></div></div><div class="auth-panel"><a href="#home" data-route="home" class="back-link">← Back to StyleMate</a><div class="auth-form-wrap"><p class="eyebrow">' + (isRegister ? 'Make it yours' : 'Welcome back') + '</p><h1>' + (isRegister ? 'Let’s start with you.' : 'Good to see you.') + '</h1><p>' + (isRegister ? 'Create an account to save looks, build your wardrobe and keep your favourites close.' : 'Sign in to pick up right where your style left off.') + '</p>' +
    '<form data-form="' + (isRegister ? 'register' : 'login') + '" data-next="' + esc(next) + '" class="auth-form">' +
    (isRegister ? '<label>Your name<input name="name" autocomplete="name" required minlength="2" placeholder="How should we call you?"></label>' : '') +
    '<label>Email address<input name="email" type="email" autocomplete="email" required placeholder="you@example.com"></label><label>Password<input name="password" type="password" autocomplete="' + (isRegister ? 'new-password' : 'current-password') + '" minlength="' + (isRegister ? '10' : '1') + '" required placeholder="' + (isRegister ? 'At least 10 characters' : 'Your password') + '"></label>' +
    '<p class="form-error" id="auth-error"></p><button class="button button-dark button-wide" type="submit">' + (isRegister ? 'Create my account ↗' : 'Sign in ↗') + '</button></form><div class="auth-switch">' + other + '</div>' +
    (isRegister ? '<p class="legal-note">By joining, you agree to use this local project demo responsibly. No marketing email is sent.</p>' : '') + '</div></div></section>';
}

async function stylistPage() {
  return '<section class="page-intro simple-intro wrap"><div><p class="eyebrow">Made for your day</p><h1>Outfit <em>Picks.</em></h1><p>Tell us what the day looks like. We’ll put together a few ideas.</p></div></section>' +
    '<section class="wrap stylist-workspace"><form data-form="stylist" class="stylist-form"><p class="eyebrow">Your preferences</p><h2>What are you dressing for?</h2><div class="stylist-step"><span>01</span><div><label for="occasion">Occasion</label><select id="occasion" name="occasion"><option>Everyday</option><option>Work</option><option>Weekend</option><option>Evening</option><option>Travel</option><option>Summer</option></select></div></div>' +
    '<div class="stylist-step"><span>02</span><div><label for="weather">Weather</label><select id="weather" name="weather"><option value="Any weather">Any weather</option><option>Warm</option><option>Cool</option><option>Rainy</option><option>Cold</option></select></div></div>' +
    '<div class="stylist-step"><span>03</span><div><label for="style">Your style</label><select id="style" name="style"><option>Modern classic</option><option>Minimal</option><option>Casual</option><option>Tailored</option><option>Relaxed</option><option>Evening</option></select></div></div>' +
    '<div class="stylist-step"><span>04</span><div><label for="color">Colors you like</label><input id="color" name="color" placeholder="Olive, blue, or any color"></div></div>' +
    '<button class="button button-clay button-wide" type="submit">Find my outfit picks ↗</button><p class="stylist-disclaimer">Recommendations use the StyleMate outfit collection and your selections.</p></form>' +
    '<div class="stylist-result" id="stylist-result">' + (state.lastRecommendations ? recommendationMarkup(state.lastRecommendations) : '<div class="recommendation-heading"><p class="eyebrow">A few ideas to get you started</p><h2>Outfit inspiration for today.</h2></div><div class="recommendation-looks">' + starterLooks.slice(0, 3).map(starterLookCard).join('') + '</div>') + '</div></section>' +
    '<section class="wrap stylist-bottom"><p class="eyebrow">Your real life is the inspiration</p><h2>Start with the clothes you already own.</h2><p>Add a few pieces to your wardrobe and keep everything in one place.</p><a href="#wardrobe" data-route="wardrobe" class="text-link">Build my wardrobe ↗</a></section>';
}

function recommendationMarkup(result) {
  const occasion = result.occasion || 'Everyday';
  const localLooks = starterLooks.filter(look => look.occasion.toLowerCase() === occasion.toLowerCase());
  const fallbackLooks = (localLooks.length ? localLooks : starterLooks).slice(0, 3);
  const looks = result.outfits?.length
    ? '<div class="recommendation-looks">' + result.outfits.slice(0, 3).map(outfitCard).join('') + '</div>'
    : '<div class="recommendation-looks">' + fallbackLooks.map(starterLookCard).join('') + '</div>';
  return '<div class="recommendation-heading"><p class="eyebrow">Picked for you</p><h2>Outfit ideas for <em>' + esc(occasion.toLowerCase()) + '.</em></h2><p>' + esc(result.note || 'A few starter ideas from the StyleMate photo lookbook.') + '</p></div>' + looks +
    (result.products && result.products.length ? '<h3>Pieces used in these looks</h3>' + productGrid(result.products.slice(0, 3)) : '');
}

async function wardrobePage() {
  const intro = '<section class="page-intro simple-intro wrap"><div><p class="eyebrow">Your pieces, in one place</p><h1>My <em>Closet.</em></h1><p>Choose a photo product below, or sign in to manage your personal wardrobe.</p></div></section>';
  const samples = '<section class="wrap closet-samples"><div class="section-heading"><div><p class="eyebrow">StyleMate photo products</p><h2>Pick a piece</h2><p class="section-copy">Choose a photo and add it to your bag. Prices are samples.</p></div><span class="wardrobe-count">' + closetPieces.length + '<small>PRODUCTS</small></span></div><div class="wardrobe-grid">' + closetPieces.map((item, index) => '<article class="wardrobe-card">' + image(item.image, item.name, '') + '<div><span class="product-meta">' + esc(item.category) + '</span><strong>' + esc(item.name) + '</strong><span class="photo-product-price">' + money(item.price) + '</span><button class="button button-outline button-wide" data-action="add-photo-to-bag" data-id="' + index + '">Add to bag</button></div></article>').join('') + '</div></section>';
  if (!state.user) return intro + samples + authPrompt('Save pieces to your wardrobe.', 'Sign in to add notes, colors, and seasons to your own closet.', 'wardrobe');
  const { items } = await api('/wardrobe').catch(() => ({ items: [] }));
  return intro + samples + '<section class="wrap personal-wardrobe"><div class="page-intro simple-intro"><div><p class="eyebrow">Your personal wardrobe</p><h2>My saved pieces</h2><p>These are the items you have added to your account.</p></div><span class="wardrobe-count">' + items.length + '<small>PIECES</small></span></div>' +
    '<section class="wrap wardrobe-layout"><aside class="closet-filters"><div class="closet-filter-head"><p class="eyebrow">Filter your closet</p><button class="text-button" data-action="clear-closet-filters">Clear all</button></div><label class="filter-label">Search<input id="closet-search" type="search" placeholder="Search your pieces…"></label><div class="closet-filter-group"><strong>Category</strong>' + ['All pieces','Tops','Bottoms','Outerwear','Shoes','Accessories'].map((c,i)=>'<button class="closet-filter ' + (i===0?'is-active':'') + '" data-closet-filter="category" data-value="' + (i===0?'':c.toLowerCase()) + '">' + c + '</button>').join('') + '</div><div class="closet-filter-group"><strong>Season</strong>' + ['All seasons','Spring','Summer','Fall','Winter'].map((s,i)=>'<button class="closet-filter ' + (i===0?'is-active':'') + '" data-closet-filter="season" data-value="' + (i===0?'':s.toLowerCase()) + '">' + s + '</button>').join('') + '</div><button class="button button-clay button-wide" data-action="show-add-piece">＋ Add a piece</button></aside>' +
    '<div class="wardrobe-content"><div class="closet-toolbar"><span>' + items.length + ' pieces</span><button class="button button-outline" data-action="show-add-piece">＋ Add a piece</button></div><div class="wardrobe-grid">' + (items.length ? items.map(item => '<article class="wardrobe-card" data-category="' + esc(item.category) + '" data-season="' + esc(item.season || '') + '" data-search="' + esc([item.name,item.category,item.color,item.notes].join(' ')).toLowerCase() + '">' + (item.image_url ? image(item.image_url, item.name, '') : '<div class="wardrobe-placeholder"><span>✳</span><small>' + esc(item.category) + '</small></div>') + '<div><span class="product-meta">' + esc(item.category) + (item.color ? ' · ' + esc(item.color) : '') + '</span><strong>' + esc(item.name) + '</strong><small class="closet-season">' + esc(item.season || 'All season') + '</small><button class="text-button" data-action="remove-wardrobe" data-id="' + item.id + '">Remove</button></div></article>').join('') : '<div class="empty-state wardrobe-empty"><span class="empty-mark">✳</span><h3>Your closet starts here.</h3><p>Add a piece you already love and it will appear here.</p><button class="button button-clay" data-action="show-add-piece">Add your first piece ↗</button></div>') + '</div><p class="closet-no-results" hidden>No pieces match those filters.</p></div></section>' +
    '<div class="modal-backdrop" id="add-piece-modal" hidden><section class="add-piece-modal"><button class="modal-close" data-action="hide-add-piece" aria-label="Close">×</button><p class="eyebrow">Add to My Closet</p><h2>A piece you love.</h2><form data-form="wardrobe"><label>Piece name<input name="name" required placeholder="e.g. My favourite blazer"></label><label>Category<select name="category"><option>Tops</option><option>Bottoms</option><option>Outerwear</option><option>Shoes</option><option>Accessories</option></select></label><label>Photo URL<input name="imageUrl" type="text" placeholder="/uploads/photo.jpg"></label><div class="form-two"><label>Color<input name="color" placeholder="Black"></label><label>Season<select name="season"><option>All season</option><option>Spring</option><option>Summer</option><option>Fall</option><option>Winter</option></select></label></div><label>Notes<textarea name="notes" rows="3" placeholder="A note about this piece"></textarea></label><button class="button button-clay button-wide">Add to my closet</button></form></section></div></section>';
}

async function favoritesPage() {
  if (!state.user) return authPrompt('Keep what catches your eye.', 'Sign in to save the pieces and outfit ideas you want to come back to.', 'favorites');
  const favorites = await api('/favorites');
  return '<section class="page-intro simple-intro wrap"><div><p class="eyebrow">A little list of lovely things</p><h1>Saved <em>for later.</em></h1><p>Everything you have been thinking about, all together.</p></div></section>' +
    '<section class="wrap saved-section">' + (favorites.products.length ? '<div class="saved-heading"><h2>Pieces</h2><span>' + favorites.products.length + '</span></div>' + productGrid(favorites.products, favorites.products.map(p => Number(p.id))) : '<div class="empty-state"><span class="empty-mark">♡</span><h3>No saved pieces just yet.</h3><p>Tap the little heart on anything you love.</p><a href="#shop" data-route="shop" class="button button-outline">Browse the shop ↗</a></div>') +
    (favorites.outfits.length ? '<div class="saved-heading"><h2>Outfit ideas</h2><span>' + favorites.outfits.length + '</span></div><div class="look-grid">' + favorites.outfits.map(outfitCard).join('') + '</div>' : '') + '</section>';
}

async function ordersPage() {
  if (!state.user) return authPrompt('Your orders, all together.', 'Sign in to check on an order or revisit the pieces you chose.', 'orders');
  const { orders } = await api('/orders');
  return '<section class="page-intro simple-intro wrap"><div><p class="eyebrow">From your bag to your door</p><h1>My <em>orders.</em></h1><p>All the pieces you have made yours.</p></div></section><section class="wrap orders-section">' +
    (orders.length ? '<div class="orders-list">' + orders.map(order => '<article class="order-card"><div class="order-card-head"><div><p class="eyebrow">' + esc(order.order_number) + '</p><h2>Placed ' + new Date(order.created_at).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }) + '</h2></div><span class="status-pill status-' + esc(order.status) + '">' + esc(order.status) + '</span></div><div class="order-card-foot"><span>' + order.item_count + ' piece' + (order.item_count === 1 ? '' : 's') + '</span><strong>' + money(order.total) + '</strong><a href="#order/' + order.id + '" data-route="order/' + order.id + '" class="text-link">View order ↗</a></div></article>').join('') + '</div>' : '<div class="empty-state"><span class="empty-mark">S</span><h3>No orders here yet.</h3><p>When you find something you love, it will show up here.</p><a class="button button-dark" href="#shop" data-route="shop">Find a favourite ↗</a></div>') + '</section>';
}

async function orderPage(id) {
  if (!state.user) return authPrompt('Your orders are personal.', 'Sign in to view the details of your order.', 'orders');
  const { order } = await api('/orders/' + encodeURIComponent(id));
  return '<section class="wrap breadcrumb"><a href="#orders" data-route="orders">My orders</a><span>/</span><span>' + esc(order.order_number) + '</span></section><section class="wrap order-detail-page"><div class="order-detail-head"><div><p class="eyebrow">Order ' + esc(order.order_number) + '</p><h1>Thank you, ' + esc(order.customer_name.split(' ')[0]) + '.</h1><p>Your order has been recorded. This demo does not connect to a payment gateway or delivery service.</p></div><span class="status-pill status-' + esc(order.status) + '">' + esc(order.status) + '</span></div><div class="order-detail-grid"><div class="order-detail-lines">' + order.items.map(item => '<div class="checkout-item">' + image(item.image_url, item.product_name, '') + '<div><strong>' + esc(item.product_name) + '</strong><small>Size ' + esc(item.size) + ' · Qty ' + item.quantity + '</small></div><span>' + money(item.unit_price * item.quantity) + '</span></div>').join('') + '<div class="summary-line"><span>Subtotal</span><span>' + money(order.subtotal) + '</span></div><div class="summary-line"><span>Shipping</span><span>' + money(order.shipping_fee) + '</span></div><div class="summary-total"><span>Total</span><strong>' + money(order.total) + '</strong></div></div><aside class="order-address"><p class="eyebrow">Delivery details</p><strong>' + esc(order.customer_name) + '</strong><p>' + esc(order.address_line) + '<br>' + esc([order.city, order.region, order.postal_code].filter(Boolean).join(', ')) + '</p><p>' + esc(order.phone) + '</p><span class="payment-note">' + (order.payment_method === 'demo' ? 'Demo payment · no charge processed' : 'Cash on delivery · demo only') + '</span></aside></div><a href="#orders" data-route="orders" class="text-link">← Back to my orders</a></section>';
}

async function profilePage() {
  if (!state.user) return authPrompt('Your style starts with you.', 'Create an account to shape your profile and keep your wardrobe close.', 'profile');
  const user = state.user;
  return '<section class="page-intro simple-intro wrap"><div><p class="eyebrow">The more we know your style</p><h1>Make it <em>personal.</em></h1><p>Your style notes help make each edit feel more like you.</p></div><span class="profile-badge">' + esc(user.name.slice(0, 1).toUpperCase()) + '</span></section><section class="wrap profile-layout"><aside class="profile-menu"><div class="profile-menu-user"><span class="profile-badge">' + esc(user.name.slice(0, 1).toUpperCase()) + '</span><strong>' + esc(user.name) + '</strong><small>' + esc(user.email) + '</small></div><a href="#orders" data-route="orders">My orders <span>↗</span></a><a href="#favorites" data-route="favorites">Saved pieces <span>↗</span></a><a href="#wardrobe" data-route="wardrobe">My wardrobe <span>↗</span></a>' + (user.role === 'admin' ? '<a href="#admin" data-route="admin">Admin dashboard <span>↗</span></a>' : '') + '<button data-action="logout" class="text-button">Sign out</button></aside>' +
    '<form class="profile-form" data-form="profile"><p class="eyebrow">01 — Your details</p><h2>A little about you.</h2><label>Your name<input name="name" required value="' + esc(user.name) + '"></label><label>Email address<input value="' + esc(user.email) + '" disabled><small>Email changes need to be managed by an administrator in this demo.</small></label><hr><p class="eyebrow">02 — Your style notes</p><h2>What feels like you?</h2><label>Style preference<select name="stylePreference"><option value="">Still exploring</option>' + ['Modern classic', 'Minimal', 'Casual', 'Tailored', 'Relaxed', 'Evening'].map(s => '<option ' + (user.style_preference === s ? 'selected' : '') + '>' + s + '</option>').join('') + '</select></label><label>Colors you reach for<input name="preferredColors" value="' + esc(user.preferred_colors) + '" placeholder="e.g. navy, cream, warm neutrals"></label><label>Your usual size<input name="preferredSize" value="' + esc(user.preferred_size) + '" placeholder="e.g. M"></label><p class="form-error" id="profile-error"></p><button class="button button-dark">Save my style notes ↗</button></form></section>';
}

function adminNav(active) {
  const items = [['overview', 'Overview'], ['products', 'Products & images'], ['categories', 'Categories'], ['outfits', 'Outfit content'], ['orders', 'Orders'], ['users', 'Customers']];
  return '<aside class="admin-sidebar"><p class="eyebrow">StyleMate studio</p><h2>Admin</h2><nav>' + items.map(item => '<a class="' + (item[0] === active ? 'active' : '') + '" href="#admin/' + item[0] + '" data-route="admin/' + item[0] + '"><span>' + esc(item[1]) + '</span><span>↗</span></a>').join('') + '</nav><a href="#shop" data-route="shop" class="back-to-shop">← Back to the shop</a></aside>';
}

function adminTable(headers, rows) {
  return '<div class="admin-table-wrap"><table class="admin-table"><thead><tr>' + headers.map(h => '<th>' + h + '</th>').join('') + '</tr></thead><tbody>' + rows + '</tbody></table></div>';
}

async function adminPage(tab = 'overview') {
  if (!state.user) return authPrompt('Admin access is by invitation.', 'Sign in with your StyleMate admin account to manage the platform.', 'admin');
  if (state.user.role !== 'admin') return '<section class="wrap auth-prompt"><p class="eyebrow">No access</p><h1>This page is for StyleMate admins.</h1><p>Your customer account cannot open the admin dashboard.</p><a href="#home" data-route="home" class="button button-dark">Back to the shop</a></section>';
  let content = '';
  if (tab === 'overview') {
    const [stats, orders] = await Promise.all([api('/admin/stats'), api('/admin/orders')]);
    content = '<div class="admin-page-title"><div><p class="eyebrow">A clear view of the shop</p><h1>Good morning, ' + esc(state.user.name.split(' ')[0]) + '.</h1><p>Here is how StyleMate is looking today.</p></div><a href="#admin/products" data-route="admin/products" class="button button-dark">Add a piece ↗</a></div>' +
      '<div class="stats-grid">' + [['Pieces in the shop', stats.products], ['Customer accounts', stats.customers], ['Orders placed', stats.orders], ['Order value', money(stats.revenue)], ['Running low', stats.lowStock]].map((m, i) => '<article class="stat-card stat-' + i + '"><span>' + m[0] + '</span><strong>' + m[1] + '</strong><small>' + (i === 4 ? 'under five in stock' : 'all-time total') + '</small></article>').join('') + '</div>' +
      '<div class="admin-section-heading"><div><p class="eyebrow">The latest</p><h2>Recent orders</h2></div><a href="#admin/orders" data-route="admin/orders" class="text-link">See all orders ↗</a></div>' +
      adminTable(['Order', 'Customer', 'Pieces', 'Total', 'Status', 'Placed'], orders.orders.slice(0, 5).map(o => '<tr><td><strong>' + esc(o.order_number) + '</strong></td><td>' + esc(o.customer_name) + '</td><td>' + o.item_count + '</td><td>' + money(o.total) + '</td><td><span class="status-pill status-' + esc(o.status) + '">' + esc(o.status) + '</span></td><td>' + new Date(o.created_at).toLocaleDateString('en-US') + '</td></tr>').join('') || '<tr><td colspan="6" class="table-empty">Orders will appear here.</td></tr>');
  } else if (tab === 'products') {
    const [products, categories] = await Promise.all([api('/admin/products'), api('/admin/categories')]);
    state.categories = categories.categories;
    const p = state.editProduct || {};
    content = '<div class="admin-page-title"><div><p class="eyebrow">The StyleMate catalog</p><h1>Products & images</h1><p>Add new pieces or update the details already in the shop.</p></div></div>' +
      '<section class="admin-form-card"><div class="admin-form-heading"><div><p class="eyebrow">' + (p.id ? 'Update this piece' : 'Add something good') + '</p><h2>' + (p.id ? esc(p.name) : 'New product') + '</h2></div>' + (p.id ? '<button class="text-button" data-action="cancel-edit">Cancel edit</button>' : '') + '</div>' +
      '<form data-form="admin-product" data-id="' + esc(p.id || '') + '" class="admin-form" enctype="multipart/form-data">' +
      '<div class="form-two"><label>Piece name<input name="name" required value="' + esc(p.name) + '"></label><label>SKU<input name="sku" value="' + esc(p.sku) + '" placeholder="Generated when blank"></label></div>' +
      '<label>Description<textarea name="description" rows="3" required>' + esc(p.description) + '</textarea></label><div class="form-three"><label>Category<select name="categoryId" required>' + categories.categories.map(c => '<option value="' + c.id + '" ' + (Number(p.category_id) === Number(c.id) ? 'selected' : '') + '>' + esc(c.name) + '</option>').join('') + '</select></label><label>Price, USD<input name="price" type="number" min="0" step="0.01" required value="' + esc(p.price) + '"></label><label>Compare at<input name="compareAtPrice" type="number" min="0" step="0.01" value="' + esc(p.compare_at_price) + '"></label></div>' +
      '<div class="form-three"><label>Style<input name="style" value="' + esc(p.style) + '" placeholder="Minimal"></label><label>Made for<select name="gender"><option value="unisex">Unisex</option><option value="women" ' + (p.gender === 'women' ? 'selected' : '') + '>Women</option><option value="men" ' + (p.gender === 'men' ? 'selected' : '') + '>Men</option></select></label><label>Stock<input name="stock" type="number" min="0" step="1" value="' + esc(p.stock || 0) + '"></label></div>' +
      '<div class="form-three"><label>Sizes <small>Comma separated</small><input name="sizes" value="' + esc((p.sizes || []).join(', ')) + '" placeholder="XS, S, M, L"></label><label>Colors <small>Comma separated</small><input name="colors" value="' + esc((p.colors || []).join(', ')) + '" placeholder="Ivory, Black"></label><label>Tags <small>Comma separated</small><input name="tags" value="' + esc((p.tags || []).join(', ')) + '" placeholder="everyday, minimal"></label></div>' +
      '<label>Product image <small>JPG, PNG, WebP or AVIF · max 5 MB</small><input type="file" name="image" accept="image/jpeg,image/png,image/webp,image/avif"></label>' +
      '<input type="hidden" name="featured" value="false"><label class="checkbox-line"><input type="checkbox" name="featured" value="true" ' + (p.is_featured ? 'checked' : '') + '> Feature on the shop home page</label><p class="form-error" id="admin-product-error"></p><button class="button button-dark">' + (p.id ? 'Save changes ↗' : 'Add product ↗') + '</button></form></section>' +
      '<div class="admin-section-heading"><div><p class="eyebrow">Available in the shop</p><h2>All products <small>' + products.products.length + '</small></h2></div></div>' +
      adminTable(['Image', 'Piece', 'Category', 'Price', 'Stock', 'Status', 'Actions'], products.products.map(product => '<tr><td>' + image(product.image_url, product.name, 'admin-thumb') + '</td><td><strong>' + esc(product.name) + '</strong><small>' + esc(product.sku) + '</small></td><td>' + esc(product.category_name) + '</td><td>' + money(product.price) + '</td><td class="' + (product.stock < 5 ? 'low-stock' : '') + '">' + product.stock + '</td><td>' + (product.is_active ? 'Active' : 'Hidden') + '</td><td><button class="text-button" data-action="edit-product" data-id="' + product.id + '">Edit</button><button class="text-button danger-text" data-action="delete-product" data-id="' + product.id + '">Delete</button></td></tr>').join(''));
  } else if (tab === 'categories') {
    const { categories } = await api('/admin/categories');
    const c = state.editCategory || {};
    content = '<div class="admin-page-title"><div><p class="eyebrow">Organize the shop</p><h1>Categories</h1><p>Keep the collection easy to browse.</p></div></div><section class="admin-form-card"><div class="admin-form-heading"><div><p class="eyebrow">' + (c.id ? 'Edit category' : 'Create a category') + '</p><h2>' + (c.id ? esc(c.name) : 'A new place to explore') + '</h2></div>' + (c.id ? '<button class="text-button" data-action="cancel-category">Cancel</button>' : '') + '</div><form data-form="admin-category" data-id="' + esc(c.id || '') + '" class="admin-form"><div class="form-two"><label>Name<input name="name" required value="' + esc(c.name) + '"></label><label>Slug<input name="slug" value="' + esc(c.slug) + '" placeholder="generated-from-name"></label></div><label>Description<input name="description" value="' + esc(c.description) + '"></label><div class="form-two"><label>Image path <small>Local path under /uploads</small><input name="imageUrl" value="' + esc(c.image_url) + '" placeholder="/uploads/photo.jpg"></label><label>Sort order<input name="sortOrder" type="number" value="' + esc(c.sort_order || 0) + '"></label></div><p class="form-error" id="admin-category-error"></p><button class="button button-dark">' + (c.id ? 'Save category' : 'Add category') + ' ↗</button></form></section>' +
      adminTable(['Name', 'Slug', 'Pieces', 'Actions'], categories.map(row => '<tr><td><strong>' + esc(row.name) + '</strong><small>' + esc(row.description) + '</small></td><td>' + esc(row.slug) + '</td><td>' + row.product_count + '</td><td><button class="text-button" data-action="edit-category" data-id="' + row.id + '">Edit</button><button class="text-button danger-text" data-action="delete-category" data-id="' + row.id + '">Delete</button></td></tr>').join(''));
  } else if (tab === 'outfits') {
    const [result, productsResult] = await Promise.all([api('/admin/outfits'), api('/admin/products')]);
    const o = state.editOutfit || {};
    content = '<div class="admin-page-title"><div><p class="eyebrow">Ideas and editorial content</p><h1>Outfit inspiration</h1><p>Manage the looks that help customers see a piece in a new way.</p></div></div><section class="admin-form-card"><div class="admin-form-heading"><div><p class="eyebrow">' + (o.id ? 'Edit this look' : 'Add an outfit idea') + '</p><h2>' + (o.id ? esc(o.name) : 'A new lookbook story') + '</h2></div>' + (o.id ? '<button class="text-button" data-action="cancel-outfit">Cancel</button>' : '') + '</div><form data-form="admin-outfit" data-id="' + esc(o.id || '') + '" class="admin-form"><label>Name<input name="name" required value="' + esc(o.name) + '"></label><label>Description<textarea name="description" required rows="3">' + esc(o.description) + '</textarea></label><div class="form-three"><label>Cover image path<input name="coverImage" type="text" required value="' + esc(o.cover_image) + '" placeholder="/uploads/photo.jpg"></label><label>Occasion<input name="occasion" value="' + esc(o.occasion || 'Everyday') + '"></label><label>Style<input name="style" value="' + esc(o.style || 'Modern classic') + '"></label></div><label>Tags<input name="tags" value="' + esc((o.tags || []).join(', ')) + '"></label><label>Product IDs <small>Choose products below, separated by commas.</small><input name="productIds" value="' + esc(o.productIds || '') + '" placeholder="1, 3, 5"></label><div class="admin-product-picks">' + productsResult.products.slice(0, 12).map(product => '<button type="button" class="product-pick" data-action="add-outfit-product" data-id="' + product.id + '" data-name="' + esc(product.name) + '">' + image(product.image_url, '', '') + '<span>' + esc(product.name) + '</span><small>#' + product.id + '</small></button>').join('') + '</div><input type="hidden" name="featured" value="false"><label class="checkbox-line"><input type="checkbox" name="featured" value="true" ' + (o.is_featured ? 'checked' : '') + '> Feature this outfit</label><p class="form-error" id="admin-outfit-error"></p><button class="button button-dark">' + (o.id ? 'Save outfit ↗' : 'Add outfit ↗') + '</button></form></section>' +
      '<div class="admin-section-heading"><div><p class="eyebrow">The current lookbook</p><h2>Outfit ideas <small>' + result.outfits.length + '</small></h2></div></div><div class="admin-look-list">' + result.outfits.map(outfit => '<article>' + image(outfit.cover_image, outfit.name, '') + '<div><p class="eyebrow">' + esc(outfit.occasion) + ' / ' + esc(outfit.style) + '</p><h3>' + esc(outfit.name) + '</h3><p>' + esc(outfit.description) + '</p></div><div><button class="text-button" data-action="edit-outfit" data-id="' + outfit.id + '">Edit</button><button class="text-button danger-text" data-action="delete-outfit" data-id="' + outfit.id + '">Delete</button></div></article>').join('') + '</div>';
  } else if (tab === 'orders') {
    const { orders } = await api('/admin/orders');
    content = '<div class="admin-page-title"><div><p class="eyebrow">From customers, with love</p><h1>Order management</h1><p>Review orders and keep each one moving.</p></div></div>' + adminTable(['Order', 'Customer', 'Items', 'Total', 'Placed', 'Update status'], orders.map(order => '<tr><td><strong>' + esc(order.order_number) + '</strong><small>' + esc(order.customer_email) + '</small></td><td>' + esc(order.customer_name) + '</td><td>' + order.item_count + '</td><td>' + money(order.total) + '</td><td>' + new Date(order.created_at).toLocaleDateString('en-US') + '</td><td><form class="inline-admin-form" data-form="admin-order" data-id="' + order.id + '"><select name="status">' + ['placed', 'processing', 'shipped', 'delivered', 'cancelled'].map(s => '<option ' + (order.status === s ? 'selected' : '') + '>' + s + '</option>').join('') + '</select><button class="text-button">Save</button></form></td></tr>').join('') || '<tr><td colspan="6" class="table-empty">There are no orders yet.</td></tr>');
  } else if (tab === 'users') {
    const { users } = await api('/admin/users');
    content = '<div class="admin-page-title"><div><p class="eyebrow">The StyleMate community</p><h1>Customer accounts</h1><p>Review accounts and manage access. You cannot change your own admin access here.</p></div></div>' + adminTable(['Name', 'Email', 'Joined', 'Role', 'Access', 'Update'], users.map(person => { const formId = 'user-form-' + person.id; const isSelf = Number(person.id) === Number(state.user.id); return '<tr><td><strong>' + esc(person.name) + '</strong></td><td>' + esc(person.email) + '</td><td>' + new Date(person.created_at).toLocaleDateString('en-US') + '</td><td><select form="' + formId + '" name="role"><option value="customer" ' + (person.role === 'customer' ? 'selected' : '') + '>Customer</option><option value="admin" ' + (person.role === 'admin' ? 'selected' : '') + '>Admin</option></select></td><td><label class="checkbox-line"><input form="' + formId + '" type="checkbox" name="isActive" value="true" ' + (person.is_active ? 'checked' : '') + ' ' + (isSelf ? 'disabled' : '') + '> Active</label></td><td><form id="' + formId + '" class="inline-admin-form" data-form="admin-user" data-id="' + person.id + '"><button class="text-button" ' + (isSelf ? 'disabled' : '') + '>Save</button></form></td></tr>'; }).join(''));
  } else {
    return '<section class="wrap auth-prompt"><h1>That admin page is not here.</h1><a href="#admin" data-route="admin" class="button button-dark">Back to overview</a></section>';
  }
  return '<section class="admin-layout">' + adminNav(tab) + '<div class="admin-main">' + content + '</div></section>';
}

async function render() {
  const sequence = ++renderSequence;
  const { parts, query } = parseHash();
  const page = parts[0] || 'home';
  const id = parts[1] || '';
  const allowed = ['home', 'shop', 'product', 'look', 'inspiration', 'stylist', 'feed', 'cart', 'checkout', 'login', 'register', 'wardrobe', 'favorites', 'orders', 'order', 'profile', 'admin'];
  const current = allowed.includes(page) ? page : 'home';
  shell(current);
  const main = document.getElementById('page-main');
  try {
    let html;
    if (current === 'home') html = await homePage();
    else if (current === 'shop') html = await shopPage(query);
    else if (current === 'product') html = await productPage(id);
    else if (current === 'look') html = await lookPage(id);
    else if (current === 'inspiration') html = await inspirationPage();
    else if (current === 'stylist') html = await stylistPage();
    else if (current === 'feed') html = await feedPage();
    else if (current === 'cart') html = await cartPage();
    else if (current === 'checkout') html = await checkoutPage();
    else if (current === 'login' || current === 'register') html = state.user ? '<section class="wrap auth-prompt"><h1>You are already signed in.</h1><a href="#profile" data-route="profile" class="button button-dark">Go to your account ↗</a></section>' : authPage(current, query);
    else if (current === 'wardrobe') html = await wardrobePage();
    else if (current === 'favorites') html = await favoritesPage();
    else if (current === 'orders') html = await ordersPage();
    else if (current === 'order') html = await orderPage(id);
    else if (current === 'profile') html = await profilePage();
    else if (current === 'admin') html = await adminPage(id || 'overview');
    if (sequence !== renderSequence) return;
    main.innerHTML = html;
    if (state.toast) setToast(state.toast);
    if (current === 'shop' && query.has('category')) {
      const found = state.categories.find(c => c.slug === query.get('category'));
      if (found) state.filters.category = found.slug;
    }
  } catch (error) {
    main.innerHTML = '<section class="wrap error-page"><span class="empty-mark">!</span><p class="eyebrow">A small hiccup</p><h1>We could not load this page.</h1><p>' + esc(error.message) + '</p><button class="button button-dark" data-action="retry">Try again ↻</button></section>';
  }
}

async function loadSession() {
  try {
    const result = await api('/auth/me');
    state.user = result.user;
    const cart = await api('/cart');
    state.cart = Object.assign(cart, { count: cart.items.reduce((n, item) => n + Number(item.quantity), 0) });
  } catch (error) {
    state.user = null;
    state.cart = { items: [], count: 0, subtotal: 0, shippingFee: 0, total: 0 };
  }
}

async function ensureLogin(next) {
  if (state.user) return true;
  state.returnTo = next || 'profile';
  go('login?next=' + encodeURIComponent(state.returnTo));
  return false;
}

async function handleAction(button) {
  const action = button.dataset.action;
  const id = button.dataset.id;
  if (action === 'retry') return render();
  if (action === 'add-photo-to-bag') {
    const productId = Number(id);
    if (!closetPieces[productId]) return;
    const rows = readPhotoCart();
    const existing = rows.find(item => item.id === productId);
    if (existing) existing.quantity += 1;
    else rows.push({ id: productId, quantity: 1 });
    savePhotoCart(rows);
    setToast('Added to your bag.');
    return render();
  }
  if (action === 'remove-photo-from-bag') {
    savePhotoCart(state.photoCart.filter(item => item.id !== Number(id)));
    setToast('Removed from your bag.');
    return render();
  }
  if (action === 'show-add-piece') { document.getElementById('add-piece-modal')?.removeAttribute('hidden'); return; }
  if (action === 'hide-add-piece') { document.getElementById('add-piece-modal')?.setAttribute('hidden', ''); return; }
  if (action === 'clear-closet-filters') {
    document.querySelectorAll('[data-closet-filter]').forEach(node => node.classList.toggle('is-active', !node.dataset.value));
    const search = document.getElementById('closet-search'); if (search) search.value = '';
    filterCloset(); return;
  }
  if (action === 'mobile-menu') return document.getElementById('mobile-nav').classList.toggle('open');
  if (action === 'open-search') {
    go('shop');
    window.setTimeout(() => document.querySelector('[name="q"]')?.focus(), 100);
    return;
  }
  if (action === 'login-next') return go('login?next=' + encodeURIComponent(button.dataset.next || 'profile'));
  if (action === 'logout') {
    await api('/auth/logout', { method: 'POST' });
    state.user = null;
    state.cart = { items: [], count: 0, subtotal: 0, shippingFee: 0, total: 0 };
    setToast('You are signed out.');
    go('home');
    return;
  }
  if (action === 'favorite-product') {
    if (!(await ensureLogin('favorites'))) return;
    const favorites = await api('/favorites');
    const exists = favorites.products.some(p => Number(p.id) === Number(id));
    if (exists) await api('/favorites/products/' + id, { method: 'DELETE' });
    else await api('/favorites', { method: 'POST', body: { productId: Number(id) } });
    setToast(exists ? 'Removed from your saved pieces.' : 'Saved for later.');
    return render();
  }
  if (action === 'favorite-outfit') {
    if (!(await ensureLogin('favorites'))) return;
    const favorites = await api('/favorites');
    const exists = favorites.outfits.some(o => Number(o.id) === Number(id));
    if (exists) await api('/favorites/outfits/' + id, { method: 'DELETE' });
    else await api('/favorites', { method: 'POST', body: { outfitId: Number(id) } });
    setToast(exists ? 'Removed from your saved looks.' : 'Look saved for later.');
    return render();
  }
  if (action === 'remove-cart') {
    await api('/cart/items/' + id, { method: 'DELETE' });
    const cart = await api('/cart');
    state.cart = Object.assign(cart, { count: cart.items.reduce((n, item) => n + Number(item.quantity), 0) });
    setToast('Removed from your bag.');
    return render();
  }
  if (action === 'quantity') {
    const form = document.querySelector('[data-form="cart-update"][data-id="' + id + '"]');
    const input = form?.querySelector('[name="quantity"]');
    if (input) {
      input.value = Math.max(1, Math.min(10, Number(input.value) + Number(button.dataset.delta)));
      form.requestSubmit();
    }
    return;
  }
  if (action === 'remove-wardrobe') {
    await api('/wardrobe/' + id, { method: 'DELETE' });
    setToast('Piece removed from your wardrobe.');
    return render();
  }
  if (action === 'clear-filters') {
    state.filters = { q: '', category: '', size: '', gender: '', minPrice: '', maxPrice: '', sort: 'featured' };
    return go('shop');
  }
  if (action === 'edit-product') {
    const { products } = await api('/admin/products');
    state.editProduct = products.find(p => Number(p.id) === Number(id)) || null;
    return render();
  }
  if (action === 'cancel-edit') {
    state.editProduct = null;
    return render();
  }
  if (action === 'delete-product') {
    if (!window.confirm('Delete this product from the StyleMate catalog?')) return;
    await api('/admin/products/' + id, { method: 'DELETE' });
    setToast('Product deleted.');
    return render();
  }
  if (action === 'edit-category') {
    const { categories } = await api('/admin/categories');
    state.editCategory = categories.find(c => Number(c.id) === Number(id)) || null;
    return render();
  }
  if (action === 'cancel-category') {
    state.editCategory = null;
    return render();
  }
  if (action === 'delete-category') {
    if (!window.confirm('Delete this category? Categories with products cannot be removed.')) return;
    await api('/admin/categories/' + id, { method: 'DELETE' });
    setToast('Category deleted.');
    return render();
  }
  if (action === 'edit-outfit') {
    const { outfits } = await api('/admin/outfits');
    const outfit = outfits.find(o => Number(o.id) === Number(id));
    if (outfit) {
      const detail = await api('/outfits/' + id);
      state.editOutfit = Object.assign({}, outfit, { productIds: detail.outfit.products.map(p => p.id).join(', ') });
    }
    return render();
  }
  if (action === 'cancel-outfit') {
    state.editOutfit = null;
    return render();
  }
  if (action === 'delete-outfit') {
    if (!window.confirm('Delete this outfit idea?')) return;
    await api('/admin/outfits/' + id, { method: 'DELETE' });
    setToast('Outfit idea deleted.');
    return render();
  }
  if (action === 'add-outfit-product') {
    const input = document.querySelector('[data-form="admin-outfit"] [name="productIds"]');
    if (input) {
      const ids = input.value.split(',').map(v => v.trim()).filter(Boolean);
      if (!ids.includes(id)) ids.push(id);
      input.value = ids.join(', ');
      setToast(button.dataset.name + ' added to the product IDs.');
    }
  }
}

function filterCloset() {
  const category = document.querySelector('[data-closet-filter="category"].is-active')?.dataset.value || '';
  const season = document.querySelector('[data-closet-filter="season"].is-active')?.dataset.value || '';
  const query = (document.getElementById('closet-search')?.value || '').trim().toLowerCase();
  let visible = 0;
  document.querySelectorAll('.wardrobe-card').forEach(card => {
    const matches = (!category || card.dataset.category === category) && (!season || card.dataset.season.includes(season)) && (!query || card.dataset.search.includes(query));
    card.hidden = !matches; if (matches) visible++;
  });
  const empty = document.querySelector('.closet-no-results'); if (empty) empty.hidden = visible !== 0;
}

async function handleSubmit(form) {
  const kind = form.dataset.form;
  const data = new FormData(form);
  const body = Object.fromEntries(data.entries());
  const formError = form.querySelector('.form-error');
  const showError = message => { if (formError) formError.textContent = message; else setToast(message); };
  if (formError) formError.textContent = '';
  try {
    if (kind === 'newsletter') {
      form.reset();
      setToast('Thanks — newsletter signup is a demo placeholder.');
    } else if (kind === 'filters') {
      state.filters = Object.assign({ q: '', category: '', size: '', gender: '', minPrice: '', maxPrice: '', sort: 'featured' }, body);
      const params = new URLSearchParams();
      if (state.filters.category) params.set('category', state.filters.category);
      return go('shop' + (params.toString() ? '?' + params.toString() : ''));
    } else if (kind === 'login' || kind === 'register') {
      const result = await api('/auth/' + (kind === 'login' ? 'login' : 'register'), { method: 'POST', body });
      state.user = result.user;
      const cart = await api('/cart');
      state.cart = Object.assign(cart, { count: cart.items.reduce((n, item) => n + Number(item.quantity), 0) });
      if (state.pendingCart) {
        const pending = state.pendingCart;
        state.pendingCart = null;
        await api('/cart/items', { method: 'POST', body: pending });
        const updatedCart = await api('/cart');
        state.cart = Object.assign(updatedCart, { count: updatedCart.items.reduce((n, item) => n + Number(item.quantity), 0) });
        setToast('Added to your bag.');
        return go('cart');
      }
      setToast('Welcome, ' + state.user.name.split(' ')[0] + '.');
      return go(form.dataset.next || state.returnTo || 'profile');
    } else if (kind === 'add-cart') {
      const selected = form.querySelector('[name="size"]:checked');
      if (!state.user) {
        state.pendingCart = { productId: Number(form.dataset.productId), size: selected && selected.value, quantity: 1 };
        state.returnTo = 'cart';
        return go('login?next=cart');
      }
      await api('/cart/items', { method: 'POST', body: { productId: Number(form.dataset.productId), size: selected && selected.value, quantity: 1 } });
      const cart = await api('/cart');
      state.cart = Object.assign(cart, { count: cart.items.reduce((n, item) => n + Number(item.quantity), 0) });
      setToast('Added to your bag.');
      return render();
    } else if (kind === 'cart-update') {
      await api('/cart/items/' + form.dataset.id, { method: 'PATCH', body: { quantity: Number(body.quantity) } });
      const cart = await api('/cart');
      state.cart = Object.assign(cart, { count: cart.items.reduce((n, item) => n + Number(item.quantity), 0) });
      return render();
    } else if (kind === 'checkout') {
      const result = await api('/orders', { method: 'POST', body });
      const cart = await api('/cart');
      state.cart = Object.assign(cart, { count: 0 });
      setToast('Your demo order is in.');
      return go('order/' + result.order.id);
    } else if (kind === 'profile') {
      const result = await api('/profile', { method: 'PATCH', body: {
        name: body.name, stylePreference: body.stylePreference, preferredColors: body.preferredColors, preferredSize: body.preferredSize
      } });
      state.user = result.user;
      setToast('Your style notes are saved.');
      return render();
    } else if (kind === 'wardrobe') {
      await api('/wardrobe', { method: 'POST', body: {
        name: body.name, category: body.category, imageUrl: body.imageUrl, color: body.color, season: body.season, notes: body.notes
      } });
      setToast('A new piece is in your wardrobe.');
      return render();
    } else if (kind === 'stylist') {
      const result = await api('/styling/recommendations', { method: 'POST', body }).catch(() => null);
      state.lastRecommendations = result && result.outfits?.length ? result : {
        occasion: body.occasion || 'Everyday',
        note: 'A few starter ideas from the StyleMate photo lookbook.',
        outfits: [],
        products: []
      };
      document.getElementById('stylist-result').innerHTML = recommendationMarkup(state.lastRecommendations);
      document.getElementById('stylist-result').scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    } else if (kind === 'admin-product') {
      const formData = new FormData(form);
      const id = form.dataset.id;
      await api('/admin/products' + (id ? '/' + id : ''), { method: id ? 'PUT' : 'POST', body: formData });
      state.editProduct = null;
      setToast(id ? 'Product details updated.' : 'Product added to the shop.');
      return render();
    } else if (kind === 'admin-category') {
      const id = form.dataset.id;
      await api('/admin/categories' + (id ? '/' + id : ''), { method: id ? 'PUT' : 'POST', body });
      state.editCategory = null;
      setToast(id ? 'Category updated.' : 'Category added.');
      return render();
    } else if (kind === 'admin-outfit') {
      const id = form.dataset.id;
      await api('/admin/outfits' + (id ? '/' + id : ''), { method: id ? 'PUT' : 'POST', body });
      state.editOutfit = null;
      setToast(id ? 'Outfit idea updated.' : 'Outfit idea published.');
      return render();
    } else if (kind === 'admin-order') {
      await api('/admin/orders/' + form.dataset.id, { method: 'PATCH', body: { status: body.status } });
      setToast('Order status updated.');
      return render();
    } else if (kind === 'admin-user') {
      await api('/admin/users/' + form.dataset.id, { method: 'PATCH', body: { role: body.role, isActive: data.has('isActive') } });
      setToast('Customer account updated.');
      return render();
    }
  } catch (error) {
    showError(error.message);
  }
}

document.addEventListener('click', event => {
  const routeLink = event.target.closest('[data-route]');
  if (routeLink) {
    event.preventDefault();
    document.getElementById('mobile-nav')?.classList.remove('open');
    if (routeLink.getAttribute('data-route').startsWith('admin') && (!state.user || state.user.role !== 'admin')) state.returnTo = routeLink.dataset.route;
    go(routeLink.dataset.route);
    return;
  }
  const button = event.target.closest('[data-action]');
  if (button) handleAction(button).catch(error => setToast(error.message));
  const closetFilter = event.target.closest('[data-closet-filter]');
  if (closetFilter) {
    document.querySelectorAll('[data-closet-filter="' + closetFilter.dataset.closetFilter + '"]').forEach(node => node.classList.toggle('is-active', node === closetFilter));
    filterCloset();
  }
});

document.addEventListener('input', event => { if (event.target.id === 'closet-search') filterCloset(); });

document.addEventListener('submit', event => {
  const form = event.target.closest('[data-form]');
  if (!form) return;
  event.preventDefault();
  handleSubmit(form);
});

document.addEventListener('change', event => {
  if (event.target.name === 'size') {
    const form = event.target.closest('[data-form="add-cart"]');
    if (form) form.dataset.selectedSize = event.target.value;
  }
});

document.addEventListener('error', event => {
  if (event.target.tagName === 'IMG') event.target.classList.add('image-unavailable');
}, true);

window.addEventListener('hashchange', render);
window.addEventListener('DOMContentLoaded', async () => {
  await loadSession();
  render();
});

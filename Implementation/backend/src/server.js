require('dotenv').config();

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const { rateLimit } = require('express-rate-limit');
const multer = require('multer');
const bcrypt = require('bcryptjs');
const pool = require('./db');
const { setLoginCookie, clearLoginCookie, requireAuth, optionalAuth, requireAdmin } = require('./security');

const app = express();
const port = Number(process.env.PORT || 3000);
const publicDir = path.join(__dirname, '..', '..', 'frontend');
const uploadDir = path.join(publicDir, 'uploads');
fs.mkdirSync(uploadDir, { recursive: true });

if (process.env.NODE_ENV === 'production' && (!process.env.APP_SECRET || process.env.APP_SECRET.length < 32 || process.env.APP_SECRET.startsWith('replace-'))) {
  throw new Error('Set APP_SECRET to a random value of at least 32 characters in production.');
}

app.disable('x-powered-by');
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      baseUri: ["'self'"],
      connectSrc: ["'self'"],
      fontSrc: ["'self'", 'https://fonts.gstatic.com'],
      formAction: ["'self'"],
      frameAncestors: ["'none'"],
      imgSrc: ["'self'", 'data:', 'https:'],
      objectSrc: ["'none'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      upgradeInsecureRequests: process.env.NODE_ENV === 'production' ? [] : null
    }
  }
}));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false }));
app.use(cookieParser());
app.use('/uploads', express.static(uploadDir, { maxAge: '7d', fallthrough: false }));
app.use(express.static(publicDir, { index: false, maxAge: process.env.NODE_ENV === 'production' ? '1h' : 0 }));

const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, done) => done(null, uploadDir),
    filename: (req, file, done) => {
      const extByType = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/avif': '.avif' };
      done(null, Date.now() + '-' + crypto.randomBytes(8).toString('hex') + (extByType[file.mimetype] || '.img'));
    }
  }),
  limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 25, fieldSize: 64 * 1024 },
  fileFilter: (req, file, done) => {
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/avif'].includes(file.mimetype)) {
      const error = new Error('Upload a JPG, PNG, WebP or AVIF image.');
      error.status = 400;
      return done(error);
    }
    done(null, true);
  }
});

const route = handler => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 15, standardHeaders: true, legacyHeaders: false });
const clean = (value, max = 500) => String(value == null ? '' : value).trim().slice(0, max);
const usernameFor = email => {
  const local = email.split('@')[0].replace(/[^a-z0-9_-]/gi, '').slice(0, 26) || 'stylemate';
  const suffix = crypto.createHash('sha256').update(email).digest('hex').slice(0, 8);
  return (local + '-' + suffix).slice(0, 40);
};
const toArray = value => {
  if (Array.isArray(value)) return value.map(item => clean(item, 80)).filter(Boolean);
  if (typeof value === 'string') return value.split(',').map(item => clean(item, 80)).filter(Boolean);
  return [];
};
const boolValue = value => Array.isArray(value) ? value.some(item => item === 'true' || item === true) : value === 'true' || value === true;
const parseJsonArray = value => {
  if (Array.isArray(value)) return value;
  try { return JSON.parse(value || '[]'); } catch (error) { return []; }
};
const normalizeProduct = row => Object.assign({}, row, {
  price: Number(row.price),
  compare_at_price: row.compare_at_price == null ? null : Number(row.compare_at_price),
  stock: Number(row.stock),
  colors: parseJsonArray(row.colors),
  sizes: parseJsonArray(row.sizes),
  tags: parseJsonArray(row.tags),
  is_featured: Boolean(row.is_featured),
  is_active: Boolean(row.is_active)
});
const normalizeUser = user => ({
  id: user.id,
  name: user.name,
  email: user.email,
  role: user.role,
  style_preference: user.style_preference || '',
  preferred_colors: user.preferred_colors || '',
  preferred_size: user.preferred_size || ''
});

async function listProducts(filters = {}) {
  const where = ['p.is_active = 1'];
  const params = [];
  const q = clean(filters.q, 100);
  if (q) {
    where.push('(p.name LIKE ? OR p.description LIKE ? OR p.tags LIKE ? OR p.style LIKE ? OR p.colors LIKE ?)');
    const pattern = '%' + q + '%';
    params.push(pattern, pattern, pattern, pattern, pattern);
  }
  if (filters.category) {
    where.push('(c.slug = ? OR c.id = ?)');
    params.push(clean(filters.category, 120), Number(filters.category) || -1);
  }
  if (filters.size) {
    where.push('JSON_CONTAINS(p.sizes, JSON_QUOTE(?))');
    params.push(clean(filters.size, 32));
  }
  if (filters.gender && ['women', 'men', 'unisex'].includes(filters.gender)) {
    where.push('(p.gender = ? OR p.gender = \'unisex\')');
    params.push(filters.gender);
  }
  if (Number.isFinite(Number(filters.minPrice)) && filters.minPrice !== '') {
    where.push('p.price >= ?');
    params.push(Math.max(0, Number(filters.minPrice)));
  }
  if (Number.isFinite(Number(filters.maxPrice)) && filters.maxPrice !== '') {
    where.push('p.price <= ?');
    params.push(Math.max(0, Number(filters.maxPrice)));
  }
  const orderBy = {
    featured: 'p.is_featured DESC, p.created_at DESC',
    newest: 'p.created_at DESC',
    'price-low': 'p.price ASC',
    'price-high': 'p.price DESC',
    name: 'p.name ASC'
  }[filters.sort] || 'p.is_featured DESC, p.created_at DESC';
  const limit = Math.min(60, Math.max(1, Number(filters.limit) || 48));
  const [rows] = await pool.execute(
    'SELECT p.*, c.name AS category_name, c.slug AS category_slug FROM products p JOIN categories c ON c.id=p.category_id WHERE ' + where.join(' AND ') + ' ORDER BY ' + orderBy + ' LIMIT ' + limit,
    params
  );
  return rows.map(normalizeProduct);
}

async function loadOutfit(id) {
  const [rows] = await pool.execute('SELECT * FROM outfits WHERE id = ? AND is_active = 1 AND is_storefront = 1', [id]);
  if (!rows[0]) return null;
  const outfit = rows[0];
  outfit.tags = parseJsonArray(outfit.tags);
  outfit.is_featured = Boolean(outfit.is_featured);
  const [products] = await pool.execute(
    'SELECT p.*, c.name AS category_name, c.slug AS category_slug FROM outfit_products oi JOIN products p ON p.id=oi.product_id JOIN categories c ON c.id=p.category_id WHERE oi.outfit_id=? AND p.is_active=1 ORDER BY oi.sort_order, p.name',
    [id]
  );
  outfit.products = products.map(normalizeProduct);
  return outfit;
}

async function loadOrder(id) {
  const [rows] = await pool.execute('SELECT * FROM orders WHERE id = ?', [id]);
  if (!rows[0]) return null;
  const order = rows[0];
  const [items] = await pool.execute('SELECT * FROM order_items WHERE order_id=? ORDER BY id', [id]);
  order.items = items.map(item => Object.assign({}, item, { unit_price: Number(item.unit_price), quantity: Number(item.quantity) }));
  order.subtotal = Number(order.subtotal);
  order.shipping_fee = Number(order.shipping_fee);
  order.total = Number(order.total);
  return order;
}

app.get('/api/health', route(async (req, res) => {
  await pool.query('SELECT 1');
  res.json({ status: 'ok', database: 'connected' });
}));

app.post('/api/auth/register', authLimiter, route(async (req, res) => {
  const name = clean(req.body.name, 80);
  const email = clean(req.body.email, 190).toLowerCase();
  const password = String(req.body.password || '');
  if (name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 10) {
    return res.status(400).json({ error: 'Enter your name, a valid email and a password with at least 10 characters.' });
  }
  const passwordHash = await bcrypt.hash(password, 12);
  try {
    const [result] = await pool.execute('INSERT INTO users (name, username, email, password_hash, role) VALUES (?, ?, ?, ?, \'customer\')', [name, usernameFor(email), email, passwordHash]);
    setLoginCookie(res, result.insertId);
    const [rows] = await pool.execute('SELECT id, name, email, role, style_preference, preferred_colors, preferred_size FROM users WHERE id=?', [result.insertId]);
    res.status(201).json({ user: normalizeUser(rows[0]) });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'An account already exists for that email.' });
    throw error;
  }
}));

app.post('/api/auth/login', authLimiter, route(async (req, res) => {
  const email = clean(req.body.email, 190).toLowerCase();
  const password = String(req.body.password || '');
  const [rows] = await pool.execute('SELECT id, name, email, password_hash, role, is_active, style_preference, preferred_colors, preferred_size FROM users WHERE email=? LIMIT 1', [email]);
  const user = rows[0];
  if (!user || !user.is_active || !(await bcrypt.compare(password, user.password_hash))) {
    return res.status(401).json({ error: 'Email or password is incorrect.' });
  }
  setLoginCookie(res, user.id);
  res.json({ user: normalizeUser(user) });
}));

app.post('/api/auth/logout', (req, res) => {
  clearLoginCookie(res);
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, (req, res) => res.json({ user: normalizeUser(req.user) }));

app.get('/api/categories', route(async (req, res) => {
  const [rows] = await pool.execute('SELECT c.*, COUNT(p.id) AS product_count FROM categories c LEFT JOIN products p ON p.category_id=c.id AND p.is_active=1 GROUP BY c.id ORDER BY c.sort_order, c.name');
  res.json({ categories: rows });
}));

app.get('/api/products', route(async (req, res) => {
  const products = await listProducts(req.query);
  res.json({ products });
}));

app.get('/api/products/:id', route(async (req, res) => {
  const [rows] = await pool.execute('SELECT p.*, c.name AS category_name, c.slug AS category_slug FROM products p JOIN categories c ON c.id=p.category_id WHERE p.id=? AND p.is_active=1', [req.params.id]);
  if (!rows[0]) return res.status(404).json({ error: 'That piece is no longer available.' });
  res.json({ product: normalizeProduct(rows[0]) });
}));

app.get('/api/outfits', route(async (req, res) => {
  const params = [];
  const where = ['is_active=1', 'is_storefront=1'];
  if (req.query.occasion) { where.push('LOWER(occasion)=LOWER(?)'); params.push(clean(req.query.occasion, 80)); }
  if (req.query.style) { where.push('LOWER(style)=LOWER(?)'); params.push(clean(req.query.style, 80)); }
  const [rows] = await pool.execute('SELECT * FROM outfits WHERE ' + where.join(' AND ') + ' ORDER BY is_featured DESC, created_at DESC LIMIT 40', params);
  const outfits = await Promise.all(rows.map(row => loadOutfit(row.id)));
  res.json({ outfits: outfits.filter(Boolean) });
}));

app.get('/api/outfits/:id', route(async (req, res) => {
  const outfit = await loadOutfit(req.params.id);
  if (!outfit) return res.status(404).json({ error: 'That look is no longer available.' });
  res.json({ outfit });
}));

app.get('/api/cart', requireAuth, route(async (req, res) => {
  const [rows] = await pool.execute(
    'SELECT ci.id, ci.product_id, ci.size, ci.quantity, p.name, p.sku, p.price, p.image_url, p.stock FROM cart_items ci JOIN products p ON p.id=ci.product_id WHERE ci.user_id=? AND p.is_active=1 ORDER BY ci.created_at DESC',
    [req.user.id]
  );
  const items = rows.map(item => Object.assign({}, item, { price: Number(item.price), quantity: Number(item.quantity), stock: Number(item.stock) }));
  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const shippingFee = subtotal === 0 || subtotal >= 100 ? 0 : 6.95;
  res.json({ items, subtotal, shippingFee, total: subtotal + shippingFee, count: items.reduce((n, item) => n + item.quantity, 0) });
}));

app.post('/api/cart/items', requireAuth, route(async (req, res) => {
  const productId = Number(req.body.productId);
  const size = clean(req.body.size, 32);
  const quantity = Math.min(10, Math.max(1, Number(req.body.quantity) || 1));
  const [products] = await pool.execute('SELECT id, stock, sizes FROM products WHERE id=? AND is_active=1', [productId]);
  const product = products[0];
  if (!product) return res.status(404).json({ error: 'That item is no longer available.' });
  const sizes = parseJsonArray(product.sizes);
  if (!sizes.includes(size)) return res.status(400).json({ error: 'Choose an available size.' });
  if (Number(product.stock) < quantity) return res.status(409).json({ error: 'There is not enough stock for that quantity.' });
  const [existingRows] = await pool.execute('SELECT quantity FROM cart_items WHERE user_id=? AND product_id=? AND size=?', [req.user.id, productId, size]);
  const nextQuantity = Number(existingRows[0] ? existingRows[0].quantity : 0) + quantity;
  if (nextQuantity > Number(product.stock)) return res.status(409).json({ error: 'Your cart quantity is higher than the available stock.' });
  await pool.execute(
    'INSERT INTO cart_items (user_id, product_id, size, quantity) VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE quantity=VALUES(quantity)',
    [req.user.id, productId, size, nextQuantity]
  );
  res.status(201).json({ ok: true });
}));

app.patch('/api/cart/items/:id', requireAuth, route(async (req, res) => {
  const quantity = Math.max(1, Math.min(10, Number(req.body.quantity) || 1));
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute('SELECT ci.id, p.stock FROM cart_items ci JOIN products p ON p.id=ci.product_id WHERE ci.id=? AND ci.user_id=? FOR UPDATE', [req.params.id, req.user.id]);
    if (!rows[0] || Number(rows[0].stock) < quantity) {
      await connection.rollback();
      return res.status(409).json({ error: 'That cart item could not be updated; check available stock.' });
    }
    await connection.execute('UPDATE cart_items SET quantity=? WHERE id=? AND user_id=?', [quantity, req.params.id, req.user.id]);
    await connection.commit();
    res.json({ ok: true });
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}));

app.delete('/api/cart/items/:id', requireAuth, route(async (req, res) => {
  await pool.execute('DELETE FROM cart_items WHERE id=? AND user_id=?', [req.params.id, req.user.id]);
  res.json({ ok: true });
}));

app.post('/api/orders', requireAuth, route(async (req, res) => {
  const body = req.body || {};
  const customerName = clean(body.customerName || req.user.name, 120);
  const phone = clean(body.phone, 40);
  const addressLine = clean(body.addressLine, 220);
  const city = clean(body.city, 100);
  const region = clean(body.region, 100);
  const postalCode = clean(body.postalCode, 40);
  const paymentMethod = body.paymentMethod === 'cash_on_delivery' ? 'cash_on_delivery' : 'demo';
  if (customerName.length < 2 || phone.length < 5 || addressLine.length < 5 || city.length < 2) {
    return res.status(400).json({ error: 'Add a name, phone number, street address and city to continue.' });
  }
  const connection = await pool.getConnection();
  let orderId;
  try {
    await connection.beginTransaction();
    const [items] = await connection.execute(
      'SELECT ci.product_id, ci.size, ci.quantity, p.name, p.sku, p.price, p.image_url, p.stock FROM cart_items ci JOIN products p ON p.id=ci.product_id WHERE ci.user_id=? AND p.is_active=1 FOR UPDATE',
      [req.user.id]
    );
    if (!items.length) {
      await connection.rollback();
      return res.status(400).json({ error: 'Your bag is empty.' });
    }
    if (items.some(item => Number(item.quantity) > Number(item.stock))) {
      await connection.rollback();
      return res.status(409).json({ error: 'A piece in your bag is no longer available in that quantity. Update your bag and try again.' });
    }
    const subtotal = items.reduce((sum, item) => sum + Number(item.price) * Number(item.quantity), 0);
    const shippingFee = subtotal >= 100 ? 0 : 6.95;
    const orderNumber = 'SM-' + Date.now().toString(36).toUpperCase() + '-' + crypto.randomBytes(2).toString('hex').toUpperCase();
    const [orderResult] = await connection.execute(
      'INSERT INTO orders (order_number, user_id, customer_name, customer_email, phone, address_line, city, region, postal_code, subtotal, shipping_fee, total, payment_method) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [orderNumber, req.user.id, customerName, req.user.email, phone, addressLine, city, region || null, postalCode || null, subtotal, shippingFee, subtotal + shippingFee, paymentMethod]
    );
    orderId = orderResult.insertId;
    for (const item of items) {
      await connection.execute(
        'INSERT INTO order_items (order_id, product_id, product_name, sku, size, unit_price, quantity, image_url) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [orderId, item.product_id, item.name, item.sku, item.size, item.price, item.quantity, item.image_url]
      );
      await connection.execute('UPDATE products SET stock=stock-? WHERE id=?', [item.quantity, item.product_id]);
    }
    await connection.execute('DELETE FROM cart_items WHERE user_id=?', [req.user.id]);
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
  res.status(201).json({ order: await loadOrder(orderId) });
}));

app.get('/api/orders', requireAuth, route(async (req, res) => {
  const [orders] = await pool.execute(
    'SELECT o.*, COUNT(oi.id) AS item_count FROM orders o LEFT JOIN order_items oi ON oi.order_id=o.id WHERE o.user_id=? GROUP BY o.id ORDER BY o.created_at DESC',
    [req.user.id]
  );
  res.json({ orders: orders.map(order => Object.assign(order, { subtotal: Number(order.subtotal), shipping_fee: Number(order.shipping_fee), total: Number(order.total), item_count: Number(order.item_count) })) });
}));

app.get('/api/orders/:id', requireAuth, route(async (req, res) => {
  const [rows] = await pool.execute('SELECT id FROM orders WHERE id=? AND user_id=?', [req.params.id, req.user.id]);
  if (!rows[0]) return res.status(404).json({ error: 'Order not found.' });
  res.json({ order: await loadOrder(req.params.id) });
}));

app.get('/api/favorites', requireAuth, route(async (req, res) => {
  const [products] = await pool.execute(
    'SELECT p.*, c.name AS category_name, c.slug AS category_slug FROM favorite_products f JOIN products p ON p.id=f.product_id JOIN categories c ON c.id=p.category_id WHERE f.user_id=? AND p.is_active=1 ORDER BY f.created_at DESC',
    [req.user.id]
  );
  const [outfitRows] = await pool.execute('SELECT o.id FROM favorite_outfits f JOIN outfits o ON o.id=f.outfit_id WHERE f.user_id=? AND o.is_active=1 ORDER BY f.created_at DESC', [req.user.id]);
  res.json({ products: products.map(normalizeProduct), outfits: await Promise.all(outfitRows.map(row => loadOutfit(row.id))) });
}));

app.post('/api/favorites', requireAuth, route(async (req, res) => {
  if (req.body.productId) {
    await pool.execute('INSERT IGNORE INTO favorite_products (user_id, product_id) SELECT ?, id FROM products WHERE id=? AND is_active=1', [req.user.id, Number(req.body.productId)]);
    return res.status(201).json({ ok: true });
  }
  if (req.body.outfitId) {
    await pool.execute('INSERT IGNORE INTO favorite_outfits (user_id, outfit_id) SELECT ?, id FROM outfits WHERE id=? AND is_active=1 AND is_storefront=1', [req.user.id, Number(req.body.outfitId)]);
    return res.status(201).json({ ok: true });
  }
  res.status(400).json({ error: 'Choose a product or an outfit to save.' });
}));

app.delete('/api/favorites/products/:id', requireAuth, route(async (req, res) => {
  await pool.execute('DELETE FROM favorite_products WHERE user_id=? AND product_id=?', [req.user.id, req.params.id]);
  res.json({ ok: true });
}));

app.delete('/api/favorites/outfits/:id', requireAuth, route(async (req, res) => {
  await pool.execute('DELETE FROM favorite_outfits WHERE user_id=? AND outfit_id=?', [req.user.id, req.params.id]);
  res.json({ ok: true });
}));

app.get('/api/wardrobe', requireAuth, route(async (req, res) => {
  const [items] = await pool.execute('SELECT id, name, category, image_url, color, season, notes, created_at FROM clothing_items WHERE user_id=? ORDER BY created_at DESC', [req.user.id]);
  res.json({ items });
}));

app.post('/api/wardrobe', requireAuth, route(async (req, res) => {
  const name = clean(req.body.name, 100);
  const requestedCategory = clean(req.body.category || 'Other', 80).toLowerCase();
  const categoryMap = { tops: 'tops', bottoms: 'bottoms', outerwear: 'outerwear', shoes: 'shoes', accessories: 'accessories', dresses: 'tops', knitwear: 'tops', other: 'accessories' };
  const category = categoryMap[requestedCategory] || 'accessories';
  const requestedSeason = clean(req.body.season, 80).toLowerCase();
  const season = ['spring', 'summer', 'fall', 'winter'].find(value => requestedSeason.includes(value) || (value === 'fall' && requestedSeason.includes('autumn'))) || 'all-season';
  if (name.length < 2) return res.status(400).json({ error: 'Give your wardrobe piece a name.' });
  const [result] = await pool.execute(
    'INSERT INTO clothing_items (user_id, name, category, image_url, color, season, notes) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [req.user.id, name, category, clean(req.body.imageUrl, 500) || 'https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=900&h=1200&q=85', clean(req.body.color, 40) || null, season, clean(req.body.notes, 500) || null]
  );
  res.status(201).json({ id: result.insertId });
}));

app.delete('/api/wardrobe/:id', requireAuth, route(async (req, res) => {
  await pool.execute('DELETE FROM clothing_items WHERE id=? AND user_id=?', [req.params.id, req.user.id]);
  res.json({ ok: true });
}));

app.patch('/api/profile', requireAuth, route(async (req, res) => {
  const name = clean(req.body.name, 80);
  if (name.length < 2) return res.status(400).json({ error: 'Your name must have at least two characters.' });
  await pool.execute('UPDATE users SET name=?, style_preference=?, preferred_colors=?, preferred_size=? WHERE id=?', [
    name, clean(req.body.stylePreference, 80) || null, clean(req.body.preferredColors, 255) || null, clean(req.body.preferredSize, 32) || null, req.user.id
  ]);
  const [rows] = await pool.execute('SELECT id, name, email, role, style_preference, preferred_colors, preferred_size FROM users WHERE id=?', [req.user.id]);
  res.json({ user: normalizeUser(rows[0]) });
}));

app.post('/api/styling/recommendations', optionalAuth, route(async (req, res) => {
  const occasion = clean(req.body.occasion || 'Everyday', 80);
  const requestedStyle = clean(req.body.style || (req.user && req.user.style_preference) || '', 80);
  const color = clean(req.body.color || '', 80);
  const budget = Number(req.body.budget) || 0;
  const where = ['is_active=1', 'is_storefront=1'];
  const params = [];
  if (occasion) { where.push('(LOWER(occasion)=LOWER(?) OR LOWER(occasion)=\'everyday\')'); params.push(occasion); }
  if (requestedStyle) { where.push('(LOWER(style)=LOWER(?) OR LOWER(style)=\'modern classic\')'); params.push(requestedStyle); }
  const [rows] = await pool.execute('SELECT id FROM outfits WHERE ' + where.join(' AND ') + ' ORDER BY is_featured DESC LIMIT 8', params);
  let recommendedOutfits = await Promise.all(rows.map(row => loadOutfit(row.id)));
  recommendedOutfits = recommendedOutfits.filter(Boolean);
  const productWhere = ['p.is_active=1'];
  const productParams = [];
  if (budget > 0) { productWhere.push('p.price <= ?'); productParams.push(budget); }
  if (requestedStyle) { productWhere.push('(LOWER(p.style)=LOWER(?) OR p.is_featured=1)'); productParams.push(requestedStyle); }
  if (color) { productWhere.push('(p.colors LIKE ? OR p.is_featured=1)'); productParams.push('%' + color + '%'); }
  const [productRows] = await pool.execute(
    'SELECT p.*, c.name AS category_name, c.slug AS category_slug FROM products p JOIN categories c ON c.id=p.category_id WHERE ' + productWhere.join(' AND ') + ' ORDER BY p.is_featured DESC, p.price ASC LIMIT 8',
    productParams
  );
  const profileHint = req.user && req.user.style_preference ? 'We also used your saved ' + req.user.style_preference.toLowerCase() + ' style preference.' : 'Save your style preferences in your profile to make future edits feel more personal.';
  const colorHint = color ? ' We included pieces that work with ' + color + ' tones.' : '';
  res.json({
    occasion,
    style: requestedStyle || 'Modern classic',
    outfits: recommendedOutfits,
    products: productRows.map(normalizeProduct),
    note: 'Your edit is a simple rules-based suggestion from the StyleMate catalog, not an AI stylist.' + colorHint + ' ' + profileHint
  });
}));

// Admin endpoints are protected on the server, including every write operation.
app.get('/api/admin/stats', requireAuth, requireAdmin, route(async (req, res) => {
  const [[productCount]] = await pool.query('SELECT COUNT(*) AS total FROM products WHERE is_active=1');
  const [[userCount]] = await pool.query('SELECT COUNT(*) AS total FROM users WHERE role=\'customer\'');
  const [[orderCount]] = await pool.query('SELECT COUNT(*) AS total FROM orders');
  const [[revenue]] = await pool.query('SELECT COALESCE(SUM(total),0) AS total FROM orders WHERE status<>\'cancelled\'');
  const [[lowStock]] = await pool.query('SELECT COUNT(*) AS total FROM products WHERE is_active=1 AND stock<5');
  res.json({ products: Number(productCount.total), customers: Number(userCount.total), orders: Number(orderCount.total), revenue: Number(revenue.total), lowStock: Number(lowStock.total) });
}));

app.get('/api/admin/products', requireAuth, requireAdmin, route(async (req, res) => {
  const [rows] = await pool.execute('SELECT p.*, c.name AS category_name, c.slug AS category_slug FROM products p JOIN categories c ON c.id=p.category_id ORDER BY p.created_at DESC LIMIT 250');
  res.json({ products: rows.map(normalizeProduct) });
}));

function productValues(body, imageUrl, existing) {
  const categoryId = Number(body.categoryId || (existing && existing.category_id));
  const name = clean(body.name || (existing && existing.name), 180);
  const price = Number(body.price !== undefined ? body.price : existing && existing.price);
  const stock = Math.max(0, Number(body.stock !== undefined ? body.stock : existing && existing.stock) || 0);
  const gender = ['women', 'men', 'unisex'].includes(body.gender) ? body.gender : (existing && existing.gender) || 'unisex';
  const sku = clean(body.sku || (existing && existing.sku) || ('SM-' + crypto.randomBytes(4).toString('hex').toUpperCase()), 80).toUpperCase();
  const sizes = toArray(body.sizes !== undefined ? body.sizes : existing && existing.sizes);
  const colors = toArray(body.colors !== undefined ? body.colors : existing && existing.colors);
  const tags = toArray(body.tags !== undefined ? body.tags : existing && existing.tags);
  const featured = body.featured === undefined ? Boolean(existing && existing.is_featured) : boolValue(body.featured);
  if (!categoryId || name.length < 2 || !Number.isFinite(price) || price < 0 || !sizes.length) throw Object.assign(new Error('Add a name, category, non-negative price and at least one size.'), { status: 400 });
  return [
    categoryId, sku, name, clean(body.description !== undefined ? body.description : existing && existing.description, 5000),
    price, body.compareAtPrice === '' || body.compareAtPrice == null ? null : Number(body.compareAtPrice),
    imageUrl || clean(body.imageUrl || (existing && existing.image_url), 500) || 'https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=900&q=85',
    gender, clean(body.style || (existing && existing.style) || 'Everyday', 80),
    JSON.stringify(colors), JSON.stringify(sizes), JSON.stringify(tags), stock, featured || body.is_featured === true ? 1 : 0
  ];
}

app.post('/api/admin/products', requireAuth, requireAdmin, upload.single('image'), route(async (req, res) => {
  const imageUrl = req.file ? '/uploads/' + req.file.filename : '';
  const values = productValues(req.body, imageUrl);
  const [result] = await pool.execute(
    'INSERT INTO products (category_id, sku, name, description, price, compare_at_price, image_url, gender, style, colors, sizes, tags, stock, is_featured) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    values
  );
  res.status(201).json({ id: result.insertId });
}));

app.put('/api/admin/products/:id', requireAuth, requireAdmin, upload.single('image'), route(async (req, res) => {
  const [rows] = await pool.execute('SELECT * FROM products WHERE id=?', [req.params.id]);
  if (!rows[0]) return res.status(404).json({ error: 'Product not found.' });
  const existing = normalizeProduct(rows[0]);
  const imageUrl = req.file ? '/uploads/' + req.file.filename : '';
  const values = productValues(req.body, imageUrl, existing);
  await pool.execute(
    'UPDATE products SET category_id=?, sku=?, name=?, description=?, price=?, compare_at_price=?, image_url=?, gender=?, style=?, colors=?, sizes=?, tags=?, stock=?, is_featured=? WHERE id=?',
    [...values, req.params.id]
  );
  res.json({ ok: true });
}));

app.delete('/api/admin/products/:id', requireAuth, requireAdmin, route(async (req, res) => {
  await pool.execute('DELETE FROM products WHERE id=?', [req.params.id]);
  res.json({ ok: true });
}));

app.get('/api/admin/categories', requireAuth, requireAdmin, route(async (req, res) => {
  const [rows] = await pool.execute('SELECT c.*, COUNT(p.id) AS product_count FROM categories c LEFT JOIN products p ON p.category_id=c.id GROUP BY c.id ORDER BY c.sort_order, c.name');
  res.json({ categories: rows });
}));

app.post('/api/admin/categories', requireAuth, requireAdmin, route(async (req, res) => {
  const name = clean(req.body.name, 100);
  const slug = clean(req.body.slug || name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''), 120);
  if (name.length < 2 || !slug) return res.status(400).json({ error: 'Add a category name.' });
  const [result] = await pool.execute('INSERT INTO categories (name, slug, description, image_url, sort_order) VALUES (?, ?, ?, ?, ?)', [name, slug, clean(req.body.description, 500) || null, clean(req.body.imageUrl, 500) || null, Number(req.body.sortOrder) || 0]);
  res.status(201).json({ id: result.insertId });
}));

app.put('/api/admin/categories/:id', requireAuth, requireAdmin, route(async (req, res) => {
  const name = clean(req.body.name, 100);
  const slug = clean(req.body.slug || name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''), 120);
  if (name.length < 2 || !slug) return res.status(400).json({ error: 'Add a category name.' });
  await pool.execute('UPDATE categories SET name=?, slug=?, description=?, image_url=?, sort_order=? WHERE id=?', [name, slug, clean(req.body.description, 500) || null, clean(req.body.imageUrl, 500) || null, Number(req.body.sortOrder) || 0, req.params.id]);
  res.json({ ok: true });
}));

app.delete('/api/admin/categories/:id', requireAuth, requireAdmin, route(async (req, res) => {
  try {
    await pool.execute('DELETE FROM categories WHERE id=?', [req.params.id]);
    res.json({ ok: true });
  } catch (error) {
    if (error.code === 'ER_ROW_IS_REFERENCED_2') return res.status(409).json({ error: 'Move or remove the products in this category before deleting it.' });
    throw error;
  }
}));

app.get('/api/admin/users', requireAuth, requireAdmin, route(async (req, res) => {
  const [rows] = await pool.execute('SELECT id, name, email, role, is_active, created_at FROM users ORDER BY created_at DESC LIMIT 250');
  res.json({ users: rows.map(row => Object.assign({}, row, { is_active: Boolean(row.is_active) })) });
}));

app.patch('/api/admin/users/:id', requireAuth, requireAdmin, route(async (req, res) => {
  if (String(req.params.id) === String(req.user.id)) return res.status(400).json({ error: 'You cannot change your own account access here.' });
  const role = req.body.role === 'admin' ? 'admin' : 'customer';
  const isActive = req.body.isActive === false || req.body.isActive === 'false' ? 0 : 1;
  const [result] = await pool.execute('UPDATE users SET role=?, is_active=? WHERE id=?', [role, isActive, req.params.id]);
  if (!result.affectedRows) return res.status(404).json({ error: 'User not found.' });
  res.json({ ok: true });
}));

async function saveOutfit(req, id) {
  const name = clean(req.body.name, 100);
  const description = clean(req.body.description, 5000);
  const coverImage = clean(req.body.coverImage || req.body.cover_image, 500);
  if (name.length < 2 || description.length < 5 || !coverImage) throw Object.assign(new Error('Add a name, description and cover image URL.'), { status: 400 });
  const values = [req.user.id, name, description, coverImage, clean(req.body.occasion, 40) || 'Everyday', clean(req.body.style, 60) || 'Modern classic', JSON.stringify(toArray(req.body.tags)), boolValue(req.body.featured) ? 1 : 0];
  let outfitId = id;
  if (id) {
    const [existing] = await pool.execute('SELECT id FROM outfits WHERE id=? AND is_storefront=1', [id]);
    if (!existing[0]) throw Object.assign(new Error('Storefront outfit not found.'), { status: 404 });
    await pool.execute('UPDATE outfits SET user_id=?, name=?, description=?, cover_image=?, occasion=?, style=?, tags=?, is_featured=?, is_active=1, is_storefront=1 WHERE id=?', [...values, id]);
    await pool.execute('DELETE FROM outfit_products WHERE outfit_id=?', [id]);
  } else {
    const [result] = await pool.execute('INSERT INTO outfits (user_id, name, description, cover_image, occasion, style, tags, is_featured, is_active, is_storefront) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 1)', values);
    outfitId = result.insertId;
  }
  const productIds = Array.from(new Set(toArray(req.body.productIds).map(Number).filter(Number.isInteger)));
  for (let i = 0; i < productIds.length; i += 1) {
    await pool.execute('INSERT IGNORE INTO outfit_products (outfit_id, product_id, sort_order) SELECT ?, id, ? FROM products WHERE id=? AND is_active=1', [outfitId, i, productIds[i]]);
  }
  return outfitId;
}

app.get('/api/admin/outfits', requireAuth, requireAdmin, route(async (req, res) => {
  const [rows] = await pool.execute('SELECT * FROM outfits WHERE is_storefront=1 ORDER BY created_at DESC');
  res.json({ outfits: rows.map(row => Object.assign(row, { tags: parseJsonArray(row.tags), is_featured: Boolean(row.is_featured), is_active: Boolean(row.is_active) })) });
}));

app.post('/api/admin/outfits', requireAuth, requireAdmin, route(async (req, res) => {
  const id = await saveOutfit(req, null);
  res.status(201).json({ id });
}));

app.put('/api/admin/outfits/:id', requireAuth, requireAdmin, route(async (req, res) => {
  const id = await saveOutfit(req, req.params.id);
  res.json({ id });
}));

app.delete('/api/admin/outfits/:id', requireAuth, requireAdmin, route(async (req, res) => {
  await pool.execute('UPDATE outfits SET is_active=0, is_storefront=0 WHERE id=? AND is_storefront=1', [req.params.id]);
  res.json({ ok: true });
}));

app.get('/api/admin/orders', requireAuth, requireAdmin, route(async (req, res) => {
  const [orders] = await pool.execute(
    'SELECT o.*, COUNT(oi.id) AS item_count FROM orders o LEFT JOIN order_items oi ON oi.order_id=o.id GROUP BY o.id ORDER BY o.created_at DESC LIMIT 250'
  );
  res.json({ orders: orders.map(order => Object.assign(order, { subtotal: Number(order.subtotal), shipping_fee: Number(order.shipping_fee), total: Number(order.total), item_count: Number(order.item_count) })) });
}));

app.patch('/api/admin/orders/:id', requireAuth, requireAdmin, route(async (req, res) => {
  const allowed = ['placed', 'processing', 'shipped', 'delivered', 'cancelled'];
  if (!allowed.includes(req.body.status)) return res.status(400).json({ error: 'Choose a valid order status.' });
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [orders] = await connection.execute('SELECT id, status FROM orders WHERE id=? FOR UPDATE', [req.params.id]);
    if (!orders[0]) {
      await connection.rollback();
      return res.status(404).json({ error: 'Order not found.' });
    }
    const previous = orders[0].status;
    const next = req.body.status;
    if (previous === next) {
      await connection.commit();
      return res.json({ ok: true });
    }
    if (next === 'cancelled' && previous !== 'cancelled') {
      const [items] = await connection.execute('SELECT product_id, quantity FROM order_items WHERE order_id=? AND product_id IS NOT NULL', [req.params.id]);
      for (const item of items) await connection.execute('UPDATE products SET stock=stock+? WHERE id=?', [item.quantity, item.product_id]);
    } else if (previous === 'cancelled' && next !== 'cancelled') {
      const [items] = await connection.execute('SELECT oi.product_id, oi.quantity, p.stock FROM order_items oi JOIN products p ON p.id=oi.product_id WHERE oi.order_id=? FOR UPDATE', [req.params.id]);
      if (items.some(item => Number(item.stock) < Number(item.quantity))) {
        await connection.rollback();
        return res.status(409).json({ error: 'There is not enough stock to reopen this cancelled order.' });
      }
      for (const item of items) await connection.execute('UPDATE products SET stock=stock-? WHERE id=?', [item.quantity, item.product_id]);
    }
    await connection.execute('UPDATE orders SET status=? WHERE id=?', [next, req.params.id]);
    await connection.commit();
    res.json({ ok: true });
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}));

app.get(/^\/api\//, (req, res) => res.status(404).json({ error: 'That API route was not found.' }));
app.get(/.*/, (req, res) => res.sendFile(path.join(publicDir, 'index.html')));

app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  if (error instanceof multer.MulterError) {
    const message = error.code === 'LIMIT_FILE_SIZE' ? 'Images must be 5 MB or smaller.' : 'The image could not be uploaded.';
    return res.status(400).json({ error: message });
  }
  const status = Number(error.status) || (error.code === 'ER_DUP_ENTRY' ? 409 : 500);
  if (status >= 500) console.error(error);
  res.status(status).json({ error: status >= 500 ? 'Something went wrong. Please try again.' : error.message });
});

async function start() {
  await pool.query('SELECT 1');
  app.listen(port, () => console.log('StyleMate is running at http://localhost:' + port));
}

if (require.main === module) {
  start().catch(error => {
    console.error('Could not connect to MySQL. Check database/stylemate.sql and your .env settings.', error.message);
    process.exit(1);
  });
}

module.exports = app;

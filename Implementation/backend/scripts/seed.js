require('dotenv').config();
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const pool = require('../src/db');

const photos = (id, width = 900, height = 1200) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${width}&h=${height}&q=85`;
const categories = [
  ['Clothing', 'clothing', 'The pieces you will reach for every day.', 1],
  ['Knitwear', 'knitwear', 'Soft layers, considered textures.', 2],
  ['Outerwear', 'outerwear', 'The finishing layer for every forecast.', 3],
  ['Bottoms', 'bottoms', 'Easy foundations and tailored silhouettes.', 4],
  ['Shoes', 'shoes', 'The right step for any occasion.', 5],
  ['Accessories', 'accessories', 'Small details, personal style.', 6]
];
const localImages = {
  'SM-KNT-011': '/uploads/sweater.jpg',
  'SM-OWT-003': '/uploads/long-coat.jpg',
  'SM-BTM-004': '/uploads/jeans.jpg',
  'SM-SHO-005': '/uploads/sneaker.jpg',
  'SM-ACC-006': '/uploads/bag.jpg',
  'SM-JKT-010': '/uploads/everyday-jacket.jpg'
};

const products = [
  { sku: 'SM-TEE-001', name: 'The Everyday Tee', category: 'clothing', price: 38, compare: null, image: 'photo-1521572163474-6864f9cf17ab', gender: 'unisex', style: 'Minimal', colors: ['Ivory', 'Black'], sizes: ['XS', 'S', 'M', 'L', 'XL'], tags: ['everyday', 'minimal', 'casual'], stock: 36, featured: 1, description: 'A beautifully weighted cotton tee with a relaxed shoulder and a clean, straight hem. Made to be worn on repeat.' },
  { sku: 'SM-KNT-002', name: 'Soft Rib Knit', category: 'knitwear', price: 84, compare: 98, image: 'photo-1576566588028-4147f3842f27', gender: 'women', style: 'Modern classic', colors: ['Oat', 'Charcoal'], sizes: ['XS', 'S', 'M', 'L'], tags: ['knitwear', 'work', 'minimal'], stock: 18, featured: 1, description: 'A soft-touch rib knit with a refined close fit. A quiet, versatile layer for crisp mornings and cool evenings.' },
  { sku: 'SM-OWT-003', name: 'City Trench Coat', category: 'outerwear', price: 168, compare: null, image: 'photo-1548126032-079a0fb0099d', gender: 'unisex', style: 'Modern classic', colors: ['Stone'], sizes: ['S', 'M', 'L', 'XL'], tags: ['outerwear', 'work', 'minimal', 'travel'], stock: 12, featured: 1, description: 'A softly structured trench with a removable belt, generous pockets and room to layer. Designed for in-between weather.' },
  { sku: 'SM-BTM-004', name: 'Everyday Straight Jean', category: 'bottoms', price: 92, compare: null, image: 'photo-1541099649105-f69ad21f3246', gender: 'women', style: 'Casual', colors: ['Indigo'], sizes: ['25', '26', '27', '28', '29', '30'], tags: ['denim', 'casual', 'everyday'], stock: 24, featured: 1, description: 'A high-rise straight leg in softly structured denim. Just enough stretch, with a clean silhouette that works all week.' },
  { sku: 'SM-SHO-005', name: 'Weekend Leather Sneaker', category: 'shoes', price: 110, compare: null, image: 'photo-1542291026-7eec264c27ff', gender: 'unisex', style: 'Casual', colors: ['White', 'Sand'], sizes: ['36', '37', '38', '39', '40', '41', '42'], tags: ['shoes', 'casual', 'travel'], stock: 20, featured: 1, description: 'A clean leather sneaker with a cushioned footbed and a flexible sole. Made for long walks and longer weekends.' },
  { sku: 'SM-ACC-006', name: 'Everywhere Shoulder Bag', category: 'accessories', price: 78, compare: null, image: 'photo-1548036328-c9fa89d128fa', gender: 'women', style: 'Minimal', colors: ['Espresso', 'Black'], sizes: ['One size'], tags: ['accessories', 'work', 'travel', 'minimal'], stock: 15, featured: 1, description: 'A compact, considered shape with room for the essentials. Adjustable strap, magnetic closure and a pocket for your phone.' },
  { sku: 'SM-DRS-007', name: 'Sunday Linen Dress', category: 'clothing', price: 118, compare: null, image: 'photo-1515886657613-9f3515b0c78f', gender: 'women', style: 'Relaxed', colors: ['Sage', 'Natural'], sizes: ['XS', 'S', 'M', 'L', 'XL'], tags: ['dress', 'summer', 'casual', 'weekend'], stock: 16, featured: 1, description: 'An easy, breathable linen blend dress with a gently gathered waist and practical side pockets. Throw it on and go.' },
  { sku: 'SM-SHT-008', name: 'The Open Collar Shirt', category: 'clothing', price: 76, compare: null, image: 'photo-1598033129183-c4f50c736f10', gender: 'men', style: 'Modern classic', colors: ['White', 'Blue stripe'], sizes: ['S', 'M', 'L', 'XL'], tags: ['shirt', 'work', 'smart', 'minimal'], stock: 22, featured: 0, description: 'Crisp cotton with a relaxed open collar and a slightly dropped hem. Works tucked in, worn open or on its own.' },
  { sku: 'SM-BTM-009', name: 'Pleated Wide-Leg Trouser', category: 'bottoms', price: 104, compare: null, image: 'photo-1506629905607-d9d67d5e2c1b', gender: 'unisex', style: 'Tailored', colors: ['Black', 'Taupe'], sizes: ['XS', 'S', 'M', 'L', 'XL'], tags: ['trousers', 'work', 'smart', 'tailored'], stock: 14, featured: 1, description: 'A fluid wide leg, soft front pleats and a comfortable high rise. Polished enough for the office, comfortable enough for after.' },
  { sku: 'SM-JKT-010', name: 'The Weekend Overshirt', category: 'outerwear', price: 126, compare: null, image: 'photo-1551028719-00167b16eac5', gender: 'men', style: 'Casual', colors: ['Olive', 'Camel'], sizes: ['S', 'M', 'L', 'XL'], tags: ['outerwear', 'casual', 'weekend', 'travel'], stock: 11, featured: 0, description: 'A sturdy cotton overshirt with a soft brushed finish. Layer it over a tee or under a coat when the weather turns.' },
  { sku: 'SM-KNT-011', name: 'Cashmere Touch Cardigan', category: 'knitwear', price: 138, compare: null, image: 'photo-1434389677669-e08b4cac3105', gender: 'women', style: 'Modern classic', colors: ['Cream', 'Navy'], sizes: ['XS', 'S', 'M', 'L'], tags: ['knitwear', 'work', 'layering', 'minimal'], stock: 9, featured: 0, description: 'A soft, lightweight cardigan with tonal buttons and a flattering relaxed fit. A dependable layer from desk to dinner.' },
  { sku: 'SM-SHO-012', name: 'City Loafer', category: 'shoes', price: 124, compare: null, image: 'photo-1533867617858-e7b97e060509', gender: 'unisex', style: 'Tailored', colors: ['Black', 'Burgundy'], sizes: ['36', '37', '38', '39', '40', '41', '42'], tags: ['shoes', 'work', 'smart', 'tailored'], stock: 13, featured: 0, description: 'A streamlined slip-on with a cushioned leather lining and a low-profile sole. A modern answer to the everyday work shoe.' },
  { sku: 'SM-ACC-013', name: 'Soft Frame Sunglasses', category: 'accessories', price: 64, compare: null, image: 'photo-1511499767150-a48a237f0083', gender: 'unisex', style: 'Modern classic', colors: ['Tortoise', 'Black'], sizes: ['One size'], tags: ['accessories', 'summer', 'travel'], stock: 28, featured: 0, description: 'An easy, softly rounded frame with UV400 lenses and a light feel. Comes with a protective case for everyday carry.' },
  { sku: 'SM-DRS-014', name: 'After Hours Slip Dress', category: 'clothing', price: 146, compare: null, image: 'photo-1496747611176-843222e1e57c', gender: 'women', style: 'Evening', colors: ['Black', 'Deep olive'], sizes: ['XS', 'S', 'M', 'L'], tags: ['dress', 'evening', 'occasion'], stock: 8, featured: 0, description: 'A softly draped silhouette with a subtle sheen. Wear it with a blazer for dinner or let it stand on its own.' }
];

const outfits = [
  { name: 'A softer kind of Monday', description: 'Relaxed tailoring and one dependable layer for a composed start to the week.', cover: 'photo-1483985988355-763728e1935b', occasion: 'Work', style: 'Modern classic', tags: ['work', 'tailored', 'minimal'], featured: 1, products: ['SM-KNT-002', 'SM-BTM-009', 'SM-SHO-012'] },
  { name: 'The long-weekend uniform', description: 'Comfort-first pieces that still feel considered, from the first coffee to the last train.', cover: 'photo-1529139574466-a303027c1d8b', occasion: 'Weekend', style: 'Casual', tags: ['weekend', 'casual', 'travel'], featured: 1, products: ['SM-TEE-001', 'SM-BTM-004', 'SM-SHO-005'] },
  { name: 'Dinner, without the fuss', description: 'An elegant base with just enough structure for an evening out.', cover: 'photo-1496747611176-843222e1e57c', occasion: 'Evening', style: 'Evening', tags: ['evening', 'occasion'], featured: 1, products: ['SM-DRS-014', 'SM-ACC-006', 'SM-SHO-012'] },
  { name: 'Layered for the in-between', description: 'A light knit, clean denim and a coat that makes the forecast feel easier.', cover: 'photo-1539109136881-3be0616acf4b', occasion: 'Everyday', style: 'Minimal', tags: ['everyday', 'outerwear', 'layering'], featured: 0, products: ['SM-KNT-011', 'SM-BTM-004', 'SM-OWT-003'] },
  { name: 'A little more sunshine', description: 'Breezy linen and simple accessories for the days that stretch a little longer.', cover: 'photo-1515886657613-9f3515b0c78f', occasion: 'Summer', style: 'Relaxed', tags: ['summer', 'weekend', 'casual'], featured: 1, products: ['SM-DRS-007', 'SM-ACC-013', 'SM-SHO-005'] },
  { name: 'Smart, but still you', description: 'A crisp shirt and tailored trousers with a comfortable, lived-in feel.', cover: 'photo-1525507119028-ed4c629a60a3', occasion: 'Work', style: 'Tailored', tags: ['work', 'smart', 'tailored'], featured: 0, products: ['SM-SHT-008', 'SM-BTM-009', 'SM-SHO-012'] }
];

async function seed() {
  const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || '';
  if (!email || password.length < 8) throw new Error('Set ADMIN_EMAIL and an ADMIN_PASSWORD of at least 8 characters in .env before seeding.');
  const adminName = (process.env.ADMIN_NAME || 'StyleMate Admin').trim().slice(0, 80);
  const [categoryRows] = await pool.execute('SELECT slug, id FROM categories');
  const categoryIds = new Map(categoryRows.map(row => [row.slug, row.id]));
  for (const [name, slug, description, sortOrder] of categories) {
    await pool.execute('INSERT INTO categories (name, slug, description, sort_order) VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE name=VALUES(name), description=VALUES(description), sort_order=VALUES(sort_order)', [name, slug, description, sortOrder]);
  }
  const [allCategories] = await pool.execute('SELECT slug, id FROM categories');
  for (const row of allCategories) categoryIds.set(row.slug, row.id);

  for (const p of products) {
    await pool.execute(
      `INSERT INTO products (category_id, sku, name, description, price, compare_at_price, image_url, gender, style, colors, sizes, tags, stock, is_featured, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
       ON DUPLICATE KEY UPDATE category_id=VALUES(category_id), name=VALUES(name), description=VALUES(description), price=VALUES(price), compare_at_price=VALUES(compare_at_price), image_url=VALUES(image_url), gender=VALUES(gender), style=VALUES(style), colors=VALUES(colors), sizes=VALUES(sizes), tags=VALUES(tags), stock=VALUES(stock), is_featured=VALUES(is_featured), is_active=1`,
      [categoryIds.get(p.category), p.sku, p.name, p.description, p.price, p.compare, localImages[p.sku] || photos(p.image), p.gender, p.style, JSON.stringify(p.colors), JSON.stringify(p.sizes), JSON.stringify(p.tags), p.stock, p.featured]
    );
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const adminUsername = 'admin-' + crypto.createHash('sha256').update(email).digest('hex').slice(0, 12);
  await pool.execute(
    'INSERT INTO users (name, username, email, password_hash, role, is_active) VALUES (?, ?, ?, ?, \'admin\', 1) ON DUPLICATE KEY UPDATE name=VALUES(name), password_hash=VALUES(password_hash), role=\'admin\', is_active=1',
    [adminName, adminUsername, email, passwordHash]
  );
  const [adminRows] = await pool.execute('SELECT id FROM users WHERE email=? LIMIT 1', [email]);
  const adminId = adminRows[0].id;

  for (const outfit of outfits) {
    const [existing] = await pool.execute('SELECT id FROM outfits WHERE name = ? AND is_storefront=1 LIMIT 1', [outfit.name]);
    let outfitId;
    const values = [adminId, outfit.name, outfit.description, photos(outfit.cover), outfit.occasion, outfit.style, JSON.stringify(outfit.tags), outfit.featured];
    if (existing[0]) {
      outfitId = existing[0].id;
      await pool.execute('UPDATE outfits SET user_id=?, name=?, description=?, cover_image=?, occasion=?, style=?, tags=?, is_featured=?, is_active=1, is_storefront=1 WHERE id=?', [...values, outfitId]);
      await pool.execute('DELETE FROM outfit_products WHERE outfit_id = ?', [outfitId]);
    } else {
      const [result] = await pool.execute('INSERT INTO outfits (user_id, name, description, cover_image, occasion, style, tags, is_featured, is_active, is_storefront) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 1)', values);
      outfitId = result.insertId;
    }
    for (let i = 0; i < outfit.products.length; i += 1) {
      await pool.execute('INSERT IGNORE INTO outfit_products (outfit_id, product_id, sort_order) SELECT ?, id, ? FROM products WHERE sku = ?', [outfitId, i, outfit.products[i]]);
    }
  }

  console.log(`Seeded ${products.length} products, ${outfits.length} outfits and admin account ${email}.`);
}

seed().then(() => pool.end()).catch(error => {
  console.error(error.message);
  pool.end().finally(() => process.exitCode = 1);
});

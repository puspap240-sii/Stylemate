require('dotenv').config();
const pool = require('../src/db');

const images = [
  ['SM-SHO-005', '/uploads/sneaker.jpg'],
  ['SM-BTM-004', '/uploads/jeans.jpg'],
  ['SM-OWT-003', '/uploads/long-coat.jpg'],
  ['SM-ACC-006', '/uploads/bag.jpg'],
  ['SM-KNT-011', '/uploads/sweater.jpg'],
  ['SM-JKT-010', '/uploads/everyday-jacket.jpg']
];

async function updateProductImages() {
  const skus = images.map(([sku]) => sku);
  const [rows] = await pool.execute(
    `SELECT sku FROM products WHERE sku IN (${skus.map(() => '?').join(', ')})`,
    skus
  );
  const found = new Set(rows.map(row => row.sku));
  const missing = skus.filter(sku => !found.has(sku));
  if (missing.length) throw new Error(`Seed these products before updating images: ${missing.join(', ')}`);

  for (const [sku, imageUrl] of images) {
    await pool.execute('UPDATE products SET image_url=? WHERE sku=?', [imageUrl, sku]);
  }
  console.log(`Updated photos for ${images.length} products.`);
}

updateProductImages()
  .catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());

require('dotenv').config();
const pool = require('../src/db');

const images = [
  ['SM-TEE-001', ''],
  ['SM-KNT-002', ''],
  ['SM-OWT-003', '/uploads/long-coat.jpg'],
  ['SM-BTM-004', '/uploads/jeans.jpg'],
  ['SM-SHO-005', '/uploads/sneaker.jpg'],
  ['SM-ACC-006', '/uploads/bag.jpg'],
  ['SM-DRS-007', ''],
  ['SM-SHT-008', ''],
  ['SM-BTM-009', ''],
  ['SM-JKT-010', '/uploads/everyday-jacket.jpg'],
  ['SM-KNT-011', '/uploads/sweater.jpg'],
  ['SM-SHO-012', ''],
  ['SM-ACC-013', ''],
  ['SM-DRS-014', '']
];

const outfitImages = [
  ['A softer kind of Monday', '/uploads/img_8448.jpg'],
  ['The long-weekend uniform', '/uploads/img_8449.jpg'],
  ['Dinner, without the fuss', '/uploads/img_8447.jpg'],
  ['Layered for the in-between', '/uploads/img_8445.jpg'],
  ['A little more sunshine', '/uploads/img_8446.jpg'],
  ['Smart, but still you', '/uploads/img_8442.jpg']
];

async function updateImages() {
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
  for (const [name, coverImage] of outfitImages) {
    await pool.execute('UPDATE outfits SET cover_image=? WHERE name=? AND is_storefront=1', [coverImage, name]);
  }
  console.log(`Updated ${images.length} product image records and ${outfitImages.length} outfit covers.`);
}

updateImages()
  .catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());

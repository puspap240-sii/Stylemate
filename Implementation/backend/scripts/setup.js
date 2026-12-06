require('dotenv').config();
const fs = require('fs');
const path = require('path');
const pool = require('../src/db');

const migrations = {
  users: {
    role: "ENUM('customer','admin') NOT NULL DEFAULT 'customer'",
    is_active: 'TINYINT(1) NOT NULL DEFAULT 1',
    style_preference: 'VARCHAR(80) NULL',
    preferred_colors: 'VARCHAR(255) NULL',
    preferred_size: 'VARCHAR(32) NULL',
    updated_at: 'TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP'
  },
  outfits: {
    description: 'TEXT NULL',
    cover_image: 'VARCHAR(500) NULL',
    tags: 'JSON NULL',
    is_featured: 'TINYINT(1) NOT NULL DEFAULT 0',
    is_active: 'TINYINT(1) NOT NULL DEFAULT 1',
    is_storefront: 'TINYINT(1) NOT NULL DEFAULT 0',
    updated_at: 'TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP'
  },
  clothing_items: {
    notes: 'VARCHAR(500) NULL',
    product_id: 'BIGINT UNSIGNED NULL'
  }
};

async function ensureColumns(table, columns) {
  for (const [column, definition] of Object.entries(columns)) {
    const [rows] = await pool.execute(
      'SELECT COUNT(*) AS found FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? AND COLUMN_NAME=?',
      [table, column]
    );
    if (Number(rows[0].found) === 0) {
      await pool.query('ALTER TABLE ' + table + ' ADD COLUMN ' + column + ' ' + definition);
      console.log('Added ' + table + '.' + column);
    }
  }
}

async function setup() {
  const sql = fs.readFileSync(path.join(__dirname, '..', 'database', 'stylemate.sql'), 'utf8');
  const statements = sql.split(';').map(statement => statement.trim()).filter(Boolean);
  for (const statement of statements) {
    if (/^(CREATE DATABASE|USE )/i.test(statement)) continue;
    await pool.query(statement);
  }
  for (const [table, columns] of Object.entries(migrations)) await ensureColumns(table, columns);
  console.log('StyleMate schema is ready. Existing account, wardrobe, and outfit rows were preserved.');
}

setup().catch(error => {
  console.error('StyleMate setup failed:', error.message);
  process.exitCode = 1;
}).finally(() => pool.end());

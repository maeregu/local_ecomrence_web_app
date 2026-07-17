import bcrypt from 'bcryptjs';
import slugify from 'slugify';
import { pool } from './index.js';

const categories = ['Electronics', 'Clothing', 'Food', 'Home', 'Beauty', 'Books'];

const vendors = [
  {
    owner: ['Selam Gebre', 'selam@mekellemarket.local', '+251911000001'],
    business: 'Selam Electronics',
    kebele: 'Kedamay Weyane',
    description: 'Phones, accessories, and small electronics sourced for Mekelle shoppers.'
  },
  {
    owner: ['Dawit Tesfay', 'dawit@mekellemarket.local', '+251911000002'],
    business: 'Adi Haki Fresh Foods',
    kebele: 'Adi Haki',
    description: 'Fresh teff, spices, honey, and daily pantry items.'
  },
  {
    owner: ['Marta Alem', 'marta@mekellemarket.local', '+251911000003'],
    business: 'Marta Fashion',
    kebele: 'Ayder',
    description: 'Local clothing, shoes, and everyday wear.'
  }
];

const products = [
  ['Selam Electronics', 'Electronics', 'Tecno Spark charger', 'Fast USB charger with durable cable.', 480, 35, true],
  ['Selam Electronics', 'Electronics', 'Bluetooth speaker', 'Compact speaker suitable for shops and home use.', 1850, 12, true],
  ['Adi Haki Fresh Foods', 'Food', 'White teff 5kg', 'Cleaned teff packed for injera households.', 920, 50, true],
  ['Adi Haki Fresh Foods', 'Food', 'Tigray honey 1kg', 'Locally sourced honey with simple packaging.', 650, 24, false],
  ['Marta Fashion', 'Clothing', 'Women cotton netela', 'Light cotton netela for daily and holiday wear.', 1300, 18, true],
  ['Marta Fashion', 'Clothing', 'Leather sandals', 'Comfortable sandals from local makers.', 1450, 15, false]
];

const client = await pool.connect();
try {
  await client.query('BEGIN');
  const passwordHash = await bcrypt.hash('Password123!', 12);
  await client.query(
    `INSERT INTO users (name, email, phone, password_hash, role)
     VALUES ('Admin User', 'admin@mekellemarket.local', '+251911999999', $1, 'admin')
     ON CONFLICT (email) DO NOTHING`,
    [passwordHash]
  );

  const categoryIds = new Map();
  for (const name of categories) {
    const { rows } = await client.query(
      `INSERT INTO categories (name, slug) VALUES ($1, $2)
       ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name RETURNING id`,
      [name, slugify(name, { lower: true, strict: true })]
    );
    categoryIds.set(name, rows[0].id);
  }

  const vendorIds = new Map();
  for (const vendor of vendors) {
    const [name, email, phone] = vendor.owner;
    const user = await client.query(
      `INSERT INTO users (name, email, phone, password_hash, role)
       VALUES ($1, $2, $3, $4, 'vendor')
       ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name RETURNING id`,
      [name, email, phone, passwordHash]
    );
    const vendorRow = await client.query(
      `INSERT INTO vendors (user_id, business_name, description, kebele, address, status)
       VALUES ($1, $2, $3, $4, $5, 'approved')
       ON CONFLICT (user_id) DO UPDATE SET business_name = EXCLUDED.business_name RETURNING id`,
      [user.rows[0].id, vendor.business, vendor.description, vendor.kebele, `${vendor.kebele}, Mekelle`]
    );
    vendorIds.set(vendor.business, vendorRow.rows[0].id);
    for (const [zone, fee, minutes] of [['Kedamay Weyane', 60, 45], ['Ayder', 90, 60], ['Adi Haki', 75, 55]]) {
      await client.query(
        'INSERT INTO delivery_zones (vendor_id, name, fee_etb, estimated_minutes) SELECT $1, $2, $3, $4 WHERE NOT EXISTS (SELECT 1 FROM delivery_zones WHERE vendor_id = $1 AND name = $2)',
        [vendorRow.rows[0].id, zone, fee, minutes]
      );
    }
  }

  for (const [vendorName, categoryName, name, description, price, stock, featured] of products) {
    const slug = slugify(name, { lower: true, strict: true });
    await client.query(
      `INSERT INTO products (vendor_id, category_id, name, slug, description, price_etb, stock, location, image_url, is_featured)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'Mekelle', $8, $9)
       ON CONFLICT (slug) DO UPDATE SET price_etb = EXCLUDED.price_etb, stock = EXCLUDED.stock`,
      [vendorIds.get(vendorName), categoryIds.get(categoryName), name, slug, description, price, stock, imageFor(categoryName), featured]
    );
  }

  const collections = [
    ['featured', 'Featured picks', 'Hand-picked products from Mekelle vendors.', 'featured'],
    ['new-arrivals', 'New arrivals', 'Recently added marketplace listings.', 'new_arrivals'],
    ['top-rated', 'Top rated', 'Products with strong customer ratings.', 'top_rated'],
    ['flash-deals', 'Flash deals', 'Limited-time offers from local sellers.', 'flash_deals']
  ];

  for (const [slug, name, description, collectionType] of collections) {
    const collection = await client.query(
      `INSERT INTO product_collections (slug, name, description, collection_type, is_active, sort_order)
       VALUES ($1, $2, $3, $4, true, 0)
       ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name, description = EXCLUDED.description
       RETURNING id`,
      [slug, name, description, collectionType]
    );
    const productRows = await client.query(
      slug === 'featured'
        ? 'SELECT id FROM products WHERE is_featured = true ORDER BY created_at DESC LIMIT 8'
        : slug === 'new-arrivals'
          ? 'SELECT id FROM products ORDER BY created_at DESC LIMIT 8'
          : slug === 'top-rated'
            ? 'SELECT id FROM products ORDER BY price_etb DESC LIMIT 8'
            : 'SELECT id FROM products WHERE stock > 0 ORDER BY price_etb ASC LIMIT 8'
    );
    for (const [index, row] of productRows.rows.entries()) {
      await client.query(
        `INSERT INTO product_collection_items (collection_id, product_id, sort_order)
         VALUES ($1, $2, $3)
         ON CONFLICT (collection_id, product_id) DO NOTHING`,
        [collection.rows[0].id, row.id, index]
      );
    }
  }

  await client.query('COMMIT');
  console.log('Seed data ready. Demo password for all seeded users: Password123!');
} catch (error) {
  await client.query('ROLLBACK');
  throw error;
} finally {
  client.release();
  await pool.end();
}

function imageFor(category) {
  const map = {
    Electronics: 'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?auto=format&fit=crop&w=900&q=65',
    Food: 'https://images.unsplash.com/photo-1606787366850-de6330128bfc?auto=format&fit=crop&w=900&q=65',
    Clothing: 'https://images.unsplash.com/photo-1489987707025-afc232f7ea0f?auto=format&fit=crop&w=900&q=65'
  };
  return map[category] || 'https://images.unsplash.com/photo-1556742049-0cfed4f6a45d?auto=format&fit=crop&w=900&q=65';
}

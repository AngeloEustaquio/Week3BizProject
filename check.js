const path = require('path');
const { DatabaseSync } = require('node:sqlite');

const site = process.argv[2];
if (!site) {
  console.log('Usage: node check.js https://your-app.onrender.com');
  process.exit(1);
}

// Separate file so your local test orders don't clash with the real ones
const db = new DatabaseSync(path.join(__dirname, 'render-orders.db'));
db.exec(`
  CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY, name TEXT, phone TEXT, address TEXT,
    customer_type TEXT, plan TEXT, weeks INTEGER, total_aed INTEGER,
    notes TEXT, delivery_time TEXT, created_at TEXT, payment_method TEXT,
    preferred_time TEXT
  )
`);
// Older render-orders.db files were created without the payment column
try { db.exec('ALTER TABLE orders ADD COLUMN payment_method TEXT'); } catch {}
try { db.exec('ALTER TABLE orders ADD COLUMN preferred_time TEXT'); } catch {}

(async () => {
  const res = await fetch(site.replace(/\/$/, '') + '/api/orders');
  const orders = await res.json();

  const insert = db.prepare(`
    INSERT OR REPLACE INTO orders
    (id, name, phone, address, customer_type, plan, weeks, total_aed, notes, delivery_time, created_at, payment_method, preferred_time)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const o of orders) {
    insert.run(o.id, o.name, o.phone, o.address, o.customer_type, o.plan,
               o.weeks, o.total_aed, o.notes, o.delivery_time, o.created_at,
               o.payment_method ?? null, o.preferred_time ?? null);
  }

  console.log(`Imported ${orders.length} orders into render-orders.db`);
  console.table(db.prepare(
    'SELECT id, name, phone, customer_type, plan, weeks, total_aed, payment_method, preferred_time, created_at FROM orders ORDER BY id DESC'
  ).all());
})();
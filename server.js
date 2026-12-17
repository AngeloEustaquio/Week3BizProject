const express = require("express");
const path = require("path");
const { DatabaseSync } = require("node:sqlite"); // SQLite is built into Node

// ---------- Database ----------
const db = new DatabaseSync(path.join(__dirname, "packedmeal.db"));
db.exec(`
  CREATE TABLE IF NOT EXISTS orders (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    name          TEXT NOT NULL,
    phone         TEXT NOT NULL,
    address       TEXT NOT NULL,
    customer_type TEXT NOT NULL,
    plan          TEXT NOT NULL,
    weeks         INTEGER NOT NULL,
    total_aed     INTEGER NOT NULL,
    notes         TEXT,
    delivery_time TEXT NOT NULL,
    created_at    TEXT DEFAULT (datetime('now', '+4 hours')),
    payment_method TEXT,
    preferred_time TEXT
  )
`);
// Older databases were created without the payment column, so add it once
if (!db.prepare("PRAGMA table_info(orders)").all().some((c) => c.name === "payment_method")) {
  db.exec("ALTER TABLE orders ADD COLUMN payment_method TEXT");
}
if (!db.prepare("PRAGMA table_info(orders)").all().some((c) => c.name === "preferred_time")) {
  db.exec("ALTER TABLE orders ADD COLUMN preferred_time TEXT");
}

// Prices are kept on the server so nobody can change them from the browser.
// If you edit these, update the cards in public/index.html too.
const PAYMENT_METHODS = ["Credit card", "Cash on delivery"];
// If you edit these, update the dropdown in public/index.html too.
const DELIVERY_SLOTS = [
  "7:00 AM - 9:00 AM",
  "11:00 AM - 1:00 PM",
  "1:00 PM - 3:00 PM",
  "5:00 PM - 7:00 PM",
  "7:00 PM - 9:00 PM",
];
const PLANS = {
  lunch: { label: "Lunch Pack (5 lunches)", price: 149 },
  dinner: { label: "Dinner Pack (5 dinners)", price: 149 },
  full: { label: "Full Day Pack (5 lunches + 5 dinners)", price: 249 },
};

function sarcasticDeliveryTime() {
  const distance = 50 + Math.floor(Math.random() * 50); // 50 to 99 million
  const lines = [
    `Your rider is only ${distance} million light years away. Basically around the corner.`,
    `${distance} million light years away. He says "5 minutes, boss".`,
    `ETA: ${distance} million light years. Please don't let your hunger expire.`,
    `Rider is ${distance} million light years away, stuck behind a slow asteroid.`,
  ];
  return lines[Math.floor(Math.random() * lines.length)];
}

// ---------- Web server ----------
const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

app.post("/api/orders", (req, res) => {
  const body = req.body || {};
  const clean = (value) =>
    String(value || "")
      .trim()
      .slice(0, 300);

  const name = clean(body.name);
  const phone = clean(body.phone);
  const address = clean(body.address);
  const notes = clean(body.notes);
  const CUSTOMER_TYPES = ["Student", "Employee", "Busy individuals", "Other"];
  const customerType = CUSTOMER_TYPES.includes(body.customerType)
    ? body.customerType
    : "Other";
  const paymentMethod = PAYMENT_METHODS.includes(body.paymentMethod)
    ? body.paymentMethod
    : null;
  const preferredTime = DELIVERY_SLOTS.includes(body.preferredTime)
    ? body.preferredTime
    : null;
  const weeks = Number(body.weeks);
  const plan = Object.hasOwn(PLANS, body.plan) ? PLANS[body.plan] : null;

  if (
    !name ||
    !phone ||
    !address ||
    !plan ||
    !paymentMethod ||
    !preferredTime ||
    !Number.isInteger(weeks) ||
    weeks < 1 ||
    weeks > 8
  ) {
    return res
      .status(400)
      .json({
        error:
          "Please fill in your name, phone, address, plan, payment method, preferred delivery time and 1 to 8 weeks.",
      });
  }

  const total = plan.price * weeks;
  const deliveryTime = sarcasticDeliveryTime();

  const result = db
    .prepare(
      `
    INSERT INTO orders (name, phone, address, customer_type, plan, weeks, total_aed, notes, delivery_time, payment_method, preferred_time)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `,
    )
    .run(
      name,
      phone,
      address,
      customerType,
      plan.label,
      weeks,
      total,
      notes,
      deliveryTime,
      paymentMethod,
      preferredTime,
    );

  res.status(201).json({
    id: Number(result.lastInsertRowid),
    name,
    plan: plan.label,
    weeks,
    total,
    paymentMethod,
    preferredTime,
    deliveryTime,
  });
});

// Dashboard data
app.get("/api/orders", (req, res) => {
  res.json(db.prepare("SELECT * FROM orders ORDER BY id DESC").all());
});

// Send errors (like broken JSON) back as JSON so the website can show them
app.use((err, req, res, next) => {
  console.error(err);
  res
    .status(err.status || 500)
    .json({ error: err.status === 400 ? "Invalid request." : "Something went wrong. Please try again." });
});

// "node server.js orders" prints saved orders instead of starting the website
if (process.argv[2] === "orders") {
  console.table(
    db
      .prepare(
        "SELECT id, name, phone, plan, weeks, total_aed, payment_method, preferred_time, created_at FROM orders ORDER BY id DESC",
      )
      .all(),
  );
} else {
  const PORT = process.env.PORT || 3300;
  app.listen(PORT, () => {
    console.log(`EZ Eats is running at http://localhost:${PORT}`);
    console.log(`Dashboard: http://localhost:${PORT}/dashboard.html`);
  });
}